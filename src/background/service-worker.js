// One-time upgrade from v8 settings.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason !== "update") return;
  chrome.storage.local.get({ blockMessenger: false, messengerBlockEndTime: 0 }, (s) => {
    // v8 also set the permanent switch when a timer started, so the block
    // outlived the timer until the popup was opened. The timer now stands alone.
    if (s.blockMessenger && s.messengerBlockEndTime > 0) {
      chrome.storage.local.set({ blockMessenger: false });
    }
  });
});
