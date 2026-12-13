export interface SchoolDatabaseCredentials {
  connectionString: string;
  databaseName: string;
  username: string;
  password: string;
}
export interface SecretStore {
  put(secretReference: string, value: SchoolDatabaseCredentials): Promise<void>;
  get(secretReference: string): Promise<SchoolDatabaseCredentials>;
  delete(secretReference: string): Promise<void>;
}
export interface SecretStoreOptions {
  driver?: string;
  env?: NodeJS.ProcessEnv;
  address?: string;
  mount?: string;
  roleIdFile?: string;
  secretIdFile?: string;
  caCertificateFile?: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
  localOptions?: { directory?: string; key?: string };
}
export declare class SecretStoreError extends Error {
  readonly code: string;
}
export declare class LocalEncryptedSecretStore implements SecretStore {
  constructor(options?: { directory?: string; key?: string });
  put(secretReference: string, value: SchoolDatabaseCredentials): Promise<void>;
  get(secretReference: string): Promise<SchoolDatabaseCredentials>;
  delete(secretReference: string): Promise<void>;
}
export declare class OpenBaoSecretStore implements SecretStore {
  constructor(options?: SecretStoreOptions);
  put(secretReference: string, value: SchoolDatabaseCredentials): Promise<void>;
  get(secretReference: string): Promise<SchoolDatabaseCredentials>;
  delete(secretReference: string): Promise<void>;
  path(secretReference: string): string;
}
export declare function createSecretStore(
  options?: SecretStoreOptions,
): SecretStore;
export declare function validateProductionSecretStore(
  env?: NodeJS.ProcessEnv,
): void;
