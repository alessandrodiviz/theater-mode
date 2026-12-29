/* Theater Mode Universale — content script (eseguito in ogni frame della pagina)
 *
 * - Rileva i video e mostra un pulsante "Theater" quando il mouse è sopra di essi.
 * - In modalità teatro il video viene portato nel "top layer" (popover API), così
 *   riempie l'intera area della finestra a prescindere da z-index, overflow e
 *   transform della pagina, e si adatta da solo quando la finestra viene ridimensionata.
 * - Sopra il video viene disegnata una barra di controlli propria (play, seek, volume,
 *   velocità, PiP, fullscreen, uscita) dentro uno shadow DOM chiuso.
 * - Se il video è dentro un iframe, i frame genitori espandono a loro volta l'iframe.
 * - Lo spostamento della scheda in una finestra popup è gestito da background.js.
 */
(() => {
  'use strict';

  // Se lo script viene iniettato di nuovo (aggiornamento dell'estensione), smonta l'istanza precedente.
  // L'evento DOM raggiunge anche un'istanza orfana che non condivide più questo `window`.
  const DESTROY_EVENT = '__theaterModeDestroy__';
  try { window.__theaterModeApi && window.__theaterModeApi.destroy(); } catch (_) {}
  document.dispatchEvent(new CustomEvent(DESTROY_EVENT));

  const IS_TOP = window === window.top;
  const IS_YOUTUBE = /(^|\.)youtube(-nocookie)?\.com$/.test(location.hostname);
  const MSG = '__theaterMode__';
  const Z_TOP = '2147483647';
  const Z_FILL = '2147483646';
  const MIN_W = 200;
  const MIN_H = 110;
  const HIDE_DELAY = 2500;
  const SEEK_STEP = 10;
  const SEEK_MAX = 100000; // passi della barra di avanzamento
  const THUMB_W = 192; // dimensioni massime della miniatura
  const THUMB_H = 120;
  const SPEED_STEP = 0.25;
  const SPEED_MIN = 0.1;
  const SPEED_MAX = 16;
  const SPEED_PRESETS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4];
  // Colore dei controlli in base al video sottostante (valori 0-255 di luminosità).
  const TONE_INTERVAL = 200;
  const TONE_TO_LIGHT = 150; // controlli scuri solo se anche i punti più scuri superano questo valore...
  const TONE_TO_DARK = 125; // ...e di nuovo bianchi sotto questo (la distanza evita lampeggi)
  const TONE_DARK_MAX = 90; // sfondo più chiaro ammesso dietro ai controlli bianchi
  const SCRIM_MIN = 0.35;
  const HAS_POPOVER = typeof HTMLElement.prototype.showPopover === 'function';

  // Material Symbols Rounded (Material Design 3) di Google, licenza Apache 2.0:
  // https://github.com/google/material-design-icons
  const ICON = {
    theater: 'M240-200v40q0 17-11.5 28.5T200-120q-17 0-28.5-11.5T160-160v-640q0-17 11.5-28.5T200-840q17 0 28.5 11.5T240-800v40h80v-40q0-17 11.5-28.5T360-840h240q17 0 28.5 11.5T640-800v40h80v-40q0-17 11.5-28.5T760-840q17 0 28.5 11.5T800-800v640q0 17-11.5 28.5T760-120q-17 0-28.5-11.5T720-160v-40h-80v40q0 17-11.5 28.5T600-120H360q-17 0-28.5-11.5T320-160v-40h-80Zm0-80h80v-80h-80v80Zm0-160h80v-80h-80v80Zm0-160h80v-80h-80v80Zm400 320h80v-80h-80v80Zm0-160h80v-80h-80v80Zm0-160h80v-80h-80v80ZM400-200h160v-560H400v560Zm0-560h160-160Z',
    play: 'M320-273v-414q0-17 12-28.5t28-11.5q5 0 10.5 1.5T381-721l326 207q9 6 13.5 15t4.5 19q0 10-4.5 19T707-446L381-239q-5 3-10.5 4.5T360-233q-16 0-28-11.5T320-273Z',
    pause: 'M640-200q-33 0-56.5-23.5T560-280v-400q0-33 23.5-56.5T640-760q33 0 56.5 23.5T720-680v400q0 33-23.5 56.5T640-200Zm-320 0q-33 0-56.5-23.5T240-280v-400q0-33 23.5-56.5T320-760q33 0 56.5 23.5T400-680v400q0 33-23.5 56.5T320-200Z',
    replay: 'M360-500h-30q-13 0-21.5-8.5T300-530q0-13 8.5-21.5T330-560h60q13 0 21.5 8.5T420-530v180q0 13-8.5 21.5T390-320q-13 0-21.5-8.5T360-350v-150Zm140 180q-17 0-28.5-11.5T460-360v-160q0-17 11.5-28.5T500-560h80q17 0 28.5 11.5T620-520v160q0 17-11.5 28.5T580-320h-80Zm20-60h40v-120h-40v120ZM480-80q-75 0-140.5-28.5t-114-77q-48.5-48.5-77-114T120-440q0-17 11.5-28.5T160-480q17 0 28.5 11.5T200-440q0 117 81.5 198.5T480-160q117 0 198.5-81.5T760-440q0-117-81.5-198.5T480-720h-6l34 34q12 12 11.5 28T508-630q-12 12-28.5 12.5T451-629L348-732q-12-12-12-28t12-28l103-103q12-12 28.5-11.5T508-890q11 12 11.5 28T508-834l-34 34h6q75 0 140.5 28.5t114 77q48.5 48.5 77 114T840-440q0 75-28.5 140.5t-77 114q-48.5 48.5-114 77T480-80Z',
    forward: 'M480-80q-75 0-140.5-28.5t-114-77q-48.5-48.5-77-114T120-440q0-75 28.5-140.5t77-114q48.5-48.5 114-77T480-800h6l-34-34q-12-12-11.5-28t11.5-28q12-12 28.5-12.5T509-891l103 103q12 12 12 28t-12 28L509-629q-12 12-28.5 11.5T452-630q-11-12-11.5-28t11.5-28l34-34h-6q-117 0-198.5 81.5T200-440q0 117 81.5 198.5T480-160q117 0 198.5-81.5T760-440q0-17 11.5-28.5T800-480q17 0 28.5 11.5T840-440q0 75-28.5 140.5t-77 114q-48.5 48.5-114 77T480-80ZM360-500h-30q-13 0-21.5-8.5T300-530q0-13 8.5-21.5T330-560h60q13 0 21.5 8.5T420-530v180q0 13-8.5 21.5T390-320q-13 0-21.5-8.5T360-350v-150Zm140 180q-17 0-28.5-11.5T460-360v-160q0-17 11.5-28.5T500-560h80q17 0 28.5 11.5T620-520v160q0 17-11.5 28.5T580-320h-80Zm20-60h40v-120h-40v120Z',
    volume: 'M760-481q0-83-44-151.5T598-735q-15-7-22-21.5t-2-29.5q6-16 21.5-23t31.5 0q97 43 155 131.5T840-481q0 108-58 196.5T627-153q-16 7-31.5 0T574-176q-5-15 2-29.5t22-21.5q74-34 118-102.5T760-481ZM280-360H160q-17 0-28.5-11.5T120-400v-160q0-17 11.5-28.5T160-600h120l132-132q19-19 43.5-8.5T480-703v446q0 27-24.5 37.5T412-228L280-360Zm380-120q0 42-19 79.5T591-339q-10 6-20.5.5T560-356v-250q0-12 10.5-17.5t20.5.5q31 25 50 63t19 80Z',
    volumeLow: 'M360-360H240q-17 0-28.5-11.5T200-400v-160q0-17 11.5-28.5T240-600h120l132-132q19-19 43.5-8.5T560-703v446q0 27-24.5 37.5T492-228L360-360Zm380-120q0 42-19 79.5T671-339q-10 6-20.5.5T640-356v-250q0-12 10.5-17.5t20.5.5q31 25 50 63t19 80Z',
    mute: 'M671-177q-11 7-22 13t-23 11q-15 7-30.5 0T574-176q-6-15 1.5-29.5T598-227q7-3 13-6.5t12-7.5L480-368v111q0 27-24.5 37.5T412-228L280-360H160q-17 0-28.5-11.5T120-400v-160q0-17 11.5-28.5T160-600h88L84-764q-11-11-11-28t11-28q11-11 28-11t28 11l680 680q11 11 11 28t-11 28q-11 11-28 11t-28-11l-93-93Zm89-304q0-83-44-151.5T598-735q-15-7-22-21.5t-2-29.5q6-16 21.5-23t31.5 0q97 43 155 131t58 197q0 33-6 65.5T817-353q-8 22-24.5 27.5t-30.5.5q-14-5-22.5-18t-.5-30q11-26 16-52.5t5-55.5ZM591-623q33 21 51 63t18 80v10q0 5-1 10-2 13-14 17t-22-6l-51-51q-6-6-9-13.5t-3-15.5v-77q0-12 10.5-17.5t20.5.5Zm-201-59q-6-6-6-14t6-14l22-22q19-19 43.5-8.5T480-703v63q0 14-12 19t-22-5l-56-56Z',
    minus: 'M240-440q-17 0-28.5-11.5T200-480q0-17 11.5-28.5T240-520h480q17 0 28.5 11.5T760-480q0 17-11.5 28.5T720-440H240Z',
    plus: 'M440-440H240q-17 0-28.5-11.5T200-480q0-17 11.5-28.5T240-520h200v-200q0-17 11.5-28.5T480-760q17 0 28.5 11.5T520-720v200h200q17 0 28.5 11.5T760-480q0 17-11.5 28.5T720-440H520v200q0 17-11.5 28.5T480-200q-17 0-28.5-11.5T440-240v-200Z',
    speed: 'M418-340q24 24 62 23.5t56-27.5l169-253q9-14-2.5-25.5T677-625L424-456q-27 18-28.5 55t22.5 61Zm62-460q36 0 71 6t68 19q16 6 34 22.5t10 31.5q-8 15-36 20t-45-1q-25-9-50.5-13.5T480-720q-133 0-226.5 93.5T160-400q0 42 11.5 83t32.5 77h552q23-38 33.5-79t10.5-85q0-26-4.5-51T782-504q-6-17-2-33t18-27q13-10 28.5-6t21.5 18q15 35 23 71.5t9 74.5q1 57-13 109t-41 99q-11 18-30 28t-40 10H204q-21 0-40-10t-30-28q-26-45-40-95.5T80-400q0-83 31.5-155.5t86-127Q252-737 325-768.5T480-800Zm7 313Z',
    pip: 'M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-480H160v480Zm0 0v-480 480Zm320-40h240q17 0 28.5-11.5T760-320v-160q0-17-11.5-28.5T720-520H480q-17 0-28.5 11.5T440-480v160q0 17 11.5 28.5T480-280Zm40-80v-80h160v80H520Z',
    fullscreen: 'M200-200h80q17 0 28.5 11.5T320-160q0 17-11.5 28.5T280-120H160q-17 0-28.5-11.5T120-160v-120q0-17 11.5-28.5T160-320q17 0 28.5 11.5T200-280v80Zm560 0v-80q0-17 11.5-28.5T800-320q17 0 28.5 11.5T840-280v120q0 17-11.5 28.5T800-120H680q-17 0-28.5-11.5T640-160q0-17 11.5-28.5T680-200h80ZM200-760v80q0 17-11.5 28.5T160-640q-17 0-28.5-11.5T120-680v-120q0-17 11.5-28.5T160-840h120q17 0 28.5 11.5T320-800q0 17-11.5 28.5T280-760h-80Zm560 0h-80q-17 0-28.5-11.5T640-800q0-17 11.5-28.5T680-840h120q17 0 28.5 11.5T840-800v120q0 17-11.5 28.5T800-640q-17 0-28.5-11.5T760-680v-80Z',
    fullscreenExit: 'M240-240h-80q-17 0-28.5-11.5T120-280q0-17 11.5-28.5T160-320h120q17 0 28.5 11.5T320-280v120q0 17-11.5 28.5T280-120q-17 0-28.5-11.5T240-160v-80Zm480 0v80q0 17-11.5 28.5T680-120q-17 0-28.5-11.5T640-160v-120q0-17 11.5-28.5T680-320h120q17 0 28.5 11.5T840-280q0 17-11.5 28.5T800-240h-80ZM240-720v-80q0-17 11.5-28.5T280-840q17 0 28.5 11.5T320-800v120q0 17-11.5 28.5T280-640H160q-17 0-28.5-11.5T120-680q0-17 11.5-28.5T160-720h80Zm480 0h80q17 0 28.5 11.5T840-680q0 17-11.5 28.5T800-640H680q-17 0-28.5-11.5T640-680v-120q0-17 11.5-28.5T680-840q17 0 28.5 11.5T720-800v80Z',
    close: 'M480-424 284-228q-11 11-28 11t-28-11q-11-11-11-28t11-28l196-196-196-196q-11-11-11-28t11-28q11-11 28-11t28 11l196 196 196-196q11-11 28-11t28 11q11 11 11 28t-11 28L536-480l196 196q11 11 11 28t-11 28q-11 11-28 11t-28-11L480-424Z',
  };

  // Stili per l'elemento (video o iframe) che deve riempire tutta la finestra.
  const FILL_STYLE = {
    position: 'fixed', top: '0', left: '0', right: 'auto', bottom: 'auto',
    width: '100vw', height: '100vh', 'min-width': '0', 'min-height': '0', 'max-width': 'none', 'max-height': 'none',
    margin: '0', padding: '0', border: '0', 'border-radius': '0', 'box-sizing': 'border-box', 'box-shadow': 'none', outline: 'none',
    transform: 'none', translate: 'none', scale: 'none', rotate: 'none', filter: 'none', 'clip-path': 'none', mask: 'none',
    opacity: '1', visibility: 'visible', display: 'block', overflow: 'hidden', 'pointer-events': 'auto',
    transition: 'none', animation: 'none', 'z-index': Z_FILL, background: '#000',
  };
  const VIDEO_STYLE = { ...FILL_STYLE, 'object-fit': 'contain', 'object-position': 'center' };

  // Fallback senza popover: neutralizza gli antenati che creerebbero un containing block / stacking context.
  const ANCESTOR_STYLE = {
    transform: 'none', translate: 'none', scale: 'none', rotate: 'none', filter: 'none', 'backdrop-filter': 'none',
    perspective: 'none', contain: 'none', 'will-change': 'auto', 'clip-path': 'none', mask: 'none',
    'content-visibility': 'visible', isolation: 'auto', opacity: '1', visibility: 'visible', 'z-index': Z_FILL,
  };

  const UI_HOST_STYLE = {
    position: 'fixed', top: '0', left: '0', right: 'auto', bottom: 'auto', width: '100vw', height: '100vh',
    'min-width': '0', 'min-height': '0', 'max-width': 'none', 'max-height': 'none', margin: '0', padding: '0', border: '0',
    background: 'transparent', overflow: 'visible', transform: 'none', 'pointer-events': 'auto', 'z-index': Z_TOP,
    color: '#fff', 'box-sizing': 'border-box',
  };

  const BUTTON_HOST_STYLE = {
    position: 'fixed', top: '0', left: '0', right: 'auto', bottom: 'auto', width: 'auto', height: 'auto',
    margin: '0', padding: '0', border: '0', background: 'transparent', overflow: 'visible', transform: 'none',
    'pointer-events': 'auto', 'z-index': Z_TOP,
  };

  const BUTTON_CSS = `
    .tm-btn {
      all: initial; box-sizing: border-box; display: inline-flex; align-items: center; gap: 6px;
      height: 32px; padding: 0 13px 0 10px; border-radius: 16px; cursor: pointer;
      background: rgba(15,15,15,.8); color: #fff; border: 1px solid rgba(255,255,255,.22);
      font: 600 13px/1 system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      box-shadow: 0 2px 12px rgba(0,0,0,.4); backdrop-filter: blur(6px);
      opacity: 0; transform: translateY(-4px); transition: opacity .15s ease, transform .15s ease, background .15s, color .15s;
    }
    .tm-btn.show { opacity: 1; transform: none; }
    .tm-btn:hover { background: #3ea6ff; color: #06121c; border-color: #3ea6ff; }
    .tm-btn svg { width: 18px; height: 18px; fill: currentColor; }
  `;

  const UI_CSS = `
    * { box-sizing: border-box; }
    .wrap {
      --accent: #3ea6ff;
      position: absolute; inset: 0; overflow: hidden; outline: none; color: #fff;
      font: 13px/1.3 system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      letter-spacing: normal; text-transform: none; text-align: left; direction: ltr;
      user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent;
    }
    button { font-family: inherit; color: inherit; }
    .catcher { position: absolute; inset: 0; cursor: default; }
    .wrap.idle, .wrap.idle .catcher { cursor: none; }
    .top, .bottom { --tone: .25s ease-in-out; --pill: rgba(0,0,0,.45); position: absolute; left: 0; right: 0; isolation: isolate; color: #fff; transition: opacity .25s ease, color var(--tone); }
    .top.light, .bottom.light { --pill: rgba(0,0,0,.08); color: #111; }
    .top { top: 0; display: flex; align-items: center; gap: 12px; padding: 12px 14px 36px; --fade: linear-gradient(to top, transparent, #000 36px); }
    .bottom { bottom: 0; padding: 40px 14px 8px; --fade: linear-gradient(to bottom, transparent, #000 40px); }
    .top::before, .bottom::before {
      content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none; opacity: var(--scrim, .65); transition: opacity var(--tone);
      background: #000; -webkit-mask-image: var(--fade); mask-image: var(--fade);
    }
    .top.light::before, .bottom.light::before { opacity: 0; }
    .snap { --tone: 0s; }
    @media (prefers-reduced-motion: reduce) { .top, .bottom { --tone: 0s; } }
    .wrap.idle .top, .wrap.idle .bottom { opacity: 0; pointer-events: none; }
    .title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; font-weight: 500; text-shadow: 0 1px 2px rgba(0,0,0,.6); transition: text-shadow var(--tone); }
    .light .title { text-shadow: 0 1px 2px rgba(0,0,0,0); }
    .exit-text {
      display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 13px 0 9px; flex: none;
      border: 1px solid color-mix(in srgb, currentColor 25%, transparent); border-radius: 16px; background: var(--pill); transition: background-color var(--tone); cursor: pointer;
      font-size: 13px; font-weight: 600;
    }
    .exit-text:hover { background: color-mix(in srgb, currentColor 20%, transparent); }
    .exit-text svg { width: 18px; height: 18px; fill: currentColor; }
    .preview {
      position: absolute; bottom: calc(100% + 6px); left: 0; padding: 4px; border-radius: 10px; background: rgba(24,24,24,.96); color: #fff;
      box-shadow: 0 4px 16px rgba(0,0,0,.4); pointer-events: none; opacity: 0; transition: opacity .12s ease;
    }
    .preview.show { opacity: 1; }
    .thumb { position: relative; overflow: hidden; border-radius: 7px; background: #000 no-repeat; }
    .thumb > * { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
    .preview-time { padding: 2px 6px 1px; text-align: center; font-weight: 600; font-variant-numeric: tabular-nums; }
    .seekrow { position: relative; display: flex; align-items: center; height: 18px; }
    input[type=range] { -webkit-appearance: none; appearance: none; margin: 0; padding: 0; height: 18px; background: transparent; color: inherit; cursor: pointer; outline: none; --p: 0%; --b: 0%; }
    input[type=range]::-webkit-slider-runnable-track {
      height: 4px; border-radius: 2px;
      background: linear-gradient(to right, var(--accent) 0 var(--p), color-mix(in srgb, currentColor 50%, transparent) var(--p) var(--b), color-mix(in srgb, currentColor 22%, transparent) var(--b) 100%);
    }
    input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 13px; height: 13px; margin-top: -4.5px; border: 0; border-radius: 50%; background: var(--accent); transition: transform .1s; }
    input[type=range]:hover::-webkit-slider-thumb, input[type=range]:focus-visible::-webkit-slider-thumb { transform: scale(1.3); }
    input[type=range]::-moz-range-track { height: 4px; border-radius: 2px; background: color-mix(in srgb, currentColor 22%, transparent); }
    input[type=range]::-moz-range-progress { height: 4px; border-radius: 2px; background: var(--accent); }
    input[type=range]::-moz-range-thumb { width: 13px; height: 13px; border: 0; border-radius: 50%; background: var(--accent); }
    input[type=range]:disabled { cursor: default; opacity: .35; }
    .seek { flex: 1; }
    .row { display: flex; align-items: center; gap: 2px; margin-top: 4px; min-height: 40px; }
    .ib { width: 38px; height: 38px; flex: none; display: grid; place-items: center; padding: 0; border: 0; border-radius: 8px; background: transparent; cursor: pointer; }
    .ib:hover, .ib:focus-visible { background: color-mix(in srgb, currentColor 16%, transparent); outline: none; }
    .ib svg { width: 24px; height: 24px; fill: currentColor; pointer-events: none; }
    .vol { width: 84px; margin: 0 6px 0 2px; }
    .time { margin: 0 4px; padding: 6px; border: 0; border-radius: 8px; background: transparent; font-size: 13px; cursor: pointer; white-space: nowrap; font-variant-numeric: tabular-nums; opacity: .92; }
    .time:hover, .time:focus-visible { background: color-mix(in srgb, currentColor 16%, transparent); outline: none; }
    .time.live { background: transparent; cursor: default; }
    .time.live::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-right: 6px; border-radius: 50%; background: #ff4e45; vertical-align: 1px; }
    .spacer { flex: 1; }
    .speed { position: relative; display: flex; align-items: center; margin: 0 6px; padding: 0 2px; border-radius: 10px; background: color-mix(in srgb, currentColor 10%, transparent); }
    .speed .ib { width: 30px; height: 32px; }
    .speed .ib svg { width: 18px; height: 18px; }
    .rate {
      display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 70px; height: 32px; padding: 0 8px;
      border: 0; border-radius: 8px; background: transparent; cursor: pointer;
      font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums;
    }
    .rate svg { width: 16px; height: 16px; fill: currentColor; opacity: .85; }
    .rate:hover, .rate.open { background: color-mix(in srgb, currentColor 16%, transparent); }
    .menu { color: #fff; position: absolute; right: 0; bottom: calc(100% + 10px); width: 276px; padding: 12px; border-radius: 12px; background: rgba(24,24,24,.96); box-shadow: 0 8px 30px rgba(0,0,0,.5); display: none; }
    .menu.open { display: block; }
    .menu-title { margin-bottom: 8px; font-size: 11px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; opacity: .65; }
    .presets { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .preset { height: 30px; border: 0; border-radius: 7px; background: rgba(255,255,255,.08); cursor: pointer; font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .preset:hover { background: rgba(255,255,255,.18); }
    .preset.sel { background: var(--accent); color: #06121c; }
    .fine-row { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
    .fine { flex: 1; }
    .fine-label { min-width: 50px; text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
    .osd {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); padding: 14px 22px; border-radius: 14px;
      background: rgba(0,0,0,.62); font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap;
      opacity: 0; transition: opacity .35s ease; pointer-events: none;
    }
    .osd.show { opacity: 1; transition: none; }
    .hidden { display: none !important; }
    @media (max-width: 600px) { .opt { display: none !important; } .time { margin: 0; } }
  `;

  // -------------------------------------------------------------------------
  // Utilità
  // -------------------------------------------------------------------------

  const lifetime = new AbortController();
  const listen = (target, type, fn, opts) => target.addEventListener(type, fn, { ...opts, signal: lifetime.signal });

  const settings = { usePopupWindow: true, showButton: true, rememberSpeed: false };
  let savedSpeed = 1;
  let showRemaining = false; // tempo rimanente al posto della durata totale

  function onStorageChanged(changes, area) {
    if (area === 'sync') {
      for (const k of Object.keys(changes)) if (k in settings) settings[k] = changes[k].newValue;
      if (!settings.showButton) hideButton();
    } else if (area === 'local') {
      if (changes.lastSpeed) savedSpeed = changes.lastSpeed.newValue || 1;
      if (changes.showRemaining) showRemaining = !!changes.showRemaining.newValue;
    }
  }

  try {
    chrome.storage.sync.get({ ...settings }, (s) => Object.assign(settings, s));
    chrome.storage.local.get({ lastSpeed: 1, showRemaining: false }, (s) => {
      savedSpeed = s.lastSpeed || 1;
      showRemaining = !!s.showRemaining;
    });
    chrome.storage.onChanged.addListener(onStorageChanged);
  } catch (_) { /* contesto dell'estensione non disponibile */ }

  // Testi localizzati (_locales/<lingua>/messages.json). Se il contesto dell'estensione
  // non è più valido (estensione aggiornata), getMessage lancia: ripiega sul nome della chiave.
  function t(key, ...subs) {
    try {
      return chrome.i18n.getMessage(key, subs.map(String)) || key;
    } catch (_) {
      return key;
    }
  }

  function send(msg) {
    try {
      return chrome.runtime.sendMessage(msg).catch(() => null);
    } catch (_) {
      return Promise.resolve(null);
    }
  }

  function el(tag, props, ...children) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else e.setAttribute(k, v);
    }
    for (const c of children) if (c) e.append(c);
    return e;
  }

  function icon(d) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 -960 960 960');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.append(path);
    return svg;
  }

  const setIcon = (btn, d) => btn.querySelector('path').setAttribute('d', d);

  function addStyles(root, css) {
    // Fogli di stile costruiti: non soggetti alla CSP della pagina.
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      root.adoptedStyleSheets = [sheet];
    } catch (_) {
      root.append(el('style', { text: css }));
    }
  }

  function setStyles(elem, styles) {
    for (const [p, v] of Object.entries(styles)) elem.style.setProperty(p, v, 'important');
  }

  // Stili inline !important sugli elementi della pagina, con salvataggio dell'attributo originale.
  const savedStyle = new Map();
  function forceStyles(elem, styles) {
    if (!savedStyle.has(elem)) savedStyle.set(elem, elem.getAttribute('style'));
    setStyles(elem, styles);
  }
  function restoreStyles(elem) {
    if (!savedStyle.has(elem)) return;
    const orig = savedStyle.get(elem);
    savedStyle.delete(elem);
    if (orig == null) elem.removeAttribute('style');
    else elem.setAttribute('style', orig);
  }
  const fillIntact = (elem) =>
    elem.style.getPropertyValue('position') === 'fixed' &&
    elem.style.getPropertyPriority('width') === 'important' &&
    elem.style.getPropertyValue('z-index') === Z_FILL;

  // Top layer tramite popover API: l'elemento esce da qualsiasi stacking context della pagina.
  const ownPopover = new WeakSet();
  function raise(elem) {
    if (!HAS_POPOVER) return false;
    if (elem.hasAttribute('popover') && !ownPopover.has(elem)) return false; // popover della pagina: non toccarlo
    try {
      if (!ownPopover.has(elem)) {
        elem.setAttribute('popover', 'manual');
        ownPopover.add(elem);
      }
      if (elem.matches(':popover-open')) elem.hidePopover();
      elem.showPopover();
      return true;
    } catch (_) {
      lower(elem);
      return false;
    }
  }
  function lower(elem) {
    if (!ownPopover.has(elem)) return;
    try { if (elem.matches(':popover-open')) elem.hidePopover(); } catch (_) {}
    elem.removeAttribute('popover');
    ownPopover.delete(elem);
  }
  function isRaised(elem) {
    try { return elem.matches(':popover-open'); } catch (_) { return false; }
  }

  // Mostra/nasconde un nostro host (pulsante o controlli) nel top layer, con fallback z-index.
  function showLayer(host) {
    if (!host.isConnected) document.documentElement.append(host);
    host.style.removeProperty('display');
    if (!raise(host)) host.style.setProperty('display', 'block', 'important');
  }
  function hideLayer(host) {
    lower(host);
    host.style.setProperty('display', 'none', 'important');
  }

  const parentOf = (n) => n.parentElement || (n.parentNode instanceof ShadowRoot ? n.parentNode.host : null);

  function neutralizeAncestors(elem) {
    const list = [];
    for (let n = parentOf(elem); n && n !== document.documentElement; n = parentOf(n)) {
      forceStyles(n, ANCESTOR_STYLE);
      list.push(n);
    }
    return list;
  }

  // Porta un elemento della pagina a riempire la finestra; restituisce la funzione di ripristino.
  function fillWindow(elem, styles) {
    forceStyles(elem, styles);
    const raised = raise(elem);
    const ancestors = raised ? [] : neutralizeAncestors(elem);
    return {
      raised,
      restore() {
        lower(elem);
        ancestors.forEach(restoreStyles);
        restoreStyles(elem);
      },
    };
  }

  let scrollLocks = 0;
  function lockScroll() {
    if (scrollLocks++ > 0) return;
    forceStyles(document.documentElement, { overflow: 'hidden' });
    if (document.body) forceStyles(document.body, { overflow: 'hidden' });
  }
  function unlockScroll() {
    if (scrollLocks === 0 || --scrollLocks > 0) return;
    restoreStyles(document.documentElement);
    if (document.body) restoreStyles(document.body);
  }

  function shadowOf(n) {
    if (n.shadowRoot) return n.shadowRoot;
    if (!n.localName.includes('-')) return null;
    try { return (chrome.dom && chrome.dom.openOrClosedShadowRoot(n)) || null; } catch (_) { return null; }
  }

  // querySelectorAll che attraversa anche gli shadow root (aperti e chiusi).
  function deepQueryAll(selector) {
    const out = new Set();
    const visit = (root) => {
      for (const n of root.querySelectorAll(selector)) out.add(n);
      for (const n of root.querySelectorAll('*')) {
        const sr = shadowOf(n);
        if (sr) visit(sr);
      }
    };
    visit(document);
    return [...out];
  }

  let shadowVideos = [];
  let lastDeepScan = -Infinity;
  function collectVideos() {
    const now = performance.now();
    if (now - lastDeepScan > 3000) {
      lastDeepScan = now;
      shadowVideos = deepQueryAll('video');
    }
    const set = new Set(document.getElementsByTagName('video'));
    for (const v of shadowVideos) if (v.isConnected) set.add(v);
    return [...set];
  }

  function visibleArea(r) {
    const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return w > 0 && h > 0 ? w * h : 0;
  }

  const isEligible = (r) => r.width >= MIN_W && r.height >= MIN_H && visibleArea(r) > 0;

  function videoScore(v) {
    const r = v.getBoundingClientRect();
    if (!isEligible(r)) return 0;
    let score = visibleArea(r);
    if (!v.paused && !v.ended) score *= 2;
    if (v.readyState === 0) score *= 0.5;
    return score;
  }

  function pickBestVideo(exclude) {
    let best = null;
    let bestScore = 0;
    for (const v of collectVideos()) {
      if (v === exclude) continue;
      const s = videoScore(v);
      if (s > bestScore) { best = v; bestScore = s; }
    }
    return best ? { video: best, score: bestScore } : null;
  }

  function aspectOf(v) {
    if (v.videoWidth > 0 && v.videoHeight > 0) return v.videoWidth / v.videoHeight;
    const r = v.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r.width / r.height : 16 / 9;
  }

  function fmtTime(t) {
    if (!Number.isFinite(t) || t < 0) t = 0;
    t = Math.floor(t);
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = String(t % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
  }

  const fmtRate = (r) => `${Math.round(r * 100) / 100}×`;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function postToParent(type) {
    try { window.parent.postMessage({ [MSG]: type }, '*'); } catch (_) {}
  }

  // -------------------------------------------------------------------------
  // Pulsante "Theater" sopra i video
  // -------------------------------------------------------------------------

  const btn = { host: null, button: null, video: null, visible: false, timer: 0, x: -1, y: -1, raf: 0 };

  function ensureButton() {
    if (btn.host) return;
    const host = document.createElement('div');
    host.setAttribute('data-theater-mode-button', '');
    setStyles(host, BUTTON_HOST_STYLE);
    host.style.setProperty('display', 'none', 'important');
    const root = host.attachShadow({ mode: 'closed' });
    addStyles(root, BUTTON_CSS);
    const b = el('button', { class: 'tm-btn', type: 'button', title: t('btnTitle') },
      icon(ICON.theater), el('span', { text: t('btnLabel') }));
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick', 'contextmenu']) {
      b.addEventListener(type, (e) => e.stopPropagation());
    }
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const v = btn.video;
      hideButton();
      if (v) enter(v);
    });
    root.append(b);
    btn.host = host;
    btn.button = b;
  }

  function hideButton() {
    clearTimeout(btn.timer);
    btn.video = null;
    if (!btn.visible) return;
    btn.visible = false;
    btn.button.classList.remove('show');
    hideLayer(btn.host);
  }

  function placeButton(v) {
    const r = v.getBoundingClientRect();
    const w = btn.button.offsetWidth || 104;
    const left = clamp(r.right - w - 12, Math.max(r.left, 0) + 8, innerWidth - w - 8);
    const top = clamp(r.top + 12, 8, innerHeight - 40);
    btn.host.style.setProperty('left', `${Math.round(left)}px`, 'important');
    btn.host.style.setProperty('top', `${Math.round(top)}px`, 'important');
  }

  function showButtonFor(v) {
    ensureButton();
    btn.video = v;
    if (!btn.visible) {
      btn.visible = true;
      showLayer(btn.host);
      requestAnimationFrame(() => btn.visible && btn.button.classList.add('show'));
    }
    placeButton(v);
    clearTimeout(btn.timer);
    btn.timer = setTimeout(hideButton, 3000);
  }

  function videoAt(x, y) {
    let best = null;
    let bestArea = 0;
    for (const v of collectVideos()) {
      const r = v.getBoundingClientRect();
      if (!isEligible(r) || x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      const a = r.width * r.height;
      if (a > bestArea) { best = v; bestArea = a; }
    }
    return best;
  }

  function updateHover() {
    btn.raf = 0;
    if (session || expandedFrames.size || !settings.showButton || document.fullscreenElement) return hideButton();
    const v = videoAt(btn.x, btn.y);
    if (v) showButtonFor(v);
    else hideButton();
  }

  function onPointerMove(e) {
    btn.x = e.clientX;
    btn.y = e.clientY;
    if (!btn.raf) btn.raf = requestAnimationFrame(updateHover);
  }

  listen(window, 'mousemove', onPointerMove, { capture: true, passive: true });
  listen(window, 'scroll', () => { if (btn.visible && btn.video) placeButton(btn.video); }, { capture: true, passive: true });
  listen(document, 'mouseout', (e) => { if (!e.relatedTarget) hideButton(); }, { passive: true });

  // -------------------------------------------------------------------------
  // Modalità teatro
  // -------------------------------------------------------------------------

  let session = null;

  async function enter(video) {
    if (session || !video || !video.isConnected) return;
    hideButton();
    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch (_) {}
    }
    const wasPlaying = !video.paused && !video.ended;
    session = createSession(video);
    if (!IS_TOP) postToParent('expand');
    if (settings.rememberSpeed && savedSpeed !== 1) setSpeed(savedSpeed, false);

    const s = session;
    const res = await send({
      type: 'tm-enter',
      popup: settings.usePopupWindow,
      aspect: aspectOf(video),
      screen: { availWidth: screen.availWidth, availHeight: screen.availHeight, availLeft: screen.availLeft || 0, availTop: screen.availTop || 0 },
    });
    // Alcuni player si mettono in pausa quando la scheda cambia finestra: riprendi la riproduzione.
    if (res && res.moved && session === s) {
      s.inPopup = true;
      reportProgress(s, timeRange(s.video));
    }
    if (res && res.moved && wasPlaying) {
      setTimeout(() => {
        if (session === s && s.video.paused) s.video.play().catch(() => {});
      }, 500);
    }
    if (session === s) refreshFullscreenState(s);
  }

  function exit({ notify = true } = {}) {
    const s = session;
    if (!s) return;
    session = null;
    clearInterval(s.poll);
    clearInterval(s.toneTimer);
    clearTimeout(s.hideTimer);
    clearTimeout(s.clickTimer);
    clearTimeout(s.osdTimer);
    s.ac.abort();
    if (s.iconStep !== null) sendProgress(null);
    detachVideo(s);
    lower(s.host);
    s.host.remove();
    unlockScroll();
    if (!IS_TOP) postToParent('collapse');
    if (notify) send({ type: 'tm-exit' });
  }

  function createSession(video) {
    const s = {
      video: null, filler: null, styleObserver: null, vac: null,
      host: null, ui: null, ac: new AbortController(),
      desiredRate: video.playbackRate, enforceStart: 0, enforceCount: 0,
      hideTimer: 0, clickTimer: 0, osdTimer: 0, poll: 0, toneTimer: 0, sampler: null, unreadable: false,
      inPopup: false, iconStep: null, thumbs: null,
      menuOpen: false, overBar: false, dragging: false, fullscreen: false, replacing: false,
    };
    lockScroll();
    attachVideo(s, video);
    buildUi(s);
    showLayer(s.host);
    bindKeys(s);
    syncAll(s);
    updateTone(s, true);
    poke(s);
    try { window.focus(); } catch (_) {}
    s.ui.wrap.focus({ preventScroll: true });

    s.toneTimer = setInterval(() => updateTone(s), TONE_INTERVAL);
    s.poll = setInterval(() => {
      if (!s.video.isConnected) return replaceLostVideo(s);
      // Ripristina il top layer se la pagina lo ha tolto; i controlli devono restare sopra al video.
      let reraise = false;
      if (s.filler.raised && !isRaised(s.video)) reraise = raise(s.video);
      if (reraise || !s.host.isConnected || (ownPopover.has(s.host) && !isRaised(s.host))) showLayer(s.host);
    }, 1000);
    return s;
  }

  function attachVideo(s, video) {
    s.video = video;
    s.desiredRate = video.playbackRate;
    s.filler = fillWindow(video, VIDEO_STYLE);
    resetSampler(s);
    resetThumbs(s);
    // Se il player riscrive l'attributo style, riapplica i nostri stili.
    s.styleObserver = new MutationObserver(() => {
      if (!fillIntact(video)) forceStyles(video, VIDEO_STYLE);
    });
    s.styleObserver.observe(video, { attributes: true, attributeFilter: ['style'] });

    s.vac = new AbortController();
    const on = (type, fn) => video.addEventListener(type, fn, { signal: s.vac.signal });
    on('play', () => { syncPlay(s); poke(s); });
    on('pause', () => { syncPlay(s); poke(s); });
    on('ended', () => { syncPlay(s); poke(s); });
    on('timeupdate', () => { syncTime(s); captureThumb(s); });
    on('seeking', () => syncTime(s));
    on('progress', () => syncTime(s));
    on('durationchange', () => syncTime(s));
    on('loadedmetadata', () => { resetSampler(s); resetThumbs(s); syncAll(s); });
    on('emptied', () => syncAll(s));
    on('volumechange', () => syncVolume(s));
    on('ratechange', () => onRateChange(s));
  }

  function detachVideo(s) {
    s.styleObserver.disconnect();
    resetThumbs(s);
    s.vac.abort();
    s.filler.restore();
  }

  // Player che sostituiscono l'elemento <video> (SPA, cambio episodio...): aggancia il nuovo video.
  function replaceLostVideo(s) {
    if (s.replacing) return;
    s.replacing = true;
    setTimeout(() => {
      s.replacing = false;
      if (session !== s || s.video.isConnected) return;
      detachVideo(s);
      const next = pickBestVideo(s.video);
      if (!next) return exit();
      attachVideo(s, next.video);
      showLayer(s.host);
      syncAll(s);
    }, 700);
  }

  // ---- Azioni ---------------------------------------------------------------

  function togglePlay(s) {
    const v = s.video;
    if (v.paused || v.ended) {
      v.play().catch(() => {});
      osd(s, '▶');
    } else {
      v.pause();
      osd(s, '❚❚');
    }
  }

  function timeRange(v) {
    if (Number.isFinite(v.duration) && v.duration > 0) return { start: 0, end: v.duration, live: false };
    if (v.seekable && v.seekable.length) {
      return { start: v.seekable.start(0), end: v.seekable.end(v.seekable.length - 1), live: true };
    }
    return null;
  }

  function seekTo(s, t) {
    const range = timeRange(s.video);
    if (!range) return;
    s.video.currentTime = clamp(t, range.start, Math.max(range.start, range.end - 0.05));
    syncTime(s);
  }

  function seekBy(s, delta) {
    seekTo(s, s.video.currentTime + delta);
    osd(s, `${delta > 0 ? '+' : '−'}${Math.abs(delta)} s`);
  }

  function setVolume(s, vol) {
    const v = s.video;
    v.volume = clamp(Math.round(vol * 100) / 100, 0, 1);
    v.muted = v.volume === 0;
    osd(s, t('osdVolume', Math.round(v.volume * 100)));
  }

  function toggleMute(s) {
    const v = s.video;
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 0.5;
    osd(s, v.muted ? t('osdMuted') : t('osdVolume', Math.round(v.volume * 100)));
  }

  function setSpeed(rate, showOsd = true) {
    const s = session;
    if (!s) return;
    const r = clamp(Math.round(rate * 100) / 100, SPEED_MIN, SPEED_MAX);
    s.desiredRate = r;
    try { s.video.playbackRate = r; } catch (_) { return; }
    if (showOsd) osd(s, fmtRate(r));
    syncSpeed(s);
    if (settings.rememberSpeed) {
      savedSpeed = r;
      try { chrome.storage.local.set({ lastSpeed: r }); } catch (_) {}
    }
  }

  const stepSpeed = (s, dir) => setSpeed(Math.round((s.video.playbackRate + dir * SPEED_STEP) / SPEED_STEP) * SPEED_STEP || SPEED_STEP);

  // Alcuni player reimpostano la velocità: riapplicala per qualche volta, poi accetta la loro scelta.
  function onRateChange(s) {
    const v = s.video;
    if (Math.abs(v.playbackRate - s.desiredRate) > 1e-3) {
      const now = performance.now();
      if (now - s.enforceStart > 2000) { s.enforceStart = now; s.enforceCount = 0; }
      if (s.enforceCount++ < 3) {
        try { v.playbackRate = s.desiredRate; return; } catch (_) {}
      }
      s.desiredRate = v.playbackRate;
    }
    syncSpeed(s);
  }

  async function togglePip(s) {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await s.video.requestPictureInPicture();
    } catch (_) {}
  }

  async function toggleFullscreen(s) {
    const res = await send({ type: 'tm-fullscreen' });
    if (res && session === s) {
      s.fullscreen = res.fullscreen;
      syncFullscreen(s);
    }
  }

  async function refreshFullscreenState(s) {
    const res = await send({ type: 'tm-window-state' });
    if (res && session === s) {
      s.fullscreen = res.fullscreen;
      syncFullscreen(s);
    }
  }

  async function onEscape(s) {
    if (s.menuOpen) return toggleMenu(s, false);
    const res = await send({ type: 'tm-escape' });
    if (session !== s) return;
    if (res && res.handled) {
      s.fullscreen = false;
      syncFullscreen(s);
    } else {
      exit();
    }
  }

  // ---- Interfaccia ------------------------------------------------------------

  function buildUi(s) {
    const host = document.createElement('div');
    host.setAttribute('data-theater-mode-ui', '');
    setStyles(host, UI_HOST_STYLE);
    const root = host.attachShadow({ mode: 'closed' });
    addStyles(root, UI_CSS);

    const ui = {};
    const sig = { signal: s.ac.signal };
    const button = (title, d, fn, cls = '') => {
      const b = el('button', { class: `ib ${cls}`.trim(), type: 'button', title, 'aria-label': title }, icon(d));
      b.addEventListener('click', () => { fn(); poke(s); }, sig);
      return b;
    };

    ui.catcher = el('div', { class: 'catcher' });
    ui.osd = el('div', { class: 'osd' });

    ui.title = el('div', { class: 'title', text: document.title || location.hostname });
    ui.exitTop = el('button', { class: 'exit-text', type: 'button', title: t('uiExitTitle') }, icon(ICON.close), el('span', { text: t('uiExitLabel') }));
    ui.exitTop.addEventListener('click', () => exit(), sig);
    ui.top = el('div', { class: 'top' }, ui.title, ui.exitTop);

    ui.seek = el('input', { class: 'seek', type: 'range', min: '0', max: String(SEEK_MAX), step: '1', value: '0', 'aria-label': t('uiSeekLabel') });
    ui.seek.addEventListener('pointerdown', () => { s.dragging = true; }, sig);
    ui.seek.addEventListener('input', () => {
      s.dragging = true;
      const range = timeRange(s.video);
      if (!range) return;
      const pos = range.start + (ui.seek.value / SEEK_MAX) * (range.end - range.start);
      ui.seek.style.setProperty('--p', `${(ui.seek.value / SEEK_MAX) * 100}%`);
      seekTo(s, pos);
      ui.time.textContent = timeText(range, pos);
      showPreview(s, ui.seek.value / SEEK_MAX);
    }, sig);
    ui.seek.addEventListener('change', () => {
      s.dragging = false;
      syncTime(s);
      if (!ui.seek.matches(':hover')) hidePreview(s);
    }, sig);
    ui.seek.addEventListener('pointermove', (e) => {
      if (s.dragging) return;
      // Stessa corrispondenza posizione → valore del cursore nativo, largo 13 px.
      const box = ui.seek.getBoundingClientRect();
      showPreview(s, clamp((e.clientX - box.left - 6.5) / (box.width - 13), 0, 1));
    }, sig);
    ui.seek.addEventListener('pointerleave', () => { if (!s.dragging) hidePreview(s); }, sig);
    ui.thumb = el('div', { class: 'thumb hidden' });
    ui.previewTime = el('div', { class: 'preview-time' });
    ui.preview = el('div', { class: 'preview', 'aria-hidden': 'true' }, ui.thumb, ui.previewTime);
    ui.seek.addEventListener('pointerup', () => { s.dragging = false; }, sig);

    ui.play = button(t('uiPlayPauseTitle'), ICON.play, () => togglePlay(s));
    ui.back = button(t('uiBackTitle', SEEK_STEP), ICON.replay, () => seekBy(s, -SEEK_STEP), 'opt');
    ui.fwd = button(t('uiForwardTitle', SEEK_STEP), ICON.forward, () => seekBy(s, SEEK_STEP), 'opt');
    ui.mute = button(t('uiMuteTitle'), ICON.volume, () => toggleMute(s));
    ui.vol = el('input', { class: 'vol opt', type: 'range', min: '0', max: '1', step: '0.01', 'aria-label': t('uiVolumeLabel') });
    ui.vol.addEventListener('input', () => {
      s.video.volume = Number(ui.vol.value);
      s.video.muted = s.video.volume === 0;
    }, sig);
    ui.time = el('button', { class: 'time', type: 'button', title: t('uiTimeToggleTitle'), text: '0:00 / 0:00' });
    ui.time.addEventListener('click', () => {
      const range = timeRange(s.video);
      if (!range || range.live) return;
      showRemaining = !showRemaining;
      try { chrome.storage.local.set({ showRemaining }); } catch (_) {}
      syncTime(s);
      poke(s);
    }, sig);

    ui.slower = button(t('uiSlowerTitle'), ICON.minus, () => stepSpeed(s, -1));
    ui.faster = button(t('uiFasterTitle'), ICON.plus, () => stepSpeed(s, 1));
    ui.rateLabel = el('span', { text: '1×' });
    ui.rate = el('button', { class: 'rate', type: 'button', title: t('uiSpeedMenuTitle') }, icon(ICON.speed), ui.rateLabel);
    ui.rate.addEventListener('click', () => toggleMenu(s), sig);

    ui.presets = SPEED_PRESETS.map((r) => {
      const b = el('button', { class: 'preset', type: 'button', text: fmtRate(r) });
      b.dataset.rate = String(r);
      b.addEventListener('click', () => setSpeed(r), sig);
      return b;
    });
    ui.fine = el('input', { class: 'fine', type: 'range', min: '0.25', max: '4', step: '0.05', 'aria-label': t('uiSpeedLabel') });
    ui.fine.addEventListener('input', () => setSpeed(Number(ui.fine.value), false), sig);
    ui.fineLabel = el('span', { class: 'fine-label' });
    ui.menu = el('div', { class: 'menu' },
      el('div', { class: 'menu-title', text: t('uiSpeedMenuTitle') }),
      el('div', { class: 'presets' }, ...ui.presets),
      el('div', { class: 'fine-row' }, ui.fine, ui.fineLabel));
    ui.speed = el('div', { class: 'speed' }, ui.slower, ui.rate, ui.faster, ui.menu);

    ui.pip = button(t('uiPipTitle'), ICON.pip, () => togglePip(s), 'opt');
    ui.fs = button(t('uiFullscreenTitle'), ICON.fullscreen, () => toggleFullscreen(s));
    ui.exit = button(t('uiExitTitle'), ICON.close, () => exit());

    ui.bottom = el('div', { class: 'bottom' },
      el('div', { class: 'seekrow' }, ui.seek, ui.preview),
      el('div', { class: 'row' },
        ui.play, ui.back, ui.fwd, ui.mute, ui.vol, ui.time,
        el('div', { class: 'spacer' }),
        ui.speed, ui.pip, ui.fs, ui.exit));

    ui.wrap = el('div', { class: 'wrap', tabindex: '-1' }, ui.catcher, ui.osd, ui.top, ui.bottom);
    root.append(ui.wrap);

    // Click singolo = play/pausa, doppio click = schermo intero.
    ui.catcher.addEventListener('click', () => {
      if (s.menuOpen) return toggleMenu(s, false);
      clearTimeout(s.clickTimer);
      s.clickTimer = setTimeout(() => togglePlay(s), 200);
    }, sig);
    ui.catcher.addEventListener('dblclick', () => {
      clearTimeout(s.clickTimer);
      toggleFullscreen(s);
    }, sig);
    ui.catcher.addEventListener('wheel', (e) => {
      e.preventDefault();
      setVolume(s, s.video.volume + (e.deltaY < 0 ? 0.05 : -0.05));
    }, { ...sig, passive: false });

    ui.wrap.addEventListener('mousemove', () => poke(s), sig);
    for (const bar of [ui.top, ui.bottom]) {
      bar.addEventListener('mouseenter', () => { s.overBar = true; poke(s); }, sig);
      bar.addEventListener('mouseleave', () => { s.overBar = false; poke(s); }, sig);
    }
    // Impedisce che gli eventi arrivino agli handler della pagina (che potrebbero mettere in pausa, ecc.).
    for (const type of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'contextmenu', 'wheel', 'touchstart', 'touchend']) {
      ui.wrap.addEventListener(type, (e) => e.stopPropagation(), sig);
    }

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => refreshFullscreenState(s), 300);
    }, sig);

    s.host = host;
    s.ui = ui;
  }

  function toggleMenu(s, open = !s.menuOpen) {
    s.menuOpen = open;
    s.ui.menu.classList.toggle('open', open);
    s.ui.rate.classList.toggle('open', open);
    poke(s);
  }

  // Mostra i controlli e programma il loro nascondimento.
  function poke(s) {
    if (!s.ui) return;
    if (s.ui.wrap.classList.contains('idle')) {
      s.ui.wrap.classList.remove('idle');
      updateTone(s, true); // colore giusto già alla ricomparsa
    }
    clearTimeout(s.hideTimer);
    s.hideTimer = setTimeout(() => {
      if (session === s && !s.video.paused && !s.menuOpen && !s.overBar && !s.dragging) s.ui.wrap.classList.add('idle');
    }, HIDE_DELAY);
  }

  // ---- Tempo e miniatura sulla barra di avanzamento -----------------------------

  function showPreview(s, p) {
    const range = timeRange(s.video);
    if (!range) return hidePreview(s);
    const { preview, previewTime, seek, thumb } = s.ui;
    const pos = range.start + p * (range.end - range.start);
    previewTime.textContent = range.live ? `-${fmtTime(range.end - pos)}` : fmtTime(pos);
    thumb.classList.toggle('hidden', range.live || !showThumb(s, pos));
    const row = seek.offsetWidth;
    const w = preview.offsetWidth;
    preview.style.setProperty('left', `${clamp(6.5 + p * (row - 13) - w / 2, 0, Math.max(0, row - w))}px`);
    preview.classList.add('show');
    s.thumbs.pos = pos;
  }

  function hidePreview(s) {
    s.thumbs.pos = null;
    s.ui.preview.classList.remove('show');
  }

  // Origine delle miniature, dalla migliore:
  // 1. YouTube: le anteprime già pronte che usa il suo stesso player;
  // 2. file video diretto: un secondo elemento muto sullo stesso file, spostato al punto indicato;
  // 3. altri stream: i fotogrammi raccolti durante la riproduzione (solo le parti già viste).
  function resetThumbs(s) {
    const old = s.thumbs;
    if (old && old.clip) {
      old.clip.removeAttribute('src');
      old.clip.load();
    }
    if (s.ui) s.ui.thumb.replaceChildren();
    if (s.ui) s.ui.thumb.style.setProperty('background-image', 'none');
    s.thumbs = { pos: null, clip: null, clipReady: false, frames: new Map(), board: null, boardAsked: 0, sheets: new Map() };
  }

  function showThumb(s, pos) {
    const v = s.video;
    if (IS_YOUTUBE) {
      requestStoryboard(s);
      if (s.thumbs.board) return showSheet(s, pos);
    } else if (isPlainFile(v)) {
      return showClip(s, pos);
    }
    return showFrame(s, pos);
  }

  function sizeThumb(s, aspect) {
    const w = Math.round(Math.min(THUMB_W, THUMB_H * aspect));
    const h = Math.round(w / aspect);
    s.ui.thumb.style.setProperty('width', `${w}px`);
    s.ui.thumb.style.setProperty('height', `${h}px`);
    return { w, h };
  }

  const isPlainFile = (v) => /^(https?|file):/.test(v.currentSrc) && !/\.(m3u8|mpd)([?#]|$)/i.test(v.currentSrc)
    && !v.mediaKeys && v.videoWidth > 0 && v.seekable.length > 0 && v.seekable.end(v.seekable.length - 1) > 0;

  function showClip(s, pos) {
    const th = s.thumbs;
    sizeThumb(s, s.video.videoWidth / s.video.videoHeight);
    if (!th.clip) {
      const clip = document.createElement('video');
      th.clip = clip;
      clip.muted = true;
      clip.preload = 'metadata';
      if (s.video.crossOrigin !== null) clip.crossOrigin = s.video.crossOrigin;
      const seek = () => {
        if (s.thumbs !== th || th.pos === null || clip.seeking) return;
        if (th.clipReady && Math.abs(clip.currentTime - th.pos) < 0.1) return;
        clip.currentTime = th.pos;
      };
      th.seekClip = seek;
      clip.addEventListener('loadedmetadata', seek);
      clip.addEventListener('seeked', () => {
        if (!th.clipReady && s.thumbs === th) {
          th.clipReady = true;
          s.ui.thumb.replaceChildren(clip);
        }
        seek(); // il mouse si è mosso nel frattempo
      });
      clip.src = s.video.currentSrc;
    }
    th.pos = pos;
    if (th.clip.readyState >= 1) th.seekClip();
    return !th.clip.error;
  }

  const frameStep = (v) => Math.max(2, v.duration / 200);

  function captureThumb(s) {
    const v = s.video;
    if (!s.thumbs || s.thumbs.board || document.hidden || v.seeking || v.mediaKeys || v.readyState < 2) return;
    if (!v.videoWidth || !Number.isFinite(v.duration) || (!IS_YOUTUBE && isPlainFile(v))) return;
    const key = Math.floor(v.currentTime / frameStep(v));
    if (s.thumbs.frames.has(key)) return;
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = Math.max(1, Math.round((160 * v.videoHeight) / v.videoWidth));
    try { c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); } catch (_) { return; }
    s.thumbs.frames.set(key, c);
  }

  function showFrame(s, pos) {
    const key = Math.floor(pos / frameStep(s.video));
    const { frames } = s.thumbs;
    const frame = frames.get(key) || frames.get(key - 1) || frames.get(key + 1);
    if (!frame) return false;
    sizeThumb(s, frame.width / frame.height);
    if (s.ui.thumb.firstChild !== frame) s.ui.thumb.replaceChildren(frame);
    return true;
  }

  async function requestStoryboard(s) {
    const th = s.thumbs;
    if (th.board || Date.now() - th.boardAsked < 2000) return;
    th.boardAsked = Date.now();
    const res = await send({ type: 'tm-storyboard' });
    if (s.thumbs !== th || !res) return;
    if (Math.abs(res.length - s.video.duration) > 3) return; // pubblicità o video non ancora aggiornato
    th.board = parseStoryboard(res.spec, s.video.duration);
    if (th.board && th.pos !== null) showPreview(s, th.pos / s.video.duration);
  }

  // "url|larg#alt#numero#colonne#righe#intervallo ms#nome#firma|..." — un livello per risoluzione, l'ultimo è il migliore.
  function parseStoryboard(spec, duration) {
    const [base, ...levels] = String(spec).split('|');
    if (!/^https:\/\/i\d*\.ytimg\.com\/sb\//.test(base) || !levels.length) return null;
    const n = levels.length - 1;
    const [w, h, count, cols, rows, interval, name, sigh] = levels[n].split('#');
    const board = { aspect: w / h, count: +count, cols: +cols, rows: +rows, interval: +interval / 1000 || duration / count };
    if (!(board.aspect > 0 && board.count > 0 && board.cols > 0 && board.rows > 0 && board.interval > 0)) return null;
    board.url = (sheet) => `${base.replace('$L', n).replace('$N', name).replace('$M', sheet)}&sigh=${encodeURIComponent(sigh)}`;
    return board;
  }

  function showSheet(s, pos) {
    const th = s.thumbs;
    const b = th.board;
    const index = Math.min(b.count - 1, Math.floor(pos / b.interval));
    const perSheet = b.cols * b.rows;
    const sheet = Math.floor(index / perSheet);
    const cell = index % perSheet;
    const url = b.url(sheet);
    const { w, h } = sizeThumb(s, b.aspect);
    let img = th.sheets.get(sheet);
    if (!img) {
      img = new Image();
      img.addEventListener('load', () => {
        if (s.thumbs === th && th.pos !== null) showPreview(s, th.pos / s.video.duration);
      });
      img.src = url;
      th.sheets.set(sheet, img);
    }
    const style = s.ui.thumb.style;
    s.ui.thumb.replaceChildren();
    style.setProperty('background-image', img.complete && img.naturalWidth ? `url("${url}")` : 'none');
    // L'ultimo foglio può avere meno righe: la scala parte dalla larghezza.
    style.setProperty('background-size', `${w * b.cols}px auto`);
    style.setProperty('background-position', `${-(cell % b.cols) * w}px ${-Math.floor(cell / b.cols) * h}px`);
    return true;
  }

  // ---- Progresso sull'icona della finestra popup ---------------------------------

  // Windows usa la favicon della pagina come icona della finestra popup nella barra delle
  // applicazioni: ci disegniamo attorno un anello di avanzamento, aggiornato a ogni 1%.
  // Se la CSP della pagina vieta le immagini data:, Chrome tiene semplicemente l'icona originale.
  function reportProgress(s, range) {
    if (!s.inPopup) return;
    const step = range && !range.live
      ? Math.round(clamp((s.video.currentTime - range.start) / (range.end - range.start || 1), 0, 1) * 100)
      : null; // dirette: nessun progresso
    if (step === s.iconStep) return;
    s.iconStep = step;
    sendProgress(step === null ? null : step / 100);
  }

  function sendProgress(value) {
    if (IS_TOP) showIconProgress(value);
    else send({ type: 'tm-progress', value });
  }

  const tabIcon = { value: null, link: null, parked: new Map(), image: null };

  async function showIconProgress(value) {
    tabIcon.value = value;
    if (value === null) return restoreIcon();
    if (!tabIcon.image) tabIcon.image = loadSiteIcon();
    const image = await tabIcon.image;
    if (tabIcon.value !== value) return; // superato da un aggiornamento più recente
    const href = drawIcon(image, value);
    const head = document.head || document.documentElement;
    // Le icone della pagina vengono messe da parte, altrimenti Chrome potrebbe preferirle.
    for (const l of document.querySelectorAll('link[rel~="icon" i]')) {
      if (l === tabIcon.link) continue;
      tabIcon.parked.set(l, l.getAttribute('rel'));
      l.setAttribute('rel', 'tm-parked');
    }
    if (tabIcon.link) tabIcon.link.remove();
    tabIcon.link = el('link', { rel: 'icon', type: 'image/png', href });
    head.append(tabIcon.link);
  }

  function restoreIcon() {
    const { link, parked, image } = tabIcon;
    if (!link) return;
    tabIcon.link = null;
    // Prima via la nostra: Chrome rilegge le icone quando ne ricompare una, non quando ne sparisce una.
    if (parked.size) link.remove();
    else image.then((img) => { if (!tabIcon.link && img) link.href = img.src; }); // pagina senza <link>: rimetti l'icona predefinita
    for (const [l, rel] of parked) l.setAttribute('rel', rel);
    parked.clear();
  }

  async function loadSiteIcon() {
    const res = await send({ type: 'tm-favicon' });
    if (!res || !res.url) return null;
    const img = new Image();
    img.src = res.url;
    try { await img.decode(); } catch (_) { return null; }
    return img;
  }

  function drawIcon(image, value) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    if (image) g.drawImage(image, 12, 12, 40, 40);
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(140,140,140,.55)';
    g.beginPath();
    g.arc(32, 32, 27, 0, Math.PI * 2);
    g.stroke();
    if (value > 0) {
      g.strokeStyle = '#3ea6ff';
      g.beginPath();
      g.arc(32, 32, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * value);
      g.stroke();
    }
    return c.toDataURL('image/png');
  }

  // ---- Colore dei controlli in base al video ------------------------------------

  function resetSampler(s) {
    s.sampler = null;
    s.unreadable = false;
  }

  // Luminosità del video sotto un'area dello schermo, o null se i pixel non sono leggibili
  // (video di un altro dominio senza CORS, DRM, video mostrato in Picture-in-Picture).
  function sampleLuma(s, area) {
    const v = s.video;
    if (s.unreadable || v.mediaKeys || document.pictureInPictureElement === v) return null;
    if (!v.videoWidth) return null;
    if (!s.sampler) s.sampler = new OffscreenCanvas(64, 8).getContext('2d', { willReadFrequently: true });
    const ctx = s.sampler;
    const { width: cw, height: ch } = ctx.canvas;
    ctx.fillStyle = '#000'; // bande nere attorno al video
    ctx.fillRect(0, 0, cw, ch);

    // Rettangolo occupato dall'immagine (object-fit: contain) e parte coperta dall'area.
    const r = v.getBoundingClientRect();
    const scale = Math.min(r.width / v.videoWidth, r.height / v.videoHeight);
    const x0 = r.left + (r.width - v.videoWidth * scale) / 2;
    const y0 = r.top + (r.height - v.videoHeight * scale) / 2;
    const left = Math.max(area.left, x0);
    const top = Math.max(area.top, y0);
    const w = Math.min(area.right, x0 + v.videoWidth * scale) - left;
    const h = Math.min(area.bottom, y0 + v.videoHeight * scale) - top;
    const kx = cw / (area.right - area.left);
    const ky = ch / (area.bottom - area.top);
    let data;
    try {
      if (w > 0 && h > 0) {
        ctx.drawImage(v, (left - x0) / scale, (top - y0) / scale, w / scale, h / scale,
          (left - area.left) * kx, (top - area.top) * ky, w * kx, h * ky);
      }
      data = ctx.getImageData(0, 0, cw, ch).data;
    } catch (_) {
      s.unreadable = true;
      return null;
    }
    const luma = [];
    for (let i = 0; i < data.length; i += 4) luma.push(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
    luma.sort((a, b) => a - b);
    return {
      low: luma[Math.floor(luma.length * 0.01)],
      high: luma[Math.floor(luma.length * 0.97)],
    };
  }

  // Controlli scuri, senza nulla dietro, solo se tutta la zona è chiara. Altrimenti bianchi su una
  // sfumatura scura calcolata sul punto più chiaro (al massimo, se i pixel non si leggono).
  // Il cambio è graduale, tranne quando i controlli stanno comparendo (force).
  function updateTone(s, force = false) {
    if (s.video.videoWidth && s.video.readyState < 2) return; // salto o buffering: mantieni il colore attuale
    if (!s.ui || document.hidden || (!force && s.ui.wrap.classList.contains('idle'))) return;
    const bottom = s.ui.bottom.getBoundingClientRect();
    const top = s.ui.exitTop.getBoundingClientRect();
    const areas = [
      [s.ui.top, { left: 0, right: innerWidth, top: top.top, bottom: top.bottom }],
      [s.ui.bottom, { left: 0, right: innerWidth, top: bottom.top + 40, bottom: bottom.bottom }],
    ];
    for (const [bar, area] of areas) {
      const luma = sampleLuma(s, area) || { low: 0, high: 255 };
      const wasLight = bar.classList.contains('light');
      bar.classList.toggle('snap', force);
      bar.classList.toggle('light', luma.low > (wasLight ? TONE_TO_DARK : TONE_TO_LIGHT));
      const scrim = 1 - TONE_DARK_MAX / (luma.high || 1);
      bar.style.setProperty('--scrim', clamp(scrim, SCRIM_MIN, 1).toFixed(2));
    }
  }

  function osd(s, text) {
    s.ui.osd.textContent = text;
    s.ui.osd.classList.add('show');
    clearTimeout(s.osdTimer);
    s.osdTimer = setTimeout(() => s.ui.osd.classList.remove('show'), 650);
  }

  function syncPlay(s) {
    const paused = s.video.paused || s.video.ended;
    setIcon(s.ui.play, paused ? ICON.play : ICON.pause);
    s.ui.play.title = paused ? t('uiPlayTitle') : t('uiPauseTitle');
  }

  // "1:28 / 1:34:39" oppure, dopo un clic sul tempo, "1:28 / -1:33:11".
  function timeText(range, pos) {
    if (range.live) return t('uiLive');
    const total = showRemaining ? `-${fmtTime(Math.floor(range.end) - Math.floor(pos))}` : fmtTime(range.end);
    return `${fmtTime(pos)} / ${total}`;
  }

  function syncTime(s) {
    const v = s.video;
    const ui = s.ui;
    const range = timeRange(v);
    reportProgress(s, range);
    ui.seek.disabled = !range;
    ui.time.classList.toggle('live', !!(range && range.live));
    if (!range) {
      ui.time.textContent = fmtTime(v.currentTime);
      ui.seek.style.setProperty('--p', '0%');
      ui.seek.style.setProperty('--b', '0%');
      return;
    }
    if (s.dragging) return;
    const span = range.end - range.start || 1;
    const p = clamp((v.currentTime - range.start) / span, 0, 1);
    let buffered = 0;
    for (let i = 0; i < v.buffered.length; i++) {
      if (v.buffered.start(i) <= v.currentTime + 0.5) buffered = Math.max(buffered, v.buffered.end(i));
    }
    const b = clamp((buffered - range.start) / span, 0, 1);
    ui.seek.value = String(Math.round(p * SEEK_MAX));
    ui.seek.style.setProperty('--p', `${p * 100}%`);
    ui.seek.style.setProperty('--b', `${b * 100}%`);
    ui.time.textContent = timeText(range, v.currentTime);
  }

  function syncVolume(s) {
    const v = s.video;
    const vol = v.muted ? 0 : v.volume;
    s.ui.vol.value = String(vol);
    s.ui.vol.style.setProperty('--p', `${vol * 100}%`);
    s.ui.vol.style.setProperty('--b', `${vol * 100}%`);
    setIcon(s.ui.mute, vol === 0 ? ICON.mute : vol < 0.5 ? ICON.volumeLow : ICON.volume);
    s.ui.mute.title = v.muted ? t('uiUnmuteTitle') : t('uiMuteTitle');
  }

  function syncSpeed(s) {
    const r = s.video.playbackRate;
    s.ui.rateLabel.textContent = fmtRate(r);
    s.ui.fineLabel.textContent = fmtRate(r);
    s.ui.fine.value = String(clamp(r, 0.25, 4));
    const pct = ((clamp(r, 0.25, 4) - 0.25) / 3.75) * 100;
    s.ui.fine.style.setProperty('--p', `${pct}%`);
    s.ui.fine.style.setProperty('--b', `${pct}%`);
    for (const b of s.ui.presets) b.classList.toggle('sel', Math.abs(Number(b.dataset.rate) - r) < 1e-3);
  }

  function syncFullscreen(s) {
    setIcon(s.ui.fs, s.fullscreen ? ICON.fullscreenExit : ICON.fullscreen);
    s.ui.fs.title = s.fullscreen ? t('uiExitFullscreenTitle') : t('uiFullscreenTitle');
  }

  function syncAll(s) {
    s.ui.pip.classList.toggle('hidden', !document.pictureInPictureEnabled || s.video.disablePictureInPicture);
    syncPlay(s);
    syncTime(s);
    syncVolume(s);
    syncSpeed(s);
    syncFullscreen(s);
  }

  // ---- Tastiera ---------------------------------------------------------------

  function handleKey(s, e) {
    const v = s.video;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    switch (key) {
      case ' ': case 'k': togglePlay(s); return true;
      case 'ArrowLeft': seekBy(s, -5); return true;
      case 'ArrowRight': seekBy(s, 5); return true;
      case 'j': seekBy(s, -SEEK_STEP); return true;
      case 'l': seekBy(s, SEEK_STEP); return true;
      case 'ArrowUp': setVolume(s, v.volume + 0.05); return true;
      case 'ArrowDown': setVolume(s, v.volume - 0.05); return true;
      case 'm': toggleMute(s); return true;
      case '+': case '=': case '>': case ']': stepSpeed(s, 1); return true;
      case '-': case '_': case '<': case '[': stepSpeed(s, -1); return true;
      case 'r': setSpeed(1); return true;
      case 'f': toggleFullscreen(s); return true;
      case 'p': togglePip(s); return true;
      case 'Escape': onEscape(s); return true;
      case 'Home': seekTo(s, 0); return true;
      case 'End': { const r = timeRange(v); if (r) seekTo(s, r.end); return true; }
      case ',': case '.':
        if (!v.paused) return false;
        seekTo(s, v.currentTime + (key === '.' ? 1 : -1) / 30);
        return true;
      default:
        if (/^[0-9]$/.test(key) && !e.shiftKey) {
          const r = timeRange(v);
          if (r) seekTo(s, r.start + (Number(key) / 10) * (r.end - r.start));
          return true;
        }
        return false;
    }
  }

  function bindKeys(s) {
    const handledCodes = new Set();
    const opts = { capture: true, signal: s.ac.signal };
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (!handleKey(s, e)) return;
      handledCodes.add(e.code);
      e.preventDefault();
      e.stopImmediatePropagation();
      poke(s);
    }, opts);
    const swallow = (e) => {
      if (!handledCodes.has(e.code)) return;
      if (e.type === 'keyup') handledCodes.delete(e.code);
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keypress', swallow, opts);
    window.addEventListener('keyup', swallow, opts);
  }

  // -------------------------------------------------------------------------
  // Iframe: espansione nei frame genitori
  // -------------------------------------------------------------------------

  const expandedFrames = new Map(); // iframe -> filler

  function findFrameElement(source) {
    for (const f of deepQueryAll('iframe, frame')) {
      try { if (f.contentWindow === source) return f; } catch (_) {}
    }
    return null;
  }

  function expandFrame(f) {
    if (expandedFrames.has(f)) return;
    hideButton();
    lockScroll();
    expandedFrames.set(f, fillWindow(f, FILL_STYLE));
    try { f.focus({ preventScroll: true }); } catch (_) {}
  }

  function collapseFrame(f) {
    const filler = expandedFrames.get(f);
    if (!filler) return;
    expandedFrames.delete(f);
    filler.restore();
    unlockScroll();
  }

  listen(window, 'message', (e) => {
    const d = e.data;
    if (!d || typeof d !== 'object' || typeof d[MSG] !== 'string') return;
    const type = d[MSG];
    if (type === 'expand' || type === 'collapse') {
      const f = findFrameElement(e.source);
      if (!f) return;
      if (type === 'expand') expandFrame(f);
      else collapseFrame(f);
      if (!IS_TOP) postToParent(type);
    } else if (type === 'exit-request' && e.source === window.parent) {
      if (session) exit();
      else for (const f of expandedFrames.keys()) f.contentWindow && f.contentWindow.postMessage({ [MSG]: 'exit-request' }, '*');
    }
  });

  // Esc premuto mentre il focus è nel frame genitore: inoltra la richiesta di uscita all'iframe.
  listen(window, 'keydown', (e) => {
    if (session || !expandedFrames.size || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    for (const f of expandedFrames.keys()) {
      try { f.contentWindow.postMessage({ [MSG]: 'exit-request' }, '*'); } catch (_) {}
    }
  }, { capture: true });

  listen(window, 'pagehide', () => exit());

  // -------------------------------------------------------------------------
  // Messaggi dal background e API per chrome.scripting
  // -------------------------------------------------------------------------

  function onRuntimeMessage(msg) {
    if (msg && msg.type === 'tm-progress' && IS_TOP) return void showIconProgress(msg.value);
    if (!msg || msg.type !== 'tm-toggle') return;
    if (session) {
      exit();
    } else {
      const best = pickBestVideo();
      if (best) enter(best.video);
    }
  }

  try { chrome.runtime.onMessage.addListener(onRuntimeMessage); } catch (_) {}

  const api = {
    info() {
      const best = session ? null : pickBestVideo();
      return { active: !!session, score: best ? best.score : 0 };
    },
    destroy() {
      exit({ notify: false });
      for (const f of [...expandedFrames.keys()]) collapseFrame(f);
      hideButton();
      if (btn.host) btn.host.remove();
      lifetime.abort();
      try { chrome.runtime.onMessage.removeListener(onRuntimeMessage); } catch (_) {}
      try { chrome.storage.onChanged.removeListener(onStorageChanged); } catch (_) {}
      if (window.__theaterModeApi === api) delete window.__theaterModeApi;
    },
  };
  window.__theaterModeApi = api;
  listen(document, DESTROY_EVENT, () => api.destroy());
})();
