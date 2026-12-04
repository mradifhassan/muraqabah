// Loads the real extension in Chromium and serves mock YouTube/Facebook pages.
// This tests our logic; it cannot tell whether the live sites changed their markup.
const { chromium } = require("playwright");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.resolve(__dirname, "../..");
const VIDEOS = {
  clean000001: { title: "Linux kernel basics", author: "Kernel Talk", shortDescription: "Intro to modules" },
  titlehit002: { title: "ASMR tapping", author: "Soft Sounds", shortDescription: "relax" },
  channel0003: { title: "Rainy night", author: "Cozy ASMR", shortDescription: "rain" },
  deschit0004: { title: "Sleep well", author: "Night Owl", shortDescription: "x".repeat(300) + " asmr triggers" },
  broken00005: null
};

const card = (id, v) => `<ytd-video-renderer id="${id}">
  <a id="video-title" href="/watch?v=${id}" title="${v ? v.title : "Mystery"}">${v ? v.title : "Mystery"}</a>
  <span>${v && id !== "deschit0004" ? v.author : "someone"}</span></ytd-video-renderer>`;

function youtube(url) {
  if (url.pathname === "/watch") {
    const id = url.searchParams.get("v");
    const v = VIDEOS[id];
    const data = v ? `<script>var p={"videoDetails":${JSON.stringify({ videoId: id, ...v })}};</script>` : "";
    return `<title>watch</title><body>${data}<ytd-watch-flexy><div id="movie_player"><video></video></div></ytd-watch-flexy>`;
  }
  return `<title>(3) YouTube</title><body>
    <ytd-rich-shelf-renderer is-shorts id="shorts">Shorts</ytd-rich-shelf-renderer>
    <ytd-comments id="comments">comments</ytd-comments>
    ${Object.entries(VIDEOS).map(([id, v]) => card(id, v)).join("")}`;
}

const facebook = `<title>(2) Facebook</title><body>
  <div role="banner">top</div>
  <div role="main">
    <div><div role="button">What's on your mind?</div></div>
    <div role="article" id="p1">An ASMR post</div>
    <div role="article" id="p2">A normal post</div>
  </div>`;

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "mq-"));
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    args: [`--disable-extensions-except=${ROOT}`, `--load-extension=${ROOT}`]
  });
  await context.route(/https:\/\/www\.(youtube|facebook)\.com\//, (route) => {
    const url = new URL(route.request().url());
    const body = url.hostname.includes("youtube") ? youtube(url) : facebook;
    route.fulfill({ contentType: "text/html; charset=utf-8", body: "<!doctype html><meta charset=utf-8>" + body });
  });

  const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
  const extensionId = new URL(worker.url()).host;
  const set = (patch) => worker.evaluate((p) => chrome.storage.local.set(p), patch);
  const errors = [];
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  const page = await context.newPage();
  const wait = (ms = 1500) => page.waitForTimeout(ms);
  const shown = (sel) => page.locator(sel).isVisible();
  let passed = 0;
  const check = (value, expected, name) => {
    assert.strictEqual(value, expected, name);
    console.log("  ok", name);
    passed++;
  };

  await set({ keywords: ["asmr"], ytBlockShorts: true, ytHideComments: true, ytHideNotifications: true });
  await page.goto("https://www.youtube.com/results?search_query=sleep");
  await wait(2500);
  check(await shown("#clean000001"), true, "clean video is shown");
  check(await shown("#titlehit002"), false, "blocked word in title");
  check(await shown("#channel0003"), false, "blocked word in channel name");
  check(await shown("#deschit0004"), false, "blocked word deep in description");
  check(await shown("#broken00005"), false, "uncheckable video stays hidden");
  check(await shown("#shorts"), false, "Shorts shelf hidden");
  check(await shown("#comments"), false, "comments hidden");
  check(await page.title(), "YouTube", "tab counter removed");

  // YouTube reuses card elements: a reused card must be checked again.
  await page.evaluate(() => {
    const a = document.querySelector("#clean000001 a");
    a.href = "/watch?v=deschit0004";
    a.textContent = a.title = "Sleep well";
  });
  await wait(500);
  check(await shown("#clean000001"), false, "recycled card re-checked");

  await page.goto("https://www.youtube.com/results?search_query=best+ASMR");
  await wait();
  check((await page.locator("#mq-page h2").textContent()), "Blocked by Muraqabah", "blocked search page");

  await page.goto("https://www.youtube.com/watch?v=deschit0004");
  await wait();
  check((await page.locator("#mq-page h2").textContent()), "Blocked by Muraqabah", "direct link to blocked video");

  await page.goto("https://www.youtube.com/watch?v=clean000001");
  await wait();
  check(await page.locator("#mq-page").count(), 0, "clean video opens");

  await page.goto("https://www.youtube.com/shorts/abcdefghijk");
  await wait();
  check(new URL(page.url()).pathname, "/", "Shorts link redirected");

  await set({ keywords: [] });
  await wait();
  check(await shown("#titlehit002"), true, "removing the word restores videos");

  await set({ keywords: ["asmr"], cleanFeedMode: false });
  await page.goto("https://www.facebook.com/");
  await wait();
  check(await shown("#p1"), false, "Facebook post with blocked word hidden");
  check(await shown("#p2"), true, "other Facebook post shown");
  await set({ cleanFeedMode: true });
  await wait();
  check(await shown("#p2"), false, "Clean Feed hides posts");
  check(await shown('[role="button"]'), true, "post box stays");

  await set({ fbDailyLimit: 1, usage: await worker.evaluate(() => {
    const d = new Date();
    return { date: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, facebook: 61 };
  }) });
  await page.reload();
  await wait();
  check(await shown("#mq-limit"), true, "daily limit overlay");

  // Popup
  await set({ keywords: [], fbDailyLimit: 0, cleanFeedMode: false });
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 340, height: 600 });
  await popup.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);
  await popup.locator("#cordGrab").press("Enter");
  await popup.fill("#keywordInput", "ASMR, prank");
  await popup.click("#addKeywordBtn");
  check(await popup.locator(".chip").count(), 2, "popup adds words");
  await popup.click("#startStrictBtn");
  check(await popup.locator('[data-key="ytHideHome"]').isDisabled(), true, "Strict Mode locks toggles");
  check(await popup.locator(".chip button").first().isDisabled(), true, "Strict Mode prevents unblocking");
  await popup.fill("#keywordInput", "gossip");
  await popup.click("#addKeywordBtn");
  check(await popup.locator(".chip").count(), 3, "words can still be added in Strict Mode");

  if (process.env.SCREENSHOT) {
    await set({ focusEndTime: 0, keywords: ["asmr", "prank"], hideStories: true, ytBlockShorts: true });
    const shot = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), "mq-")), {
      channel: "chromium", viewport: { width: 340, height: 600 }, deviceScaleFactor: 2,
      args: [`--disable-extensions-except=${ROOT}`, `--load-extension=${ROOT}`]
    });
    const w = shot.serviceWorkers()[0] || (await shot.waitForEvent("serviceworker"));
    await w.evaluate(() => chrome.storage.local.set({ keywords: ["asmr", "prank"] }));
    const p = await shot.newPage();
    await p.goto(`chrome-extension://${new URL(w.url()).host}/src/popup/popup.html`);
    await p.locator("#cordGrab").press("Enter");
    await p.waitForTimeout(1200);
    await p.locator("body").evaluate(() => document.activeElement.blur());
    await p.screenshot({ path: path.join(ROOT, "docs/images/popup.png") });
    await shot.close();
  }

  assert.deepStrictEqual(errors, [], "no page errors");
  console.log(`${passed} checks passed`);
  await context.close();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
