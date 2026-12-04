// Runs on both sites: settings loading, grayscale, time limit, break reminder.
(function () {
  const MQ = globalThis.MQ;
  const SITE = location.hostname.includes("youtube") ? "youtube" : "facebook";
  const LIMIT_KEY = SITE === "youtube" ? "ytDailyLimit" : "fbDailyLimit";

  MQ.settings = { ...MQ.DEFAULTS };
  const listeners = [];
  let usedSeconds = 0;
  let sinceBreak = 0;

  MQ.onChange = (fn) => listeners.push(fn);

  MQ.ready = new Promise((resolve) => {
    chrome.storage.local.get({ ...MQ.DEFAULTS, usage: {} }, ({ usage, ...settings }) => {
      MQ.settings = settings;
      usedSeconds = usage.date === MQ.today() ? usage[SITE] || 0 : 0;
      applyCommon();
      resolve();
    });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    let changed = false;
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (key in MQ.DEFAULTS) {
        MQ.settings[key] = newValue === undefined ? MQ.DEFAULTS[key] : newValue;
        changed = true;
      }
    }
    if (!changed) return;
    applyCommon();
    listeners.forEach((fn) => fn(changes));
  });

  MQ.toggleClass = (name, on) => document.documentElement?.classList.toggle(name, Boolean(on));

  // Full-page or in-player notice. Built with textContent only (no HTML injection).
  MQ.overlay = (id, { title, text, button, onClick, parent } = {}) => {
    let box = document.getElementById(id);
    if (!title) {
      box?.remove();
      return;
    }
    const host = parent || document.documentElement;
    if (!box) {
      box = document.createElement("div");
      box.id = id;
      box.className = "mq-overlay";
      box.append(document.createElement("h2"), document.createElement("p"));
      if (button) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = button;
        b.addEventListener("click", onClick);
        box.append(b);
      }
    }
    box.classList.toggle("mq-in-player", Boolean(parent));
    if (box.parentElement !== host) host.append(box);
    const [h, p] = box.children;
    if (h.textContent !== title) h.textContent = title;
    if (p.textContent !== text) p.textContent = text;
  };

  function applyCommon() {
    MQ.toggleClass("mq-grayscale", MQ.settings.grayscale);
    enforceLimit();
  }

  function pauseMedia() {
    document.querySelectorAll("video, audio").forEach((m) => !m.paused && m.pause());
  }

  function enforceLimit() {
    const limit = MQ.settings[LIMIT_KEY];
    if (limit > 0 && usedSeconds >= limit * 60) {
      pauseMedia();
      MQ.overlay("mq-limit", {
        title: "Today's time is used up",
        text: `You set ${limit} minutes a day for this site. It opens again tomorrow.`
      });
    } else {
      MQ.overlay("mq-limit");
    }
  }

  // Counts a second only for the tab you are using (or one playing a video).
  function tick() {
    if (document.visibilityState !== "visible") return;
    const playing = Array.from(document.querySelectorAll("video")).some((v) => !v.paused && !v.muted);
    if (!document.hasFocus() && !playing) return;

    chrome.storage.local.get({ usage: {} }, ({ usage }) => {
      if (usage.date !== MQ.today()) usage = { date: MQ.today() };
      usage[SITE] = (usage[SITE] || 0) + 1;
      usedSeconds = usage[SITE];
      chrome.storage.local.set({ usage });
      enforceLimit();
    });

    const every = MQ.settings.breakEvery * 60;
    if (every > 0 && ++sinceBreak >= every) {
      sinceBreak = 0;
      pauseMedia();
      MQ.overlay("mq-break", {
        title: "Time for a short break",
        text: "Look away from the screen. Is this still what you came here to do?",
        button: "Continue",
        onClick: () => MQ.overlay("mq-break")
      });
    }
  }

  MQ.ready.then(() => {
    setInterval(tick, 1000);
    // Keep an open overlay's media paused.
    document.addEventListener("play", (e) => {
      if (document.querySelector("#mq-limit, #mq-break")) e.target.pause?.();
    }, true);
  });
})();
