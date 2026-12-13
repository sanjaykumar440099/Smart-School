import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { accessSync, readFileSync, constants as fsConstants } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

export class LocalEncryptedSecretStore {
  constructor(options = {}) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "LocalEncryptedSecretStore is disabled in production; configure SECRET_STORE_DRIVER=openbao.",
      );
    }
    this.directory = resolve(
      options.directory ??
        process.env.LOCAL_SECRET_DIRECTORY ??
        resolve(process.cwd(), "../../.local-secrets"),
    );
    const encodedKey =
      options.key ?? process.env.DATABASE_SECRET_ENCRYPTION_KEY;
    const key = encodedKey
      ? Buffer.from(encodedKey, "base64")
      : Buffer.alloc(0);
    if (key.byteLength !== 32) {
      throw new Error(
        "DATABASE_SECRET_ENCRYPTION_KEY must be a base64-encoded 32-byte key.",
      );
    }
    this.key = key;
  }

  async put(secretReference, value) {
    const target = this.filePath(secretReference);
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    cipher.setAAD(Buffer.from(secretReference, "utf8"));
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(value), "utf8"),
      cipher.final(),
    ]);
    const envelope = JSON.stringify({
      version: 1,
      iv: iv.toString("base64url"),
      tag: cipher.getAuthTag().toString("base64url"),
      ciphertext: encrypted.toString("base64url"),
    });
    const temporary = `${target}.${randomBytes(8).toString("hex")}.tmp`;
    try {
      await writeFile(temporary, envelope, {
        encoding: "utf8",
        flag: "wx",
        mode: 0o600,
      });
      await rename(temporary, target);
    } finally {
      await rm(temporary, { force: true });
    }
  }

  async get(secretReference) {
    let encodedEnvelope;
    try {
      encodedEnvelope = await readFile(this.filePath(secretReference), "utf8");
    } catch (error) {
      if (error?.code === "ENOENT")
        throw new SecretStoreError(
          "The requested school secret was not found.",
          {
            code: "NOT_FOUND",
          },
        );
      throw error;
    }
    const envelope = JSON.parse(encodedEnvelope);
    if (envelope.version !== 1)
      throw new Error("Unsupported encrypted secret format.");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      this.key,
      Buffer.from(envelope.iv, "base64url"),
    );
    decipher.setAAD(Buffer.from(secretReference, "utf8"));
    decipher.setAuthTag(Buffer.from(envelope.tag, "base64url"));
    const cleartext = Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, "base64url")),
      decipher.final(),
    ]).toString("utf8");
    return JSON.parse(cleartext);
  }

  async delete(secretReference) {
    await rm(this.filePath(secretReference), { force: true });
  }

  filePath(secretReference) {
    const id = createHash("sha256").update(secretReference).digest("hex");
    return resolve(this.directory, `${id}.json`);
  }
}

export class SecretStoreError extends Error {
  constructor(message, options = {}) {
    super(message, options);
    this.name = "SecretStoreError";
    this.code = options.code ?? "SECRET_STORE_ERROR";
  }
}

export class OpenBaoSecretStore {
  constructor(options = {}) {
    const env = options.env ?? process.env;
    this.address = String(
      options.address ?? env.OPENBAO_ADDR ?? "https://openbao:8200",
    ).replace(/\/$/, "");
    this.mount = String(
      options.mount ?? env.OPENBAO_KV_MOUNT ?? "smart-school",
    ).replace(/^\/+|\/+$/g, "");
    this.roleIdFile = options.roleIdFile ?? env.OPENBAO_ROLE_ID_FILE;
    this.secretIdFile = options.secretIdFile ?? env.OPENBAO_SECRET_ID_FILE;
    this.caCertificateFile =
      options.caCertificateFile ?? env.NODE_EXTRA_CA_CERTS;
    this.fetch = options.fetch ?? globalThis.fetch;
    this.timeoutMs =
      options.timeoutMs ?? Number(env.OPENBAO_TIMEOUT_MS ?? 5000);
    this.maxRetries =
      options.maxRetries ?? Number(env.OPENBAO_MAX_RETRIES ?? 2);
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? delay;
    this.token = null;
    this.tokenExpiresAt = 0;
    this.loginPromise = null;
    let address;
    try {
      address = new URL(this.address);
    } catch {
      throw new SecretStoreError("OPENBAO_ADDR must be a valid HTTPS URL.", {
        code: "CONFIGURATION",
      });
    }
    if (
      address.protocol !== "https:" ||
      address.username ||
      address.password ||
      address.pathname !== "/" ||
      address.search ||
      address.hash
    )
      throw new SecretStoreError("OPENBAO_ADDR must use HTTPS.", {
        code: "CONFIGURATION",
      });
    if (
      typeof this.caCertificateFile !== "string" ||
      !isAbsolute(this.caCertificateFile)
    )
      throw new SecretStoreError(
        "NODE_EXTRA_CA_CERTS must point to the mounted OpenBao CA certificate.",
        { code: "CONFIGURATION" },
      );
    try {
      accessSync(this.caCertificateFile, fsConstants.R_OK);
      const caPem = readFileSync(this.caCertificateFile, "utf8");
      if (
        !caPem.includes("-----BEGIN CERTIFICATE-----") ||
        !caPem.includes("-----END CERTIFICATE-----")
      )
        throw new Error("invalid certificate file");
    } catch {
      throw new SecretStoreError(
        "The mounted OpenBao CA certificate is unavailable or invalid.",
        { code: "CA_CERTIFICATE_UNAVAILABLE" },
      );
    }
    if (
      env.NODE_TLS_REJECT_UNAUTHORIZED === "0" ||
      process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0"
    )
      throw new SecretStoreError(
        "Insecure TLS verification is forbidden for OpenBao.",
        { code: "INSECURE_TLS_CONFIGURATION" },
      );
    const productionMode =
      env.NODE_ENV === "production" || process.env.NODE_ENV === "production";
    if (
      productionMode &&
      process.env.NODE_EXTRA_CA_CERTS !== this.caCertificateFile
    )
      throw new SecretStoreError(
        "NODE_EXTRA_CA_CERTS must be set to the mounted OpenBao CA before Node starts.",
        { code: "CONFIGURATION" },
      );
    if (productionMode && options.fetch)
      throw new SecretStoreError(
        "Custom HTTP transports are disabled for production OpenBao access.",
        { code: "INSECURE_TLS_CONFIGURATION" },
      );
    if (
      !/^[A-Za-z0-9_-]+$/.test(this.mount) ||
      !this.fetch ||
      !Number.isInteger(this.timeoutMs) ||
      this.timeoutMs < 1 ||
      !Number.isInteger(this.maxRetries) ||
      this.maxRetries < 0 ||
      this.maxRetries > 5
    )
      throw new SecretStoreError(
        "OpenBao secret-store configuration is invalid.",
        { code: "CONFIGURATION" },
      );
    if (!this.roleIdFile || !this.secretIdFile)
      throw new SecretStoreError(
        "OpenBao AppRole credential file paths are required.",
        { code: "MISSING_CREDENTIALS" },
      );
  }

  path(secretReference) {
    if (typeof secretReference !== "string" || !secretReference.length)
      throw new SecretStoreError("A secret reference is required.", {
        code: "INVALID_REFERENCE",
      });
    const id = createHash("sha256")
      .update(secretReference, "utf8")
      .digest("hex");
    return `${this.mount}/data/schools/${id}`;
  }

  async put(secretReference, value) {
    await this.request(
      "PUT",
      this.path(secretReference),
      { data: value },
      { retryWrite: false },
    );
  }

  async get(secretReference) {
    const result = await this.request("GET", this.path(secretReference));
    if (!result?.data?.data || typeof result.data.data !== "object")
      throw new SecretStoreError(
        "OpenBao returned an invalid secret response.",
        { code: "INVALID_RESPONSE" },
      );
    return result.data.data;
  }

  async delete(secretReference) {
    await this.request("DELETE", this.path(secretReference), undefined, {
      retryWrite: true,
    });
  }

  async login() {
    if (this.token && this.now() < this.tokenExpiresAt - 30_000)
      return this.token;
    if (this.loginPromise) return this.loginPromise;
    this.loginPromise = (async () => {
      let roleId, secretId;
      try {
        [roleId, secretId] = await Promise.all([
          readFile(this.roleIdFile, "utf8"),
          readFile(this.secretIdFile, "utf8"),
        ]);
      } catch {
        throw new SecretStoreError(
          "OpenBao AppRole credential files are unavailable.",
          { code: "MISSING_CREDENTIALS" },
        );
      }
      roleId = roleId.trim();
      secretId = secretId.trim();
      if (!roleId || !secretId)
        throw new SecretStoreError("OpenBao AppRole credentials are empty.", {
          code: "MISSING_CREDENTIALS",
        });
      const response = await this.fetchWithRetry(
        `${this.address}/v1/auth/approle/login`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ role_id: roleId, secret_id: secretId }),
        },
        true,
      );
      if (!response.ok)
        throw await this.responseError(
          response,
          "OpenBao AppRole authentication failed.",
          "AUTHENTICATION_FAILED",
        );
      let body;
      try {
        body = await response.json();
      } catch {
        throw new SecretStoreError(
          "OpenBao returned an invalid authentication response.",
          { code: "INVALID_RESPONSE" },
        );
      }
      const auth = body?.auth;
      if (
        typeof auth?.client_token !== "string" ||
        !auth.client_token ||
        !Number.isFinite(auth.lease_duration) ||
        auth.lease_duration < 1
      )
        throw new SecretStoreError("OpenBao returned invalid token metadata.", {
          code: "INVALID_RESPONSE",
        });
      this.token = auth.client_token;
      this.tokenExpiresAt = this.now() + auth.lease_duration * 1000;
      return this.token;
    })().finally(() => {
      this.loginPromise = null;
    });
    return this.loginPromise;
  }

  async request(method, path, body, options = {}) {
    let reauthenticated = false;
    for (;;) {
      const token = await this.login();
      const headers = {
        "x-vault-token": token,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      };
      let response;
      try {
        response = await this.fetchWithRetry(
          `${this.address}/v1/${path}`,
          {
            method,
            headers,
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          },
          method === "GET" || options.retryWrite === true,
        );
      } catch (error) {
        if (error instanceof SecretStoreError) throw error;
        throw this.sanitizeTransportError(error);
      }
      if (
        (response.status === 401 || response.status === 403) &&
        !reauthenticated
      ) {
        const permissionDenied =
          response.status === 403
            ? await this.responseError(
                response,
                "OpenBao denied the secret-store operation.",
                "PERMISSION_DENIED",
              )
            : undefined;
        if (this.token === token) {
          this.token = null;
          this.tokenExpiresAt = 0;
        }
        reauthenticated = true;
        try {
          await this.login();
        } catch (error) {
          if (permissionDenied) throw permissionDenied;
          throw error;
        }
        continue;
      }
      if (response.status === 403)
        throw await this.responseError(
          response,
          "OpenBao denied the secret-store operation.",
          "PERMISSION_DENIED",
        );
      if (response.status === 404 && method === "GET")
        throw new SecretStoreError(
          "The requested school secret was not found.",
          { code: "NOT_FOUND" },
        );
      if (method === "DELETE" && response.status === 404) return;
      if (!response.ok)
        throw await this.responseError(
          response,
          "OpenBao secret-store operation failed.",
        );
      if (response.status === 204) return undefined;
      try {
        return await response.json();
      } catch {
        if (response.status === 200 && method === "DELETE") return undefined;
        throw new SecretStoreError(
          "OpenBao returned an invalid secret response.",
          { code: "INVALID_RESPONSE" },
        );
      }
    }
  }

  async fetchWithRetry(url, init, retrySafe) {
    let lastError;
    const attempts = retrySafe ? this.maxRetries + 1 : 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        const response = await this.fetch(url, {
          ...init,
          redirect: "manual",
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        if (response.status >= 300 && response.status < 400)
          throw new SecretStoreError(
            "OpenBao returned a redirect; redirects are not allowed.",
            { code: "REDIRECT_REJECTED" },
          );
        if (response.status < 500 || attempt + 1 === attempts) return response;
        lastError = new SecretStoreError(
          "OpenBao is temporarily unavailable.",
          { code: "UPSTREAM_UNAVAILABLE" },
        );
      } catch (error) {
        if (error instanceof SecretStoreError) throw error;
        lastError = this.sanitizeTransportError(error);
        if (
          !retrySafe ||
          attempt + 1 === attempts ||
          lastError.code === "TLS_ERROR"
        )
          throw lastError;
      }
      await this.sleep(Math.min(100 * 2 ** attempt, 1000));
    }
    throw lastError;
  }

  async responseError(response, fallback, code = "UPSTREAM_ERROR") {
    if (response.status === 403) code = "PERMISSION_DENIED";
    if (response.status === 401) code = "AUTHENTICATION_FAILED";
    if (response.status >= 500) code = "UPSTREAM_UNAVAILABLE";
    return new SecretStoreError(`${fallback} (HTTP ${response.status}).`, {
      code,
    });
  }

  sanitizeTransportError(error) {
    const cause = error?.cause?.code ?? error?.code;
    if (cause && /CERT|TLS|SSL|UNABLE_TO_VERIFY/i.test(String(cause)))
      return new SecretStoreError(
        "OpenBao TLS certificate verification failed; check NODE_EXTRA_CA_CERTS.",
        { code: "TLS_ERROR" },
      );
    if (
      error?.name === "TimeoutError" ||
      error?.name === "AbortError" ||
      /timeout|aborted/i.test(error?.message ?? "")
    )
      return new SecretStoreError("OpenBao request timed out.", {
        code: "TIMEOUT",
      });
    return new SecretStoreError("OpenBao could not be reached.", {
      code: "CONNECTION_ERROR",
    });
  }
}

export function createSecretStore(options = {}) {
  const env = options.env ?? process.env;
  const driver = String(
    options.driver ??
      env.SECRET_STORE_DRIVER ??
      (env.NODE_ENV === "production" ? "openbao" : "local"),
  ).toLowerCase();
  if (env.NODE_ENV === "production" && driver !== "openbao")
    throw new SecretStoreError(
      "Production requires SECRET_STORE_DRIVER=openbao.",
      { code: "PRODUCTION_DRIVER_REQUIRED" },
    );
  if (driver === "openbao") return new OpenBaoSecretStore({ ...options, env });
  if (driver === "local")
    return new LocalEncryptedSecretStore(
      options.localOptions ?? {
        directory: env.LOCAL_SECRET_DIRECTORY,
        key: env.DATABASE_SECRET_ENCRYPTION_KEY,
      },
    );
  throw new SecretStoreError("SECRET_STORE_DRIVER must be local or openbao.", {
    code: "CONFIGURATION",
  });
}

export function validateProductionSecretStore(env = process.env) {
  if (env.NODE_ENV !== "production") return;
  const store = createSecretStore({ env });
  if (!(store instanceof OpenBaoSecretStore))
    throw new SecretStoreError(
      "Production requires a production-capable OpenBao secret store.",
      { code: "PRODUCTION_DRIVER_REQUIRED" },
    );
}
