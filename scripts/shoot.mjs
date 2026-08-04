/**
 * Dev helper: signs in as the demo account and screenshots a page, reporting
 * console errors and any request that leaks to cesium.com.
 *
 *   node scripts/shoot.mjs <path> <outfile> [waitMs]
 */
import { chromium } from "playwright";

const [, , targetPath = "/", outFile = "/tmp/shot.png", waitMs = "9000"] =
  process.argv;

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--no-sandbox",
  ],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();

const errors = [];
const ionRequests = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("pageerror", (e) => errors.push(`PAGEERROR: ${e.message}`));
page.on("request", (r) => {
  if (r.url().includes("cesium.com")) ionRequests.push(r.url());
});

await page.goto("http://localhost:3000/login", { waitUntil: "networkidle" });
await page.fill("input[name=email]", "demo@friends.app");
await page.fill("input[name=password]", "demo1234");
await page.click("button[type=submit]");
await page.waitForURL("http://localhost:3000/", { timeout: 40000 });

if (targetPath !== "/") {
  await page.goto(`http://localhost:3000${targetPath}`, {
    waitUntil: "networkidle",
  });
}

await page.waitForTimeout(Number(waitMs));
// Hide Next's dev overlay so it doesn't cover the UI being reviewed.
await page.addStyleTag({
  content: "nextjs-portal, #__next-dev-overlay { display: none !important; }",
});
await page.screenshot({ path: outFile });

console.log(`screenshot: ${outFile}`);
console.log(`requests to cesium.com: ${ionRequests.length}`);
console.log(`console errors: ${errors.length}`);
for (const e of errors.slice(0, 10)) console.log("   ", e.slice(0, 300));

await browser.close();
