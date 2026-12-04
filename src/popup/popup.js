// Popup: reads settings, draws the controls, saves changes.
const MQ = globalThis.MQ;
const $ = (id) => document.getElementById(id);
const toggles = Array.from(document.querySelectorAll("[data-key]"));
const numbers = Array.from(document.querySelectorAll("[data-number]"));

let state = { ...MQ.DEFAULTS };

function save(patch) {
  Object.assign(state, patch);
  chrome.storage.local.set(patch);
  render();
}

function formatRemaining(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function renderChips(locked) {
  $("keywordChips").replaceChildren(
    ...state.keywords.map((word) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.disabled = locked;
      remove.setAttribute("aria-label", `Unblock ${word}`);
      remove.addEventListener("click", () => {
        if (!MQ.isStrict(state)) save({ keywords: state.keywords.filter((w) => w !== word) });
      });
      chip.append(word, remove);
      return chip;
    })
  );
}

let wasLocked = null;

function render() {
  const locked = MQ.isStrict(state);
  const shown = MQ.effective(state);
  wasLocked = locked;

  toggles.forEach((btn) => {
    const key = btn.dataset.key;
    const on = key === "blockMessenger" ? MQ.isMessengerBlocked(state) : Boolean(shown[key]);
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "ON" : "OFF";
    btn.disabled = locked;
  });

  numbers.forEach((input) => {
    if (document.activeElement !== input) input.value = state[input.dataset.number];
    input.disabled = locked;
  });

  ["scheduleStart", "scheduleEnd"].forEach((id) => {
    if (document.activeElement !== $(id)) $(id).value = state[id];
    $(id).disabled = locked;
  });

  ["messengerDuration", "messengerCustomValue", "messengerCustomUnit", "applyMessengerTimerBtn",
   "focusDuration", "customTimeValue", "customTimeUnit", "startStrictBtn"]
    .forEach((id) => ($(id).disabled = locked));

  $("startStrictBtn").textContent = locked ? "Strict ON" : "Strict Mode";
  $("startStrictBtn").classList.toggle("locked-active", locked);
  renderChips(locked); // adding words stays possible; removing does not
  tick();
}

function tick() {
  if (wasLocked !== MQ.isStrict(state)) return render();

  const strictLeft = state.focusEndTime - Date.now();
  $("timerBanner").style.display = MQ.isStrict(state) ? "block" : "none";
  $("timerBanner").textContent =
    strictLeft > 0 ? `Strict Mode Active • Time Left: ${formatRemaining(strictLeft)}`
                   : `Focus Hours Active • Until ${state.scheduleEnd}`;

  const msgLeft = state.messengerBlockEndTime - Date.now();
  $("messengerTimerBanner").style.display = msgLeft > 0 ? "block" : "none";
  if (msgLeft > 0) $("messengerRemaining").textContent = formatRemaining(msgLeft);
  else if (state.messengerBlockEndTime > 0) save({ messengerBlockEndTime: 0 });
}

function renderUsage() {
  chrome.storage.local.get({ usage: {} }, ({ usage }) => {
    const mins = (site) => (usage.date === MQ.today() ? Math.floor((usage[site] || 0) / 60) : 0);
    $("usageText").textContent = `Used today: YouTube ${mins("youtube")} min, Facebook ${mins("facebook")} min`;
  });
}

// ---------- toggles and numbers ----------
toggles.forEach((btn) =>
  btn.addEventListener("click", () => {
    if (MQ.isStrict(state)) return;
    const key = btn.dataset.key;
    if (key === "blockMessenger") {
      const next = !MQ.isMessengerBlocked(state);
      return save(next ? { blockMessenger: true } : { blockMessenger: false, messengerBlockEndTime: 0 });
    }
    if (key === "scheduleEnabled" && !state.scheduleEnabled) {
      const length = MQ.scheduleLength(state.scheduleStart, state.scheduleEnd);
      const valid = length > 0 && length <= MQ.MAX_SCHEDULE_MINUTES;
      $("scheduleError").style.display = valid ? "none" : "block";
      if (!valid) return;
    }
    save({ [key]: !state[key] });
  })
);

numbers.forEach((input) =>
  input.addEventListener("change", () => {
    if (MQ.isStrict(state)) return;
    const value = Math.min(Number(input.max), Math.max(0, Math.round(Number(input.value) || 0)));
    input.value = value;
    save({ [input.dataset.number]: value });
  })
);

["scheduleStart", "scheduleEnd"].forEach((id) =>
  $(id).addEventListener("change", () => {
    if (MQ.isStrict(state)) return;
    const next = { ...state, [id]: $(id).value };
    const length = MQ.scheduleLength(next.scheduleStart, next.scheduleEnd);
    const valid = length > 0 && length <= MQ.MAX_SCHEDULE_MINUTES;
    $("scheduleError").style.display = valid ? "none" : "block";
    // Changing the times switches Focus Hours off, so you cannot lock yourself in by accident.
    if (valid) save({ [id]: $(id).value, scheduleEnabled: false });
  })
);

// ---------- blocked words ----------
function addKeywords() {
  const words = MQ.cleanKeywords($("keywordInput").value.split(","));
  if (!words.length) return;
  save({ keywords: MQ.cleanKeywords([...state.keywords, ...words]) });
  $("keywordInput").value = "";
}
$("addKeywordBtn").addEventListener("click", addKeywords);
$("keywordInput").addEventListener("keydown", (e) => e.key === "Enter" && addKeywords());

// ---------- timers ----------
function readDuration(selectId, valueId, unitId) {
  if ($(selectId).value !== "custom") return Number($(selectId).value);
  const raw = parseFloat($(valueId).value);
  if (!Number.isFinite(raw) || raw <= 0) return -1;
  return Math.max(1, Math.round($(unitId).value === "hours" ? raw * 60 : raw));
}

$("messengerDuration").addEventListener("change", () => {
  $("messengerCustomRow").style.display = $("messengerDuration").value === "custom" ? "flex" : "none";
  $("messengerLimitMsg").style.display = "none";
});

$("applyMessengerTimerBtn").addEventListener("click", () => {
  if (MQ.isStrict(state)) return;
  const mins = readDuration("messengerDuration", "messengerCustomValue", "messengerCustomUnit");
  $("messengerLimitMsg").style.display = mins > MQ.MAX_MESSENGER_MINUTES ? "block" : "none";
  if (mins < 0 || mins > MQ.MAX_MESSENGER_MINUTES) return $("messengerCustomValue").focus();
  if (mins === 0) return save({ blockMessenger: true, messengerBlockEndTime: 0 });
  save({ blockMessenger: false, messengerBlockEndTime: Date.now() + mins * 60000 });
});

$("focusDuration").addEventListener("change", () => {
  $("customTimeRow").style.display = $("focusDuration").value === "custom" ? "flex" : "none";
});

$("startStrictBtn").addEventListener("click", () => {
  if (MQ.isStrict(state)) return;
  const mins = readDuration("focusDuration", "customTimeValue", "customTimeUnit");
  const valid = mins > 0 && mins <= MQ.MAX_STRICT_MINUTES;
  $("strictError").style.display = valid ? "none" : "block";
  if (!valid) return $("customTimeValue").focus();
  save({ focusEndTime: Date.now() + mins * 60000 });
});

$("messengerCustomValue").addEventListener("keydown", (e) => e.key === "Enter" && $("applyMessengerTimerBtn").click());
$("customTimeValue").addEventListener("keydown", (e) => e.key === "Enter" && $("startStrictBtn").click());

chrome.storage.local.get(MQ.DEFAULTS, (data) => {
  state = data;
  render();
  renderUsage();
  setInterval(() => {
    tick();
    renderUsage();
  }, 1000);
});


// ---------------------------------------------------------------
// Interactive lamp: pull the cord to switch the light on/off.
// Light ON  -> settings panel is revealed.
// Light OFF -> settings panel is hidden again.
// ---------------------------------------------------------------
(function lampInit() {
  const grab = document.getElementById("cordGrab");
  const line = document.getElementById("cordLine");
  const bead = document.getElementById("cordBead");
  const panel = document.getElementById("panel");
  const hint = document.getElementById("lampHint");

  const CORD_END = 96; // resting y of the cord end
  const PULL_TRIGGER = 14; // px you must pull down to toggle
  let on = false;
  let dy = 0;
  let startY = 0;
  let dragging = false;
  let travelled = 0;
  let raf = null;

  function setCord(d) {
    line.setAttribute("y2", String(CORD_END + d));
    bead.setAttribute("cy", String(CORD_END + d + 5));
  }

  function springBack() {
    cancelAnimationFrame(raf);
    let v = 0;
    const step = () => {
      v = (v + -dy * 0.28) * 0.72;
      dy += v;
      setCord(dy);
      if (Math.abs(dy) > 0.25 || Math.abs(v) > 0.25) {
        raf = requestAnimationFrame(step);
      } else {
        dy = 0;
        setCord(0);
      }
    };
    raf = requestAnimationFrame(step);
  }

  function setLamp(next) {
    on = next;
    document.body.classList.toggle("lamp-on", on);
    panel.inert = !on;
    hint.textContent = on
      ? "Pull again to turn off the light"
      : "Pull the cord to turn on the light";
    document.body.classList.remove("flicker");
    void document.body.offsetWidth;
    if (on) document.body.classList.add("flicker");
  }

  grab.addEventListener("pointerdown", (e) => {
    dragging = true;
    travelled = 0;
    startY = e.clientY;
    cancelAnimationFrame(raf);
    grab.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  grab.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const raw = e.clientY - startY;
    travelled = Math.max(travelled, Math.abs(raw));
    dy = Math.max(0, Math.min(34, raw));
    setCord(dy);
  });

  function release() {
    if (!dragging) return;
    dragging = false;
    const pulled = dy >= PULL_TRIGGER || travelled < 4; // pull OR simple tap
    if (pulled) setLamp(!on);
    springBack();
  }
  grab.addEventListener("pointerup", release);
  grab.addEventListener("pointercancel", release);

  grab.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      dy = 22;
      setCord(dy);
      setLamp(!on);
      springBack();
    }
  });
})();


// Tiny floating lights (nur) inside the light beam
(function spawnMotes() {
  const g = document.getElementById("motes");
  if (!g) return;
  const NS = "http://www.w3.org/2000/svg";
  for (let i = 0; i < 24; i++) {
    const y = 52 + Math.random() * 94;
    const left = 18 - ((y - 41) * 53) / 109;
    const right = 72 + ((y - 41) * 53) / 109;
    const x = left + Math.random() * (right - left);
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("class", "mote");
    c.setAttribute("cx", x.toFixed(1));
    c.setAttribute("cy", y.toFixed(1));
    c.setAttribute("r", (0.8 + Math.random() * 1.5).toFixed(2));
    c.style.setProperty("--d", (3 + Math.random() * 3.5).toFixed(1) + "s");
    c.style.setProperty("--delay", (-Math.random() * 5).toFixed(1) + "s");
    c.style.setProperty("--dx", (Math.random() * 10 - 5).toFixed(1) + "px");
    g.appendChild(c);
  }
})();
