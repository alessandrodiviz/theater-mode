'use strict';

const DEFAULTS = { usePopupWindow: true, showButton: true, rememberSpeed: false };
const saved = document.getElementById('saved');
let savedTimer = 0;

chrome.storage.sync.get(DEFAULTS, (values) => {
  for (const [key, value] of Object.entries(values)) {
    const input = document.getElementById(key);
    if (!input) continue;
    input.checked = !!value;
    input.addEventListener('change', () => {
      chrome.storage.sync.set({ [key]: input.checked }, () => {
        saved.classList.add('show');
        clearTimeout(savedTimer);
        savedTimer = setTimeout(() => saved.classList.remove('show'), 1200);
      });
    });
  }
});

document.getElementById('shortcuts').addEventListener('click', () => {
  chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
});
