# Scheda Chrome Web Store — testi da copiare

Tutti i campi della Developer Dashboard (https://chrome.google.com/webstore/devconsole), nell'ordine in cui compaiono.

## Pacchetto

Carica `dist/theater-mode-<versione>.zip`, creato con:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\package.ps1
```

## Scheda dello Store

**Nome** (dal manifest): Theater Mode Universale

**Riepilogo** (dal manifest, max 132 caratteri):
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
**Lingua:** Italiano

**Immagini:**
- Icona: `icons/icon128.png`
- Screenshot (1280×800): `store/screenshot-1-pulsante.png`, `store/screenshot-2-velocita.png`, `store/screenshot-3-teatro.png`
- Riquadro promozionale piccolo (440×280): `store/promo-tile-440x280.png`

## Privacy

**Descrizione dello scopo unico:**

```
Mostrare qualsiasi video di una pagina web in modalità teatro: il video riempie una finestra dedicata ridimensionabile, con controlli di riproduzione e velocità.
```

**Giustificazione delle autorizzazioni:**

| Autorizzazione | Giustificazione |
| --- | --- |
| `storage` | Salva le preferenze dell'utente (finestra popup, pulsante sui video, ricorda velocità) e l'ultima velocità di riproduzione scelta. |
| `scripting` | Quando l'utente clicca l'icona o usa la scorciatoia, interroga i frame della scheda attiva per trovare il video più grande su cui attivare la modalità teatro, e all'installazione inserisce lo script nelle schede già aperte. |
| Autorizzazione host (`<all_urls>`) | L'estensione deve funzionare su qualsiasi sito che contiene un video: lo script di contenuto individua gli elementi video, mostra il pulsante "Theater" e visualizza il video a tutta finestra con i controlli. Il contenuto delle pagine non viene letto per altri scopi né trasmesso. |

**Utilizzo di codice remoto:** No, non utilizzo codice remoto.

**Utilizzo dei dati:** non selezionare nessuna categoria di dati (l'estensione non raccoglie dati) e spuntare le tre
certificazioni (nessuna vendita a terzi, nessun uso non correlato allo scopo unico, nessun uso per affidabilità
creditizia).

**URL delle norme sulla privacy:** link al file `PRIVACY.md` del repository GitLab (il repository, o almeno quel file,
deve essere pubblico).

## Distribuzione

**Visibilità:** Pubblica (oppure "Non in elenco" per un primo test con un link privato).
**Regioni:** Tutte.
