import { chromium } from "playwright";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import assert from "node:assert/strict";
const secrets = JSON.parse(
  readFileSync(homedir() + "/.smart-school-builder-local.json"),
);
const port = Number(process.env.BUILDER_WEB_PORT || 4201);
const api = "http://localhost:3000/api/v1",
  web = "http://localhost:" + port,
  school = "http://cinematic-lab.localhost:4300";
const dir = new URL(
  "../../../docs/website-builder/cinematic/",
  import.meta.url,
);
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];
async function page() {
  const p = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  p.setDefaultTimeout(45000);
  p.on("request", (r) => {
    if (r.url().startsWith(api) && r.headers()["authorization"])
      p.token = r.headers()["authorization"];
  });
  p.on("pageerror", (e) => {
    console.log(e.message.slice(0, 140));
    errors.push(e.message);
  });
  p.on("dialog", (d) => d.accept());
  p.on("response", (r) => {
    if (r.status() >= 400)
      errors.push(r.status() + " " + r.url().slice(0, 110));
  });
  return p;
}
async function shot(p, name) {
  await p.waitForTimeout(600);
  await p.screenshot({
    path: decodeURIComponent(new URL(name + ".png", dir).pathname).replace(
      /^\/(\w:)/,
      "$1",
    ),
  });
}
async function login(p, admin) {
  const role = admin ? "platform" : "school";
  await p.goto(admin ? web + "/platform/login" : school + "/login");
  await p.fill(
    "#" + role + "-email",
    admin ? "builder-admin@example.test" : "cinematic-lab-admin@example.test",
  );
  await p.fill(
    "#" + role + "-password",
    admin ? secrets.admin : secrets.school,
  );
  await p.click("button[type=submit]");
  await p.locator(".desktop-toggle").waitFor();
}
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).first();
const visitor = await page(),
  admin = await page(),
  cms = await page();
try {
  await login(admin, true);
  await login(cms, false);
  const host = "cinematic-lab.localhost";
  const call = async (p, path, method = "GET", data, status = 200) => {
    const headers = { Authorization: p.token, "X-Tenant-Host": host };
    const response = await p.request.fetch(api + "/" + path, {
      method,
      headers,
      data,
    });
    assert.ok(
      response.status() === status ||
        (status === 200 && response.status() === 201),
      path +
        " " +
        response.status() +
        " " +
        (response.ok() ? "" : (await response.text()).slice(0, 150)),
    );
    return response.json();
  };
  const root = "school/website",
    key = "premium-cinematic-banner",
    tag = "school-" + key;
  const url = "http://cinematic-lab.localhost:" + port + "/";
  const state = () => call(cms, root);
  const live = async () =>
    (
      await fetch(api + "/public/website", {
        headers: { "X-Tenant-Host": host },
      })
    ).json();
  const before = await state();
  assert.equal(before.hostname, host);
  const spec = await call(admin, "website-builder/components/" + key);
  assert.equal(spec.category, "banner");
  const thumb = async (p, section) => {
    await section.locator(".visual img").evaluate((img) => img.decode());
    const image = await section.screenshot({ animations: "disabled" });
    const data = await p.evaluate(async (b64) => {
      const img = new Image();
      img.src = "data:image/png;base64," + b64;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = 560;
      c.height = Math.round((560 * img.height) / img.width);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL("image/webp", 0.91).split(",")[1];
    }, image.toString("base64"));
    const dest = new URL(
      "../../../apps/web/public/assets/website-builder/",
      import.meta.url,
    );
    mkdirSync(dest, { recursive: true });
    writeFileSync(new URL(key + "-v1.webp", dest), Buffer.from(data, "base64"));
  };
  if (!process.argv.includes("--capture")) {
    if (before.pending && !process.argv.includes("--resume-lab"))
      throw Error("Unpublished lab draft. Inspect before resuming.");
    if (before.draft.lists.banners.some((r) => r.public !== "1")) {
      const original = before.versions.find((r) => r.revision === 1);
      await call(cms, root + "/restore/" + original.id, "POST", {
        revision: before.revision,
      });
    }
    const previous = await live();
    await admin.getByRole("link", { name: "Website Builder" }).click();
    await admin.locator(".mini").first().waitFor();
    await admin
      .locator('select[aria-label="School"]')
      .selectOption({ label: "Cedar Hill Academy · cinematic-lab" });
    await admin.locator(".studio progress").waitFor({ state: "hidden" });
    await button(admin, "Create Layout").click();
    const drag = async (key, zone = ".sheet layout-tree > .zone") => {
      await admin
        .locator('[data-key="' + key + '"]')
        .dragTo(admin.locator(zone).last());
      await admin
        .locator(".sheet ." + key)
        .first()
        .waitFor({ state: "attached" });
    };
    await drag("header-01");
    await drag(key);
    await drag("admissions-01");
    await drag("footer-01");
    await admin.locator('select[aria-label="Category"]').selectOption("banner");
    await admin.locator(".sheet ." + key).click();
    await admin
      .locator(".props label")
      .filter({ hasText: "Image focus" })
      .locator("select")
      .selectOption("right");
    await admin.fill(
      '[aria-label="Layout name"]',
      "Cinematic showcase " + Date.now(),
    );
    await button(admin, "Preview").click();
    await button(admin, "1440px").click();
    await admin
      .locator(".sheet " + tag + " .visual img")
      .evaluate((img) => img.decode());
    await button(admin, "Edit").click();
    await admin.locator(".desk").evaluate((e) => e.scrollTo(0, 0));
    await admin
      .locator('input[placeholder="Search components"]')
      .fill("Premium");
    await admin.locator(".capture").evaluate((img) => img.decode());
    await admin
      .locator(".props")
      .evaluate((e) => e.scrollTo(0, e.scrollHeight));
    await shot(admin, "builder");
    await button(admin, "Save draft").click();
    await admin.getByText("Layout saved").waitFor();
    await button(admin, "Assign to school").click();
    await admin.getByText(/Assigned to school draft/).waitFor();
    const assigned = await state();
    const block = assigned.draftDesign.pages[0].blocks.find(
      (b) => b.key === key,
    );
    assert.equal(block.style.focus, "right");
    assert.deepEqual((await live()).design, previous.design);
    console.log("Drag, configure, preview, save and assignment passed");
    await cms.goto(school + "/school/website/banners");
    await cms.locator(".studio progress").waitFor({ state: "hidden" });
    await cms.locator(".studio .record").first().waitFor();
    const n = assigned.draft.lists.banners.length;
    if (n === 5) {
      await button(cms, "＋ Add new").click();
      const files = await Promise.all(
        [0, 1].map(async (i) => {
          const id = assigned.draft.lists.banners[i].image;
          const resp = await cms.request.get(
            api + "/" + root + "/media/" + id,
            { headers: { Authorization: cms.token, "X-Tenant-Host": host } },
          );
          assert.ok(resp.ok());
          return {
            name: "campus-" + i + ".webp",
            mimeType: "image/webp",
            buffer: await resp.body(),
          };
        }),
      );
      await cms.locator("#cms-image").setInputFiles(files);
      await cms.waitForFunction(
        () => document.querySelectorAll(".studio .record").length === 7,
      );
      await cms.locator(".studio progress").waitFor({ state: "hidden" });
      await button(cms, "Save draft").click();
      await cms.getByText("Draft saved", { exact: true }).waitFor();
    }
    await shot(cms, "cms");
    let draft = await state();
    const content = draft.draft;
    assert.equal(content.lists.banners.length, 7);
    const uploads = content.lists.banners.filter((r) => r.public !== "1");
    assert.equal(uploads.length, 2);
    content.lists.banners = content.lists.banners.filter(
      (r) => r.public === "1",
    );
    content.lists.banners[0].image = uploads[1].image;
    content.lists.banners[1].image = uploads[0].image;
    Object.assign(content.lists.banners[0], {
      title: "A world of discovery",
      titleHi: "खोज की नई दुनिया",
      subtitle: "Cedar Hill Academy",
      subtitleHi: "सीडर हिल अकादमी",
      description:
        "From the first question to the next big idea, every student has room to explore.",
      descriptionHi:
        "पहले सवाल से लेकर नए विचार तक, हर विद्यार्थी को यहाँ सीखने और खोजने की आज़ादी है।",
      buttonText: "Explore admissions",
      buttonTextHi: "प्रवेश की जानकारी",
      url: "#admissions",
    });
    Object.assign(content.settings, {
      auto: "1",
      duration: "9",
      pause: "1",
      arrows: "1",
      dots: "1",
    });
    await call(cms, root + "/draft", "PUT", {
      revision: draft.revision,
      content,
    });
    draft = await state();
    await call(cms, root + "/publish", "POST", { revision: draft.revision });
    assert.deepEqual((await live()).design, draft.draftDesign);
    console.log("School CMS multiple upload and publish passed");
  }
  await visitor.setViewportSize({ width: 1440, height: 960 });
  await visitor.goto(url);
  const hero = visitor.locator(tag + " section");
  await hero.waitFor();
  await hero.locator(".visual img").evaluate((img) => img.decode());
  await visitor.waitForTimeout(1000);
  await shot(visitor, "desktop");
  if (process.argv.includes("--thumbnail")) {
    await thumb(visitor, hero);
    console.log("Thumbnail generated");
    await browser.close();
    process.exit(0);
  }
  await hero.getByRole("button", { name: "Next slide" }).click();
  await hero.locator("strong").filter({hasText: /^02$/}).waitFor();
  await hero.getByRole("button", { name: "Previous slide" }).click();
  await hero.locator("strong").filter({hasText: /^01$/}).waitFor();
  await visitor.locator("header .tools button").first().click();
  await hero.getByText("खोज की नई दुनिया").waitFor();
  await visitor.setViewportSize({ width: 820, height: 1030 });
  await shot(visitor, "tablet-hi");
  await visitor.setViewportSize({ width: 390, height: 844 });
  await hero.getByText("खोज की नई दुनिया").waitFor();
  await shot(visitor, "mobile");
  assert.equal(
    await visitor.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Cinematic public rendering, navigation, Hindi and responsive checks passed",
  );
} catch (e) {
  for (const p of [admin, cms, visitor])
    console.log(p.url(), (await p.locator("body").innerText()).slice(-160));
  throw e;
} finally {
  await browser.close();
}
