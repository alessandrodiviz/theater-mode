/* Theater Mode Universale — service worker
 *
 * Gestisce lo spostamento della scheda in una finestra popup dedicata (e il ritorno
 * nella finestra di origine), il fullscreen della finestra e il pulsante/scorciatoia
 * dell'estensione. Lo stato vive in chrome.storage.session perché il service worker
 * può essere terminato in qualsiasi momento.
 */
'use strict';

const tabKey = (tabId) => `tab:${tabId}`;
const fsKey = (windowId) => `fs:${windowId}`;
const busyTabs = new Set();

async function getState(tabId) {
  const key = tabKey(tabId);
  return (await chrome.storage.session.get(key))[key] || null;
}

const setState = (tabId, state) => chrome.storage.session.set({ [tabKey(tabId)]: state });
const clearState = (tabId) => chrome.storage.session.remove(tabKey(tabId));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Finestra popup
// ---------------------------------------------------------------------------

function computeBounds(scr, aspect, extraW, extraH) {
  const maxW = Math.round(scr.availWidth * 0.85);
  const maxH = Math.round(scr.availHeight * 0.85);
  let vw = maxW - extraW;
  let vh = Math.round(vw / aspect);
  if (vh + extraH > maxH) {
    vh = maxH - extraH;
    vw = Math.round(vh * aspect);
  }
  const width = Math.max(360, vw + extraW);
  const height = Math.max(240, vh + extraH);
  return {
    width,
    height,
    left: Math.round(scr.availLeft + (scr.availWidth - width) / 2),
    top: Math.round(scr.availTop + (scr.availHeight - height) / 2),
  };
}

async function enterPopup(tab, msg) {
  if (busyTabs.has(tab.id)) return { moved: false };
  if (await getState(tab.id)) return { moved: false }; // già nella finestra popup
  const win = await chrome.windows.get(tab.windowId);
  if (win.type !== 'normal') return { moved: false }; // già in una finestra popup/app

  busyTabs.add(tab.id);
  try {
    const aspect = Math.min(4, Math.max(0.3, Number(msg.aspect) || 16 / 9));
    const scr = msg.screen && msg.screen.availWidth > 0
      ? msg.screen
      : { availWidth: win.width, availHeight: win.height, availLeft: win.left, availTop: win.top };

    const state = {
      originWindowId: tab.windowId,
      originIndex: tab.index,
      originWindowState: win.state,
      pinned: tab.pinned,
      groupId: typeof tab.groupId === 'number' ? tab.groupId : -1,
      popupWindowId: null,
    };
    if (tab.pinned) await chrome.tabs.update(tab.id, { pinned: false });

    // Stima iniziale dei bordi della finestra popup, corretta subito dopo la creazione.
    const popup = await chrome.windows.create({
      tabId: tab.id,
      type: 'popup',
      focused: true,
      ...computeBounds(scr, aspect, 16, 40),
    });
    state.popupWindowId = popup.id;
    await setState(tab.id, state);

    // Ridimensiona in modo che l'area della pagina abbia esattamente le proporzioni del video.
    await sleep(150);
    try {
      const [w, t] = await Promise.all([chrome.windows.get(popup.id), chrome.tabs.get(tab.id)]);
      if (t.width && t.height && w.state === 'normal') {
        await chrome.windows.update(popup.id, computeBounds(scr, aspect, w.width - t.width, w.height - t.height));
      }
    } catch (_) { /* finestra chiusa nel frattempo */ }

    return { moved: true };
  } finally {
    busyTabs.delete(tab.id);
  }
}

async function restoreTab(tabId) {
  const state = await getState(tabId);
  if (!state) return;
  await clearState(tabId);

  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch (_) {
    return; // scheda chiusa
  }
  if (tab.windowId !== state.popupWindowId) return; // spostata altrove dall'utente

  let origin = null;
  try {
    const w = await chrome.windows.get(state.originWindowId, { populate: true });
    if (w.type === 'normal') origin = w;
  } catch (_) { /* finestra di origine chiusa */ }

  if (origin) {
    const index = Math.min(state.originIndex, origin.tabs.length);
    await chrome.tabs.move(tabId, { windowId: origin.id, index });
    await chrome.tabs.update(tabId, { active: true, pinned: !!state.pinned });
    if (state.groupId !== -1) {
      try { await chrome.tabs.group({ groupId: state.groupId, tabIds: tabId }); } catch (_) { /* gruppo non più esistente */ }
    }
    await chrome.windows.update(origin.id, { focused: true });
  } else {
    const created = await chrome.windows.create({ tabId, type: 'normal', focused: true });
    if (state.originWindowState === 'maximized') {
      await chrome.windows.update(created.id, { state: 'maximized' });
    }
    if (state.pinned) await chrome.tabs.update(tabId, { pinned: true });
  }
}

// ---------------------------------------------------------------------------
// Fullscreen della finestra (funziona anche per video dentro iframe)
// ---------------------------------------------------------------------------

async function setWindowFullscreen(windowId, wanted) {
  const w = await chrome.windows.get(windowId);
  const isFs = w.state === 'fullscreen';
  if (wanted === isFs) return isFs;
  if (wanted) {
    await chrome.storage.session.set({ [fsKey(windowId)]: w.state });
    await chrome.windows.update(windowId, { state: 'fullscreen' });
  } else {
    const key = fsKey(windowId);
    const prev = (await chrome.storage.session.get(key))[key];
    await chrome.storage.session.remove(key);
    await chrome.windows.update(windowId, { state: prev === 'maximized' ? 'maximized' : 'normal' });
  }
  return wanted;
}

// ---------------------------------------------------------------------------
// Pulsante dell'estensione / scorciatoia: agisce sul video più grande della scheda
// ---------------------------------------------------------------------------

async function toggleInTab(tab) {
  if (!tab || tab.id == null) return;
  let frames = [];
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: () => (window.__theaterModeApi ? window.__theaterModeApi.info() : null),
    });
    frames = results.filter((r) => r && r.result);
  } catch (_) {
    return; // pagina non accessibile (chrome://, Web Store, ...)
  }

  const active = frames.find((r) => r.result.active);
  const best = frames
    .filter((r) => r.result.score > 0)
    .sort((a, b) => b.result.score - a.result.score)[0];
  const target = active || best;
  if (target) {
    chrome.tabs.sendMessage(tab.id, { type: 'tm-toggle' }, { frameId: target.frameId }).catch(() => {});
  } else if (await getState(tab.id)) {
    await restoreTab(tab.id); // nessun video (es. pagina ricaricata): riporta la scheda indietro
  }
}

chrome.action.onClicked.addListener((tab) => toggleInTab(tab));

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'toggle-theater') return;
  if (!tab) [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  toggleInTab(tab);
});

// ---------------------------------------------------------------------------
// Messaggi dal content script
// ---------------------------------------------------------------------------

const HANDLERS = {
  'tm-enter': (msg, sender) => (msg.popup ? enterPopup(sender.tab, msg) : Promise.resolve({ moved: false })),
  'tm-exit': async (msg, sender) => {
    await restoreTab(sender.tab.id);
    return { ok: true };
  },
  'tm-fullscreen': async (msg, sender) => {
    const w = await chrome.windows.get(sender.tab.windowId);
    const wanted = typeof msg.value === 'boolean' ? msg.value : w.state !== 'fullscreen';
    return { fullscreen: await setWindowFullscreen(w.id, wanted) };
  },
  'tm-escape': async (msg, sender) => {
    const w = await chrome.windows.get(sender.tab.windowId);
    if (w.state !== 'fullscreen') return { handled: false };
    await setWindowFullscreen(w.id, false);
    return { handled: true };
  },
  // Il progresso del video va al frame principale, che possiede l'icona della finestra.
  'tm-progress': async (msg, sender) => {
    await chrome.tabs.sendMessage(sender.tab.id, { type: 'tm-progress', value: msg.value }, { frameId: 0 });
    return { ok: true };
  },
  // Icona del sito dalla copia locale di Chrome, senza richieste di rete.
  'tm-favicon': async (msg, sender) => {
    const page = encodeURIComponent(sender.tab.url || sender.url);
    const res = await fetch(chrome.runtime.getURL(`/_favicon/?pageUrl=${page}&size=64`));
    const bytes = new Uint8Array(await res.arrayBuffer());
    return { url: `data:image/png;base64,${btoa(String.fromCharCode(...bytes))}` };
  },
  // Anteprime della barra di avanzamento di YouTube: l'indirizzo è noto solo al player della pagina.
  'tm-storyboard': async (msg, sender) => {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: sender.tab.id, frameIds: [sender.frameId] },
      world: 'MAIN',
      func: () => {
        const player = document.getElementById('movie_player');
        const data = player && player.getPlayerResponse && player.getPlayerResponse();
        const board = data && data.storyboards && data.storyboards.playerStoryboardSpecRenderer;
        return board ? { spec: board.spec, length: Number(data.videoDetails.lengthSeconds) } : null;
      },
    });
    return res && res.result;
  },
  'tm-window-state': async (msg, sender) => {
    const w = await chrome.windows.get(sender.tab.windowId);
    return { fullscreen: w.state === 'fullscreen' };
  },
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handler = msg && HANDLERS[msg.type];
  if (!handler || !sender.tab) return false;
  handler(msg, sender).then(sendResponse, (err) => {
    console.warn('[Theater Mode]', msg.type, err);
    sendResponse(null);
  });
  return true;
});

// ---------------------------------------------------------------------------
// Pulizia e installazione
// ---------------------------------------------------------------------------

chrome.tabs.onRemoved.addListener((tabId) => clearState(tabId));
chrome.windows.onRemoved.addListener((windowId) => chrome.storage.session.remove(fsKey(windowId)));

// Inietta il content script nelle schede già aperte, così non serve ricaricarle.
chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) {
    if (t.id == null || !/^(https?|file):/.test(t.url || '')) continue;
    chrome.scripting
      .executeScript({ target: { tabId: t.id, allFrames: true }, files: ['content.js'] })
      .catch(() => {});
  }
});
