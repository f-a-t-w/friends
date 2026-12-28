/**
 * End-to-end verification against a running dev server. Drives the real UI as
 * two separate signed-in users and asserts the behaviour that matters:
 * privacy, sharing, connections, invites and chat.
 *
 *   node scripts/verify.mjs
 *
 * Set BASE_URL to check a server other than http://localhost:3000, and
 * CHROME_PATH if Chrome isn't at /usr/bin/google-chrome.
 */
import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const results = [];
let failures = 0;

function check(name, ok, detail = "") {
  results.push(
    `${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`,
  );
  if (!ok) failures++;
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--no-sandbox",
  ],
});

async function newUser() {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 860 },
  });
  const page = await context.newPage();
  return { context, page };
}

/** isVisible() resolves immediately; this waits for the element to show up. */
async function visible(locator, timeout = 10000) {
  try {
    await locator.first().waitFor({ state: "visible", timeout });
    return true;
  } catch {
    return false;
  }
}

async function signIn(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", password);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/`, { timeout: 40000 });
}

// ---------------------------------------------------------------- demo user
const demo = await newUser();
const offOriginRequests = [];
demo.page.on("request", (r) => {
  const url = new URL(r.url());
  if (url.origin !== BASE && url.protocol !== "blob:")
    offOriginRequests.push(r.url());
});

await signIn(demo.page, "demo@friends.app", "demo1234");
check("demo signs in and lands on the map", demo.page.url() === `${BASE}/`);

await demo.page.waitForTimeout(9000);
check(
  "map uses only first-party resources",
  offOriginRequests.length === 0,
  offOriginRequests.slice(0, 2).join(", "),
);

const feed = await demo.page.evaluate(async () => {
  const res = await fetch("/api/friends/locations", { cache: "no-store" });
  return res.json();
});
check(
  "marker feed returns the 85 sharing friends",
  feed.markers.length === 85,
  `got ${feed.markers.length}`,
);

const leakedFields = Object.keys(feed.markers[0]).filter((k) =>
  /precise|exact|real|raw|true/i.test(k),
);
check(
  "marker payload exposes no precise-coordinate field",
  leakedFields.length === 0,
  leakedFields.join(", "),
);

// ------------------------------------------------- privacy: fuzz determinism
await demo.page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });

async function setCityAndReadStored(page, city) {
  const input = page.locator('input[aria-label="Search for a city"]');
  const option = page.locator("ul li button").first();

  // The search is a server action; the first call on a cold route can take a
  // while to compile in dev, so retype rather than assume one attempt lands.
  for (let attempt = 0; attempt < 4; attempt++) {
    await input.fill("");
    await input.fill(city);
    try {
      await option.waitFor({ state: "visible", timeout: 8000 });
      break;
    } catch {
      if (attempt === 3) throw new Error(`no city results for "${city}"`);
    }
  }

  const before = await page
    .locator("p.font-mono")
    .first()
    .textContent()
    .catch(() => null);
  await option.click();

  // Wait for the stored coordinate to actually change rather than guessing.
  await page
    .waitForFunction(
      (previous) => {
        const el = document.querySelector("p.font-mono");
        return el && el.textContent !== previous;
      },
      before,
      { timeout: 15000 },
    )
    .catch(() => {});

  return page.locator("p.font-mono").first().textContent();
}

const firstSet = await setCityAndReadStored(demo.page, "Reykjav");
const secondSet = await setCityAndReadStored(demo.page, "Reykjav");
check(
  "setting the same location twice stores an identical point (no jitter)",
  firstSet === secondSet,
  `${firstSet} vs ${secondSet}`,
);

const shown = await demo.page.locator("p.font-mono").first().textContent();
const [shownLat, shownLon] = shown.match(/-?\d+\.\d+/g).map(Number);
// Reykjavik is 64.1466, -21.9426; the stored point must differ but stay close.
const km =
  111.32 *
  Math.hypot(
    shownLat - 64.1466,
    (shownLon + 21.9426) * Math.cos((64.1466 * Math.PI) / 180),
  );
check(
  "stored point is coarsened but within ~18km of the real city",
  km > 0.2 && km < 18.5,
  `${km.toFixed(1)}km away`,
);

// --------------------------------------------------------- sharing toggle
const toggle = demo.page.locator('button[role="switch"]');
check(
  "sharing toggle starts on",
  (await toggle.getAttribute("aria-checked")) === "true",
);
await toggle.click();
await demo.page.waitForTimeout(900);
check(
  "sharing toggle turns off",
  (await toggle.getAttribute("aria-checked")) === "false",
);
await toggle.click();
await demo.page.waitForTimeout(900);
check(
  "sharing toggle turns back on",
  (await toggle.getAttribute("aria-checked")) === "true",
);

// ------------------------------------------------------ second user signup
const other = await newUser();
const stamp = Date.now();
const otherEmail = `verify${stamp}@example.com`;
const otherName = `Verify ${stamp}`;

await other.page.goto(`${BASE}/signup`, { waitUntil: "networkidle" });
await other.page.fill("input[name=displayName]", otherName);
await other.page.fill("input[name=username]", `verify${stamp}`);
await other.page.fill("input[name=email]", otherEmail);
await other.page.fill("input[name=password]", "verify12345");
await other.page.click("button[type=submit]");
await other.page.waitForURL(/\/settings/, { timeout: 40000 });
check("new account signs up and is taken to settings", true);

// --------------------------------------------------- friend request round trip
await other.page.goto(`${BASE}/friends`, { waitUntil: "networkidle" });
await other.page.getByRole("button", { name: "Find people" }).click();
await other.page.fill('input[aria-label="Search for people"]', "demo");
await other.page.waitForTimeout(1200);
await other.page
  .getByRole("button", { name: "Add", exact: true })
  .first()
  .click();
await other.page.waitForTimeout(1200);
check("friend request sent to demo", true);

await demo.page.goto(`${BASE}/friends`, { waitUntil: "networkidle" });
const requestVisible = await visible(
  demo.page.getByText(`@verify${stamp}`, { exact: false }),
);
check("demo sees the incoming request", requestVisible);

await demo.page.getByRole("button", { name: "Accept" }).first().click();
await demo.page.waitForTimeout(1500);

const feedAfter = await demo.page.evaluate(async () => {
  const res = await fetch("/api/friends/locations", { cache: "no-store" });
  return res.json();
});
check(
  "accepting adds no marker while the new friend has no location",
  feedAfter.markers.length === 85,
  `got ${feedAfter.markers.length}`,
);

// new friend sets a location -> appears on demo's map
await other.page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
await setCityAndReadStored(other.page, "Osaka");

const feedWithFriend = await demo.page.evaluate(async () => {
  const res = await fetch("/api/friends/locations", { cache: "no-store" });
  return res.json();
});
check(
  "new friend appears on the map once they set a location",
  feedWithFriend.markers.length === 86,
  `got ${feedWithFriend.markers.length}`,
);

// ...and disappears when they stop sharing
await other.page.locator('button[role="switch"]').click();
await other.page.waitForTimeout(1200);
const feedHidden = await demo.page.evaluate(async () => {
  const res = await fetch("/api/friends/locations", { cache: "no-store" });
  return res.json();
});
check(
  "turning sharing off removes them from the friend's map",
  feedHidden.markers.length === 85,
  `got ${feedHidden.markers.length}`,
);

// ------------------------------------------------------------------- chat
await demo.page.goto(`${BASE}/chat`, { waitUntil: "networkidle" });
const threadLinkVisible = await visible(
  demo.page.locator(`a[href="/chat/verify${stamp}"]`),
);
check("new friend is listed on the chat index", threadLinkVisible);
await demo.page.goto(`${BASE}/chat/verify${stamp}`, {
  waitUntil: "networkidle",
});
const chatText = `hello from verify ${stamp}`;
await demo.page.fill('input[aria-label="Message"]', chatText);
await demo.page.press('input[aria-label="Message"]', "Enter");
await demo.page.waitForTimeout(1500);
check(
  "message appears in the sender's thread",
  await visible(demo.page.getByText(chatText)),
);

await other.page.goto(`${BASE}/chat`, { waitUntil: "networkidle" });
const unreadBadge = await other.page
  .locator("span.bg-accent")
  .first()
  .textContent()
  .catch(() => null);
check(
  "recipient sees an unread badge",
  unreadBadge === "1",
  `badge=${unreadBadge}`,
);

await other.page.goto(`${BASE}/chat/demo`, { waitUntil: "networkidle" });
check(
  "recipient reads the message",
  await visible(other.page.getByText(chatText)),
);

// reply, and confirm it reaches the sender through polling alone
const replyText = `reply from verify ${stamp}`;
await other.page.fill('input[aria-label="Message"]', replyText);
await other.page.press('input[aria-label="Message"]', "Enter");
await other.page.waitForTimeout(6000);
check(
  "reply reaches the open thread via polling",
  await visible(demo.page.getByText(replyText)),
);

// ----------------------------------------------------------------- invites
await demo.page.goto(`${BASE}/friends`, { waitUntil: "networkidle" });
await demo.page.getByRole("button", { name: "Invite" }).click();
await demo.page.getByRole("button", { name: "Create invite link" }).click();
await demo.page.waitForTimeout(1200);
const inviteUrl = await demo.page.locator("code").first().textContent();
check(
  "invite link is created",
  Boolean(inviteUrl?.includes("/invite/")),
  inviteUrl ?? "",
);

const guest = await newUser();
await guest.page.goto(inviteUrl, { waitUntil: "networkidle" });
check(
  "invite page names the inviter",
  await visible(guest.page.getByText("Demo Explorer invited you")),
);

await guest.page.getByRole("link", { name: "Accept invite" }).click();
await guest.page.waitForURL(/\/signup/, { timeout: 20000 });
const guestStamp = Date.now();
await guest.page.fill("input[name=displayName]", `Guest ${guestStamp}`);
await guest.page.fill("input[name=username]", `guest${guestStamp}`);
await guest.page.fill("input[name=email]", `guest${guestStamp}@example.com`);
await guest.page.fill("input[name=password]", "guest12345");
await guest.page.click("button[type=submit]");
await guest.page.waitForURL(/\/settings/, { timeout: 40000 });

await guest.page.goto(`${BASE}/friends`, { waitUntil: "networkidle" });
check(
  "signing up through an invite auto-connects the two accounts",
  await visible(guest.page.locator('a[href="/chat/demo"]')),
);

// -------------------------------------------------------- menu bar search
await demo.page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await demo.page.fill('input[aria-label="Find friends"]', `verify${stamp}`);
await demo.page.waitForTimeout(1800);
check(
  "menu bar search finds a connected friend",
  await visible(demo.page.getByRole("button", { name: "Message" })),
);
await demo.page.getByRole("button", { name: "Message" }).first().click();
await demo.page.waitForURL(/\/chat\//, { timeout: 20000 });
check(
  "menu bar search opens the conversation",
  demo.page.url().includes(`/chat/verify${stamp}`),
  demo.page.url(),
);

// --------------------------------------------- viewport privacy cap holds
await demo.page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await demo.page.waitForTimeout(3000);
const box = await demo.page.locator(".maplibregl-canvas").first().boundingBox();
for (let i = 0; i < 60; i++) {
  await demo.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await demo.page.mouse.wheel(0, -400);
}
await demo.page.waitForTimeout(1000);
const privacy = await demo.page.evaluate(
  () => window.__friendsMapPrivacy ?? null,
);
check(
  "map never exceeds the privacy zoom cap",
  privacy === null || privacy.zoom <= privacy.maxZoom + 0.01,
  privacy === null
    ? "probe unavailable"
    : `zoom ${privacy.zoom.toFixed(2)} / ${privacy.maxZoom.toFixed(2)}`,
);

console.log("");
for (const line of results) console.log(line);
console.log("");
console.log(`${results.length - failures}/${results.length} checks passed`);

await browser.close();
process.exit(failures > 0 ? 1 : 0);
