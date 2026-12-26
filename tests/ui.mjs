// End to end check of the interface in Chromium, using the browser storage fallback.
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const out = "test-results";
mkdirSync(out, { recursive: true });
const server = await preview({ preview: { port: 4173 } });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1366, height: 860 }, locale: "fr-FR" });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const nav = async (name) => {
  await page.locator("nav").getByRole("button", { name, exact: true }).click();
  // The next page only appears once the previous one has animated out.
  await page.waitForTimeout(900);
};

await page.route("https://lrclib.net/**", (r) => r.abort());
await page.goto("http://localhost:4173");
for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Continuer" }).click();
await page.getByRole("button", { name: "Terminer" }).click();
await page.waitForTimeout(600);
await shot("home");

await nav("Styles de paroles");
assert.equal(await page.getByRole("button", { name: /^Favori / }).count(), 33);
await page.getByRole("button", { name: "Favori Echo" }).click();
await page.getByRole("combobox", { name: "Tous" }).selectOption("favorites");
assert.equal(await page.getByRole("button", { name: /^Favori / }).count(), 1);
await page.getByRole("combobox", { name: "Tous" }).selectOption("all");
await page.waitForTimeout(800);
await shot("styles");

// Contact sheet of every style as rendered by the live engine.
const names = await page.getByRole("button", { name: /^Favori / }).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label").slice(7)));
const live = page.locator("canvas").last();
const preview_ = page.locator("div.xl\\:sticky canvas");
const scrub = page.getByRole("slider", { name: "Position dans l'aperçu" });
await page.getByRole("button", { name: "Pause" }).click();
const frames = [];
for (const name of names) {
  await page.locator("button[aria-pressed]", { hasText: name }).first().click();
  await scrub.fill("9.4");
  await page.waitForTimeout(700);
  frames.push({ name, data: (await preview_.screenshot()).toString("base64") });
}
assert.ok(live);
const sheet = await browser.newPage({ viewport: { width: 1600, height: 100 } });
await sheet.setContent(`<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(4,1fr);gap:4px;font:14px sans-serif;color:#fff">${frames.map((f) => `<div><img style="width:100%;display:block" src="data:image/png;base64,${f.data}">${f.name}</div>`).join("")}</body>`);
await sheet.screenshot({ path: `${out}/all-styles.png`, fullPage: true });
await sheet.close();

await nav("Palettes de couleurs");
await page.getByRole("textbox", { name: "Nom de la palette" }).fill("Essai");
await page.getByRole("button", { name: "Enregistrer comme palette" }).click();
await page.getByRole("button", { name: "Essai", exact: true }).waitFor();
await page.waitForTimeout(500);
await shot("colors");

await nav("Palettes de couleurs");
await page.getByRole("checkbox", { name: "Fond en arches de couleurs" }).check();
await page.getByRole("button", { name: "Couleurs de votre image" }).click();
await page.getByRole("slider", { name: "Bruit sur le fond et les paroles" }).fill("40");
await page.waitForTimeout(600);
const look = await page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem("lv.settings")).find((r) => r.key === "app").value).look);
assert.deepEqual([look.halo, look.grain, look.palette.id], [true, 40, "sunset"]);
await shot("halo");
await nav("Lumières");
await page.getByRole("heading", { name: "Lumières" }).waitFor();
await shot("lights");
await nav("Écrans");
assert.equal(await page.getByRole("checkbox", { name: "Couleur derrière les paroles" }).isDisabled(), true);
await nav("Palettes de couleurs");
await page.getByRole("checkbox", { name: "Fond en arches de couleurs" }).uncheck();

await nav("Écrans");
await page.getByRole("checkbox", { name: "Couleur derrière les paroles" }).check();
await page.getByRole("textbox", { name: "Couleur du fond HEX" }).fill("#112233");
await page.waitForTimeout(500);
const stored = () => page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem("lv.settings")).find((r) => r.key === "app").value));
assert.deepEqual([(await stored()).look.backdrop, (await stored()).look.backdropFollow], ["#112233", false]);
await page.getByRole("button", { name: "Cacher mon fond d'écran" }).click();
await page.waitForTimeout(500);
const overlay = (await stored()).overlay;
assert.deepEqual([overlay.visible, overlay.fullscreen, overlay.desktop, overlay.alwaysOnTop], [true, true, true, false]);
await shot("backdrop");

await nav("Importer des paroles");
writeFileSync(`${out}/Artiste - Demo.lrc`, "[00:01.00]Une ligne de démonstration\n[00:04.00]<00:04.00>Puis <00:04.50>une <00:05.00>autre\n[00:07.00]La fin\n");
await page.locator('input[type=file]').setInputFiles(`${out}/Artiste - Demo.lrc`);
await page.getByRole("textbox", { name: "Texte 3" }).waitFor();
assert.equal(await page.getByRole("textbox", { name: /^Texte \d/ }).count(), 3);
await page.getByRole("textbox", { name: "Texte 3" }).fill("La toute fin");
await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
await page.getByRole("button", { name: "Enregistré" }).waitFor();
await page.waitForTimeout(500);
await shot("import");
writeFileSync(`${out}/bad.txt`, "x");
await page.locator('input[type=file]').setInputFiles(`${out}/bad.txt`);
await page.getByRole("alert").filter({ hasText: "non pris en charge" }).waitFor();

for (const [label, file] of [["Lecteur", "now"], ["Écrans", "displays"], ["Sources musicales", "sources"], ["Réglages", "settings"], ["À propos", "about"]]) {
  await nav(label);
  await page.waitForTimeout(400);
  await shot(file);
}
await nav("Réglages");
for (const tab of await page.getByRole("tab").all()) await tab.click();
await page.getByRole("tab", { name: "Général" }).click();
await page.getByRole("combobox", { name: "Langue" }).selectOption("en");
await page.waitForTimeout(500);
await page.reload();
await page.locator("nav").getByRole("button", { name: "Lyric Styles" }).waitFor();
await nav("Import Lyrics");
assert.equal(await page.getByText("Demo", { exact: false }).count() > 0, true);

await browser.close();
await new Promise((r) => server.httpServer.close(r));
assert.deepEqual(errors.filter((e) => !e.includes("lrclib")), []);
console.log("UI checks passed");
