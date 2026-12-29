# Scheda Chrome Web Store — testi da copiare

Tutti i campi della Developer Dashboard (https://chrome.google.com/webstore/devconsole), nell'ordine in cui compaiono.

## Pacchetto

Carica `dist/theater-mode-<versione>.zip`, creato con:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\package.ps1
```

## Lingue

L'estensione è localizzata in inglese e italiano (`_locales/en`, `_locales/it`); `default_locale` è `en`, quindi
nella Developer Dashboard la lingua predefinita della scheda è l'inglese. Nome e riepilogo vengono dal manifest nella
lingua dell'utente; la descrizione va inserita per ogni lingua: testo inglese nella sezione
[Store listing (English)](#store-listing-english), testo italiano qui sotto (aggiungere la lingua "Italiano" nella
scheda dello Store).

## Scheda dello Store

**Nome** (dal manifest, `_locales/it`): Theater Mode Universale

**Riepilogo** (dal manifest, `_locales/it`, max 132 caratteri):
Modalità teatro per qualsiasi video: il video riempie una finestra popup ridimensionabile, con controlli e velocità di riproduzione.

**Descrizione:**

```
Guarda qualsiasi video del web in modalità teatro, senza distrazioni.

Passa il mouse sopra un video e premi "Theater": la scheda si sposta in una finestra dedicata senza barre e il video la riempie per intero. Ridimensiona la finestra come vuoi: il video si adatta sempre. Quando esci, la scheda torna esattamente dov'era.

FUNZIONA OVUNQUE
• Su qualsiasi sito con un elemento video, anche dentro iframe e player incorporati
• Compatibile con streaming adattivo e video protetti: il video originale continua a riprodursi senza interruzioni

CONTROLLI COMPLETI
• Riproduci/pausa, avanti e indietro di 10 secondi, barra di avanzamento con buffer
• Volume e muto (anche con la rotella del mouse)
• Velocità di riproduzione da 0,1× a 16×: pulsanti −/+, preset da 0,25× a 4× e regolazione fine
• Picture-in-Picture e schermo intero
• I controlli si nascondono da soli durante la riproduzione

SCORCIATOIE DA TASTIERA
Spazio/K play-pausa · ←/→ ±5 s · J/L ±10 s · ↑/↓ volume · M muto · +/− velocità · R velocità normale · 0–9 salta alla percentuale · F schermo intero · P Picture-in-Picture · Esc esci
Alt+Shift+T attiva la modalità teatro sul video principale della pagina.

OPZIONI
• Finestra popup dedicata oppure modalità teatro nella scheda corrente
• Mostra o nascondi il pulsante sopra i video
• Ricorda l'ultima velocità di riproduzione

PRIVACY
Nessun dato raccolto, nessun server esterno, nessuna pubblicità.
```

**Categoria:** Strumenti (Tools)
**Lingua:** Inglese (predefinita) e Italiano

**Immagini** (una serie per lingua: nella dashboard, con la lingua selezionata in alto, carica quella corrispondente):
- Icona (uguale per tutte le lingue): `icons/icon128.png`
- Screenshot (1280×800): `store/<lingua>/screenshot-1-button.png`, `screenshot-2-speed.png`, `screenshot-3-theater.png`
- Riquadro promozionale piccolo (440×280): `store/<lingua>/promo-tile-440x280.png`
- Riquadro promozionale maxi (1400×560, facoltativo): `store/<lingua>/marquee-1400x560.png`

con `<lingua>` = `en` per la scheda inglese e `it` per quella italiana. Per rigenerarle dopo modifiche
all'interfaccia o alle traduzioni:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\screenshots.ps1
```

## Store listing (English)

**Name** (from the manifest, `_locales/en`): Universal Theater Mode

**Summary** (from the manifest, `_locales/en`, max 132 characters):
Theater mode for any video: the video fills a resizable popup window, with playback controls and speed.

**Description:**

```
Watch any video on the web in theater mode, free of distractions.

Hover over a video and press "Theater": the tab moves to a dedicated window without toolbars and the video fills it completely. Resize the window however you like: the video always fits. When you exit, the tab goes back exactly where it was.

WORKS EVERYWHERE
• On any site with a video element, including iframes and embedded players
• Compatible with adaptive streaming and protected videos: the original video keeps playing without interruption

FULL CONTROLS
• Play/pause, skip back and forward 10 seconds, progress bar with buffer
• Volume and mute (also with the mouse wheel)
• Playback speed from 0.1× to 16×: −/+ buttons, presets from 0.25× to 4× and fine adjustment
• Picture-in-Picture and full screen
• Controls hide automatically during playback

KEYBOARD SHORTCUTS
Space/K play-pause · ←/→ ±5 s · J/L ±10 s · ↑/↓ volume · M mute · +/− speed · R normal speed · 0–9 jump to percentage · F full screen · P Picture-in-Picture · Esc exit
Alt+Shift+T turns on theater mode for the main video on the page.

OPTIONS
• Dedicated popup window or theater mode in the current tab
• Show or hide the button over videos
• Remember the last playback speed

PRIVACY
No data collected, no external servers, no ads.
```

**Single purpose description** (English):

```
Show any video on a web page in theater mode: the video fills a dedicated resizable window, with playback and speed controls.
```

## Privacy

**Descrizione dello scopo unico:**

```
Mostrare qualsiasi video di una pagina web in modalità teatro: il video riempie una finestra dedicata ridimensionabile, con controlli di riproduzione e velocità.
```

**Giustificazione delle autorizzazioni:**

| Autorizzazione | Giustificazione |
| --- | --- |
| `storage` | Salva le preferenze dell'utente (finestra popup, pulsante sui video, ricorda velocità) e l'ultima velocità di riproduzione scelta. |
| `scripting` | Quando l'utente clicca l'icona o usa la scorciatoia, interroga i frame della scheda attiva per trovare il video più grande su cui attivare la modalità teatro, e all'installazione inserisce lo script nelle schede già aperte. Su YouTube legge dal player della pagina l'indirizzo delle anteprime del video, per mostrare la miniatura sulla barra di avanzamento. |
| `favicon` | Legge dalla copia locale di Chrome l'icona del sito che contiene il video, per disegnarvi attorno l'avanzamento della riproduzione sull'icona della finestra popup. L'icona non viene conservata né trasmessa. |
| Autorizzazione host (`<all_urls>`) | L'estensione deve funzionare su qualsiasi sito che contiene un video: lo script di contenuto individua gli elementi video, mostra il pulsante "Theater" e visualizza il video a tutta finestra con i controlli. Il contenuto delle pagine non viene letto per altri scopi né trasmesso. |

**Utilizzo di codice remoto:** No, non utilizzo codice remoto.

**Utilizzo dei dati:** non selezionare nessuna categoria di dati (l'estensione non raccoglie dati) e spuntare le tre
certificazioni (nessuna vendita a terzi, nessun uso non correlato allo scopo unico, nessun uso per affidabilità
creditizia).

**URL delle norme sulla privacy:** https://github.com/alessandrodiviz/theater-mode/blob/main/PRIVACY.md
(il repository GitHub deve essere pubblico perché il link sia raggiungibile).

**Sito web / URL dell'assistenza:** https://github.com/alessandrodiviz/theater-mode

## Distribuzione

**Visibilità:** Pubblica (oppure "Non in elenco" per un primo test con un link privato).
**Regioni:** Tutte.
