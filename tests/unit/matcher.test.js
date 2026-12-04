const test = require("node:test");
const assert = require("node:assert");
require("../../src/shared/settings.js");
const MQ = require("../../src/shared/matcher.js");

const asmr = MQ.createMatcher(["ASMR"]);

test("matches regardless of case, styling and spacing", () => {
  for (const text of ["asmr sleep", "ASMRtist", "#AsmrSounds", "𝐀𝐒𝐌𝐑 triggers", "A.S.M.R", "a s m r tapping", "AS​MR"]) {
    assert.strictEqual(asmr.find(text), "asmr", text);
  }
});

test("leaves unrelated text alone", () => {
  assert.strictEqual(asmr.find("Linux kernel tutorial", "C programming", ""), null);
});

test("checks every field", () => {
  assert.strictEqual(asmr.find("Rain at night", "Cozy Channel", "relaxing asmr"), "asmr");
});

test("short words must stand alone", () => {
  const ai = MQ.createMatcher(["ai"]);
  assert.strictEqual(ai.find("rain sounds"), null);
  assert.strictEqual(ai.find("what is AI?"), "ai");
});

test("works with Bangla and regex characters", () => {
  assert.strictEqual(MQ.createMatcher(["নাটক"]).find("নতুন বাংলা নাটক ২০২৬"), "নাটক");
  assert.strictEqual(MQ.createMatcher(["c++ (live)"]).find("C++ (LIVE) now"), "c++ (live)");
});

test("empty list blocks nothing", () => {
  assert.strictEqual(MQ.createMatcher([" ", ""]).active, false);
});

test("reads video details from a watch page", () => {
  const details = { videoId: "abcdefghijk", title: 'A "quoted" } title', author: "Chan", shortDescription: "line\nasmr {x}", keywords: ["one"] };
  const info = MQ.parseWatchPage(`<script>var r={"videoDetails":${JSON.stringify(details)},"x":{}};</script>`);
  assert.strictEqual(info.title, details.title);
  assert.strictEqual(info.description, details.shortDescription);
  assert.strictEqual(MQ.parseWatchPage("<html>consent page</html>"), null);
});

test("focus hours, including across midnight", () => {
  const s = { ...MQ.DEFAULTS, scheduleEnabled: true, scheduleStart: "22:00", scheduleEnd: "02:00" };
  assert.ok(MQ.isInSchedule(s, new Date(2026, 0, 1, 23, 0)));
  assert.ok(MQ.isInSchedule(s, new Date(2026, 0, 1, 1, 59)));
  assert.ok(!MQ.isInSchedule(s, new Date(2026, 0, 1, 2, 0)));
  assert.ok(!MQ.isInSchedule({ ...s, scheduleStart: "00:00", scheduleEnd: "23:59" }, new Date(2026, 0, 1, 12, 0)));
});

test("Strict Mode forces features on without changing saved choices", () => {
  const s = { ...MQ.DEFAULTS, focusEndTime: Date.now() + 60000 };
  assert.strictEqual(MQ.effective(s).ytHideHome, true);
  assert.strictEqual(s.ytHideHome, false);
});
