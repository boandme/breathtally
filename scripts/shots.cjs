// Screenshot capture: node scripts/shots.cjs (expects `npm start` on :3000)
const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://localhost:3000";
const OUT = "docs/screenshots";
(async () => {
const args = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
if (process.env.FAKE_VIDEO) args.push(`--use-file-for-fake-video-capture=${process.env.FAKE_VIDEO}`);
const browser = await chromium.launch({ args });
const only = process.argv[2];
const desk = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1, permissions: ["camera"] });
  return [ctx, await ctx.newPage()];
};
async function tapAt(page, bpm, seconds, jitter = 0.08) {
  const period = 60000 / bpm;
  const start = Date.now();
  let k = 0;
  while (Date.now() - start < seconds * 1000) {
    const target = 400 + k * period * (1 + (Math.random() * 2 - 1) * jitter);
    const wait = start + target - Date.now();
    if (wait > 0) await page.waitForTimeout(wait);
    await page.keyboard.press("Space");
    k++;
  }
}
const run = (name) => !only || only === name;

if (run("landing")) {
  const [ctx, page] = await desk();
  await page.goto(BASE + "/");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/01-landing.png` });
  await ctx.close();
}
if (run("setup")) {
  const [ctx, page] = await desk();
  await page.goto(BASE + "/count?source=demo");
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/02-count-setup.png` });
  await ctx.close();
}
if (run("result")) {
  const [ctx, page] = await desk();
  await page.goto(BASE + "/count?source=demo");
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Start counting" }).click();
  await tapAt(page, 41.9, 12);
  await page.screenshot({ path: `${OUT}/03-counting.png` });
  await tapAt(page, 41.9, 17);
  await page.getByText(/Counts agree|disagree|Video estimate only|Your count/).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/04-result-agree.png` });
  await page.screenshot({ path: `${OUT}/05-result-waveform.png`, fullPage: true, clip: { x: 0, y: 190, width: 1500, height: 1000 } });
  await ctx.close();
}
if (run("camera")) {
  const [ctx, page] = await desk();
  await page.goto(BASE + "/count");
  await page.getByText("Camera", { exact: true }).click();
  await page.getByRole("button", { name: "Turn camera on" }).click();
  await page.waitForTimeout(1000);
  await page.getByText("12 months up to 5 years").click();
  await page.getByText("30 seconds", { exact: true }).click();
  await page.getByRole("button", { name: "Start counting" }).click();
  await tapAt(page, 36, 29, 0.05);
  await page.getByText(/Counts agree|disagree|Video estimate only|Your count/).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${OUT}/${process.env.SHOT_NAME ?? "06-result-refused"}.png` });
  await ctx.close();
}
if (run("practice")) {
  const [ctx, page] = await desk();
  await page.goto(BASE + "/practice");
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: /Start the 30-second round/ }).click();
  await tapAt(page, Number(process.env.PRACTICE_BPM ?? 50), 30, 0.12);
  await page.getByRole("button", { name: "Next clip" }).waitFor({ timeout: 5000 });
  await page.screenshot({ path: `${OUT}/08-practice.png` });
  await ctx.close();
}
if (run("method")) {
  const [ctx, page] = await desk();
  await page.goto(BASE + "/method");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.42));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/09-method.png` });
  await ctx.close();
}
if (run("mobile")) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(BASE + (process.env.MOBILE_PATH ?? "/"));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${process.env.MOBILE_NAME ?? "10-mobile"}.png` });
  await ctx.close();
}
await browser.close();
})();
