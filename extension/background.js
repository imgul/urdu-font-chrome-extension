'use strict';

function ignoreLastError() {
  // Reading lastError prevents expected errors on Chrome-internal or already-reloaded tabs.
  return chrome.runtime.lastError;
}

chrome.commands.onCommand.addListener((command) => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (chrome.runtime.lastError) return ignoreLastError();
    const tab = tabs && tabs[0];
    if (!tab || typeof tab.id !== 'number') return;
    chrome.tabs.sendMessage(tab.id, { type: 'UF_COMMAND', command }, ignoreLastError);
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'UF_OPEN_OPTIONS') return false;
  chrome.runtime.openOptionsPage();
  sendResponse({ ok: true });
  return false;
});
