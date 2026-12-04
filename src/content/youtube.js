// YouTube rules: distraction hiding and blocked words.
//
// A video card is invisible until it has passed the word check:
//   1. text on the card (title, channel, description snippet), then
//   2. if "Check descriptions" is on, the video's own page (full title,
//      channel, description and tags). Results are cached per video.
// A video that cannot be checked stays hidden.
(function () {
  const MQ = globalThis.MQ;

  const CARDS = [
    "ytd-rich-item-renderer",
    "ytd-video-renderer",
    "ytd-compact-video-renderer",
    "ytd-grid-video-renderer",
    "ytd-playlist-video-renderer",
    "ytd-playlist-panel-video-renderer",
    "ytd-playlist-renderer",
    "ytd-radio-renderer",
    "ytd-channel-renderer",
    "ytd-reel-item-renderer",
    "ytd-notification-renderer",
    "ytd-universal-watch-card-renderer",
    "ytd-watch-card-compact-video-renderer",
    "ytd-search-refinement-card-renderer",
    "yt-lockup-view-model",
    "ytm-shorts-lockup-view-model",
    "ytm-shorts-lockup-view-model-v2"
  ].join(",");
  // Small text-only items: checked against the words, never hidden while pending.
  const SNIPPETS = [
    "yt-chip-cloud-chip-renderer",
    ".ytSuggestionComponentSuggestion",
    ".sbsb_c",
    'ytd-searchbox [role="option"]',
    "yt-searchbox [role='option']"
  ].join(",");

  const MAX_PARALLEL = 4;
  const MAX_CACHE = 3000;
  const RETRY_AFTER_MS = 30000;

  let matcher = MQ.createMatcher([]);
  let verdicts = new Map(); // videoId -> blocked word, or "" when clean
  let verdictHash = "";
  const failed = new Map(); // videoId -> time of failure
  const queue = [];
  const inFlight = new Set();
  let failuresInRow = 0;
  let frame = 0;
  let saveTimer = null;
  let pausedByGate = false;
  let gateBlocksPlayback = false;

  const now = () => MQ.effective(MQ.settings);

  function videoIdFrom(href) {
    const m = /(?:[?&]v=|\/shorts\/|\/live\/)([\w-]{11})/.exec(href || "");
    return m ? m[1] : null;
  }

  // ---------- verdicts ----------
  function rebuildMatcher() {
    matcher = MQ.createMatcher(MQ.settings.keywords);
    const hash = MQ.hash(matcher.words.join("\n"));
    if (hash !== verdictHash) {
      verdictHash = hash;
      verdicts = new Map();
      failed.clear();
      queue.length = 0;
      document.querySelectorAll("[data-mq], [data-mq-blocked]").forEach((el) => {
        el.removeAttribute("data-mq");
        el.removeAttribute("data-mq-blocked");
      });
    }
  }

  function loadCache() {
    return new Promise((resolve) => {
      chrome.storage.local.get({ verdictCache: null }, ({ verdictCache }) => {
        if (verdictCache && verdictCache.hash === verdictHash) verdicts = new Map(verdictCache.items);
        resolve();
      });
    });
  }

  function saveCache() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      chrome.storage.local.set({
        verdictCache: { hash: verdictHash, items: Array.from(verdicts).slice(-MAX_CACHE) }
      });
    }, 1000);
  }

  function request(id, urgent) {
    if (verdicts.has(id) || inFlight.has(id)) return;
    if (Date.now() - (failed.get(id) || 0) < RETRY_AFTER_MS) return;
    const at = queue.indexOf(id);
    if (at !== -1) {
      if (!urgent) return;
      queue.splice(at, 1);
    }
    urgent ? queue.unshift(id) : queue.push(id);
    pump();
  }

  function pump() {
    while (inFlight.size < MAX_PARALLEL && queue.length) check(queue.shift());
  }

  async function check(id) {
    inFlight.add(id);
    const hash = verdictHash;
    try {
      const res = await fetch(`${location.origin}/watch?v=${id}`, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const info = MQ.parseWatchPage(await res.text());
      if (!info || info.videoId !== id) throw new Error("video details not found");
      if (hash === verdictHash) {
        verdicts.set(id, matcher.find(info.title, info.channel, info.description, info.tags) || "");
        failuresInRow = 0;
        saveCache();
      }
    } catch (e) {
      failed.set(id, Date.now());
      failuresInRow++;
      console.debug("[Muraqabah] could not check", id, e.message);
    } finally {
      inFlight.delete(id);
      pump();
      schedule();
    }
  }

  // ---------- cards ----------
  function cardText(card) {
    const extra = Array.from(card.querySelectorAll("a[title], a[aria-label], #video-title, img[alt]"), (el) =>
      [el.getAttribute("title"), el.getAttribute("aria-label"), el.getAttribute("alt")].join(" ")
    );
    return [card.textContent, ...extra].join("\n");
  }

  function mark(card, state) {
    if (card.getAttribute("data-mq") !== state) card.setAttribute("data-mq", state);
  }

  function judge(card) {
    if (matcher.find(cardText(card))) return "blocked";
    const links = Array.from(card.querySelectorAll("a[href]"), (a) => a.getAttribute("href"));
    if (!links.length) return "pending"; // still loading
    const id = links.map(videoIdFrom).find(Boolean);
    if (!id || !MQ.settings.ytDeepCheck) return "ok";
    if (verdicts.has(id)) return verdicts.get(id) ? "blocked" : "ok";
    request(id);
    return "pending";
  }

  function filterCards() {
    if (!matcher.active) return;
    document.querySelectorAll(CARDS).forEach((card) => {
      if (card.parentElement?.closest(CARDS)) return; // judged with its outer card
      mark(card, judge(card));
    });
    document.querySelectorAll(SNIPPETS).forEach((el) => {
      el.toggleAttribute("data-mq-blocked", Boolean(matcher.find(el.textContent)));
    });
  }

  // ---------- whole pages ----------
  function goHome() {
    location.assign("/");
  }

  function blockPage(title, text) {
    MQ.overlay("mq-page", { title, text, button: "Go to YouTube home", onClick: goHome });
  }

  function pauseVideos() {
    document.querySelectorAll("video").forEach((v) => {
      if (!v.paused) {
        v.pause();
        pausedByGate = true;
      }
    });
  }

  function setGate(state, word) {
    gateBlocksPlayback = state !== "open";
    MQ.toggleClass("mq-yt-gate", gateBlocksPlayback);
    if (state === "blocked") blockPage("Blocked by Muraqabah", `This page matches your blocked word “${word}”.`);
    else if (state === "unverified") blockPage("Could not check this video", "It stays hidden because its description could not be read. Reload to try again.");
    else if (state === "checking") MQ.overlay("mq-page", { title: "Checking this video…", text: "Reading its title, channel and description." });
    else MQ.overlay("mq-page");

    if (gateBlocksPlayback) pauseVideos();
    else if (pausedByGate) {
      pausedByGate = false;
      document.querySelector("video")?.play().catch(() => {});
    }
  }

  function safeDecode(s) {
    try {
      return decodeURIComponent(s);
    } catch (e) {
      return s;
    }
  }

  function gatePage() {
    if (!matcher.active) return setGate("open");
    const path = location.pathname;

    // A search, hashtag or channel address that itself contains a blocked word
    let subject = "";
    if (path === "/results") subject = new URLSearchParams(location.search).get("search_query") || "";
    else if (/^\/(hashtag\/|@|c\/|user\/|channel\/)/.test(path)) {
      const heading = document.querySelector("ytd-browse:not([hidden]) #page-header h1, ytd-browse:not([hidden]) ytd-channel-name");
      subject = `${safeDecode(path)}\n${heading?.textContent || ""}`;
    }
    const word = matcher.find(subject);
    if (word) return setGate("blocked", word);

    const id = videoIdFrom(path + location.search);
    if (!id) return setGate("open");
    if (verdicts.has(id)) return verdicts.get(id) ? setGate("blocked", verdicts.get(id)) : setGate("open");
    if (failed.has(id) && !inFlight.has(id)) {
      // Fail closed only when the user asked for description checking.
      return setGate(MQ.settings.ytDeepCheck ? "unverified" : "open");
    }
    request(id, true);
    setGate("checking");
  }

  // ---------- distractions ----------
  function syncClasses() {
    const s = now();
    MQ.toggleClass("mq-yt-nofilter", !matcher.active);
    MQ.toggleClass("mq-yt-home", s.ytHideHome);
    MQ.toggleClass("mq-yt-shorts", s.ytBlockShorts);
    MQ.toggleClass("mq-yt-related", s.ytHideRelated);
    MQ.toggleClass("mq-yt-comments", s.ytHideComments);
    MQ.toggleClass("mq-yt-endscreen", s.ytHideEndScreen);
    MQ.toggleClass("mq-yt-notifications", s.ytHideNotifications);
    MQ.toggleClass("mq-yt-explore", s.ytHideExplore);
  }

  function redirects() {
    const s = now();
    const path = location.pathname;
    if (s.ytBlockShorts && path.startsWith("/shorts")) location.replace("/");
    if (s.ytHideExplore && /^\/(feed\/(trending|explore)|gaming)(\/|$)/.test(path)) location.replace("/");
  }

  function smallFixes() {
    const s = now();
    if (s.ytDisableAutoplay) {
      document.querySelector('.ytp-autonav-toggle-button[aria-checked="true"]')?.closest("button")?.click();
    }
    if (s.ytHideNotifications && /^\(\d+\+?\)\s*/.test(document.title)) {
      document.title = document.title.replace(/^\(\d+\+?\)\s*/, "");
    }
  }

  function showCheckerWarning() {
    const broken = matcher.active && MQ.settings.ytDeepCheck && failuresInRow >= 5;
    let bar = document.getElementById("mq-warning");
    if (!broken) return bar?.remove();
    if (!bar && document.body) {
      bar = document.createElement("div");
      bar.id = "mq-warning";
      bar.textContent = "Muraqabah cannot read video descriptions, so unchecked videos stay hidden. You can turn off “Check descriptions” in the extension.";
      document.body.append(bar);
    }
  }

  function run() {
    frame = 0;
    syncClasses();
    redirects();
    gatePage();
    filterCards();
    smallFixes();
    showCheckerWarning();
  }

  // Runs before the next paint, so recycled cards do not flash.
  function schedule() {
    if (!frame) frame = requestAnimationFrame(run);
  }

  document.addEventListener("play", (e) => {
    // The address can change before the next run, so check it here too.
    const id = matcher.active && videoIdFrom(location.pathname + location.search);
    if (gateBlocksPlayback || (id && verdicts.get(id) !== "" && MQ.settings.ytDeepCheck)) {
      e.target.pause?.();
      pausedByGate = true;
      schedule();
    }
  }, true);

  MQ.ready.then(async () => {
    rebuildMatcher();
    await loadCache();
    run();
    new MutationObserver(schedule).observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["href", "title", "aria-label"]
    });
    document.addEventListener("yt-navigate-finish", run);
    setInterval(run, 1000);
  });

  MQ.onChange(() => {
    rebuildMatcher();
    run();
  });
})();
