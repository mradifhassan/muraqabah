// Settings shared by the content scripts, popup and service worker.
(function (root) {
  const MQ = (root.MQ = root.MQ || {});

  MQ.DEFAULTS = {
    // Facebook (key names kept from v8 so existing choices survive the update)
    cleanFeedMode: false,
    hideStories: true,
    blockMessenger: false,
    messengerBlockEndTime: 0,
    fbHideSidebars: false,
    fbHideNotifications: false,
    fbHideComments: false,
    fbHideVideoTabs: false,
    // YouTube
    ytHideHome: false,
    ytBlockShorts: true,
    ytHideRelated: false,
    ytHideComments: false,
    ytHideEndScreen: false,
    ytDisableAutoplay: false,
    ytHideNotifications: false,
    ytHideExplore: false,
    // Blocked words
    keywords: [],
    ytDeepCheck: true,
    // Attention
    grayscale: false,
    fbDailyLimit: 0, // minutes, 0 = off
    ytDailyLimit: 0,
    breakEvery: 0, // minutes, 0 = off
    scheduleEnabled: false,
    scheduleStart: "09:00",
    scheduleEnd: "17:00",
    // Strict Mode
    focusEndTime: 0
  };

  // Turned on automatically during Strict Mode and focus hours.
  MQ.STRICT_FORCED = [
    "cleanFeedMode",
    "hideStories",
    "ytHideHome",
    "ytBlockShorts",
    "ytHideRelated",
    "ytDisableAutoplay"
  ];

  MQ.MAX_MESSENGER_MINUTES = 180;
  MQ.MAX_STRICT_MINUTES = 24 * 60;
  MQ.MAX_SCHEDULE_MINUTES = 12 * 60;

  const toMinutes = (hhmm) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };

  // Length of a window in minutes; windows may cross midnight.
  MQ.scheduleLength = (start, end) => {
    const a = toMinutes(start);
    const b = toMinutes(end);
    if (a === null || b === null) return 0;
    return (b - a + 1440) % 1440;
  };

  MQ.isInSchedule = (s, date = new Date()) => {
    if (!s.scheduleEnabled) return false;
    const length = MQ.scheduleLength(s.scheduleStart, s.scheduleEnd);
    if (!length || length > MQ.MAX_SCHEDULE_MINUTES) return false;
    const now = date.getHours() * 60 + date.getMinutes();
    return (now - toMinutes(s.scheduleStart) + 1440) % 1440 < length;
  };

  MQ.isStrict = (s) => s.focusEndTime > Date.now() || MQ.isInSchedule(s);

  MQ.isMessengerBlocked = (s) => Boolean(s.blockMessenger) || s.messengerBlockEndTime > Date.now();

  // The settings as they apply right now. Stored choices are never overwritten.
  MQ.effective = (s) => {
    const e = { ...s };
    if (MQ.isStrict(s)) MQ.STRICT_FORCED.forEach((k) => (e[k] = true));
    return e;
  };

  MQ.today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
