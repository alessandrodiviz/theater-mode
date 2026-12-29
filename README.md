# Theater Mode Universale

Estensione per Chrome / Edge (Manifest V3) che mette in modalità teatro qualsiasi video su qualsiasi sito:
il video viene spostato in una **finestra popup dedicata** e la riempie sempre, anche quando la ridimensioni,
con una barra di controlli propria e la velocità di riproduzione regolabile.

## Installazione

1. Apri `chrome://extensions` (o `edge://extensions`).
2. Attiva **Modalità sviluppatore**.
3. Clicca **Carica estensione non pacchettizzata** e seleziona questa cartella.
4. (Facoltativo) Per i video in file locali, attiva **Consenti l'accesso agli URL dei file** nei dettagli dell'estensione.

Le schede già aperte ricevono lo script automaticamente all'installazione: non serve ricaricarle.

## Uso

- Passa il mouse sopra un video: in alto a destra compare il pulsante **Theater**. Cliccalo.
- In alternativa: clicca l'icona dell'estensione o premi **Alt+Shift+T** per agire sul video più grande della scheda.
- La scheda viene spostata in una finestra popup ridimensionata sulle proporzioni del video; il video occupa
  tutta l'area e si adatta a ogni ridimensionamento (il resto della pagina resta nascosto dietro).
- **Esci** (pulsante, `Esc` o di nuovo Alt+Shift+T) riporta la scheda nella finestra e nella posizione di origine.

### Controlli

Play/pausa, ±10 s, barra di avanzamento con buffer, volume/muto, tempo (o indicatore LIVE),
velocità (− / + a passi di 0,25×, preset da 0,25× a 4× e regolazione fine a 0,05×), Picture-in-Picture,
schermo intero della finestra, uscita. I controlli si nascondono dopo 2,5 s di inattività durante la riproduzione.
Il loro colore segue il video sottostante: bianchi sulle scene scure o miste, scuri su quelle chiare. Se il browser non
permette di leggere i pixel (DRM, file video di un altro dominio) restano bianchi su una sfumatura più scura.
Mentre la finestra popup è aperta, la sua icona nella barra di Windows mostra un anello con l'avanzamento del video,
visibile anche a finestra ridotta (non per le dirette né sui siti che vietano icone personalizzate).
Un clic sul tempo alterna durata totale e tempo rimanente; la scelta viene ricordata.
Passando il mouse sulla barra di avanzamento compaiono il tempo esatto e una miniatura: su YouTube dalle anteprime del
suo player, sui file video diretti dal file stesso, negli altri casi solo per le parti già viste (mai con DRM).
Le scorciatoie da tastiera sono elencate nella pagina delle opzioni.

### Opzioni

Dal menu dell'estensione → **Opzioni**:

- finestra popup dedicata oppure modalità teatro nella scheda corrente;
- mostra/nascondi il pulsante sopra i video;
- ricorda l'ultima velocità di riproduzione.

## Come funziona

| File | Ruolo |
| --- | --- |
| `content.js` | Gira in ogni frame. Rileva i video (anche dentro shadow DOM), mostra il pulsante, porta il video nel *top layer* del browser tramite la Popover API così che riempia la finestra ignorando z-index/overflow/transform del sito, e disegna i controlli in uno shadow DOM chiuso. Se il video è in un iframe, i frame genitori espandono l'iframe a tutta finestra. |
| `background.js` | Sposta la scheda in una finestra `popup` (`chrome.windows.create({ tabId })`) e la riporta indietro all'uscita, gestisce lo schermo intero della finestra, l'icona e la scorciatoia. |
| `options.html/js` | Impostazioni salvate in `chrome.storage.sync`. |

Si sposta l'intera scheda invece di copiare il video in una nuova pagina: così continuano a funzionare
stream MSE/HLS/DASH, video protetti da DRM, sessioni di login e la posizione di riproduzione, cose che
un nuovo `<video src>` in un'altra finestra non potrebbe riprodurre.

Le icone dei controlli sono [Material Symbols Rounded](https://github.com/google/material-design-icons) di Google
(Material Design 3), con licenza Apache 2.0.

## Pubblicazione sul Chrome Web Store

1. Aggiorna `version` in `manifest.json` (ogni caricamento richiede una versione più alta).
2. Crea il pacchetto: `powershell -ExecutionPolicy Bypass -File scripts\package.ps1` → `dist/theater-mode-<versione>.zip`.
3. Caricalo dalla [Developer Dashboard](https://chrome.google.com/webstore/devconsole) usando testi, immagini e
   giustificazioni delle autorizzazioni in [store/STORE_LISTING.md](store/STORE_LISTING.md).
   L'informativa privacy è in [PRIVACY.md](PRIVACY.md).

## Limitazioni note

- Chiudere la finestra popup con la **X** chiude anche la scheda: per tornare indietro usa **Esci** / `Esc`.
- Sottotitoli disegnati dal sito come elementi HTML sopra il video (non come tracce `<track>`) restano nascosti.
- Ricaricare la pagina durante la modalità teatro la chiude e riporta la scheda nella finestra di origine.
- Richiede Chrome/Edge 114 o successivi. Non funziona su pagine interne del browser (`chrome://`, Web Store).

## Licenza

Rilasciato con licenza [MIT](LICENSE).
