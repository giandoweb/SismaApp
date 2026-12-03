# Sisma

Webapp di monitoraggio sismico mondiale in tempo reale con copertura globale e filtro per nazioni, selezione della soglia di magnitudo, mappa interattiva multi-livello con animazioni delle onde sismiche, riproduzione temporale e allerte personalizzate per zona e magnitudo.

## Funzionalità principali

- **Copertura mondiale e per nazione**: dati reali in tempo reale da USGS e INGV, filtrabili per tutto il mondo o per singola nazione/regione.
- **Filtro magnitudo**: visualizzazione immediata a partire dalla soglia scelta (es. `2+`, `3+`, `4+` o cursore continuo).
- **Mappa interattiva e animata**: 4 stili senza API key (**Sismica**, **OSM**, **Topo**, **Satellitare**), onde sismiche animate sugli epicentri e riproduzione cronologica temporale.
- **Allerte personalizzate**: creazione di regole per nazione o per raggio geografico selezionabile direttamente sulla mappa, con segnale acustico e notifiche browser.

## Avvio in locale

```bash
npm install
npm run dev
```

## Build di produzione

```bash
npm run build
```

## Pubblicazione su GitHub Pages

1. Carica questo progetto in una nuova repository GitHub (branch `main`).
2. Vai su **Settings → Pages** della repository.
3. In **Build and deployment → Source**, seleziona **GitHub Actions**.
4. Il workflow incluso in `.github/workflows/deploy.yml` compilerà e pubblicherà automaticamente l'app.
