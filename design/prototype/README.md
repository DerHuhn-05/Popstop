# Popstop: Klickprototyp

Exportierte Dateien des interaktiven Prototyps (Claude-Design-Artefakt, mobil, 390 px breit).
Quelle der Wahrheit ist das Artefakt: https://claude.ai/artifact/1fCvRNFq3hB8PqpBUq13zo

- `*.dc.html`: ein Bildschirm pro Datei (Start, Konto anlegen in 5 Schritten, Startseite mit Feed,
  Plopp-Frage und Plopp-Details, Sammlung, Statistik, Freunde, Profil, Einstellungen, Badges)
- `TabBar.dc.html`, `Chip.dc.html`: wiederverwendete Bausteine
- `canvas.json`: Anordnung der Bildschirme auf der Leinwand
- `ds/popstop/tokens.json`: Design-Tokens des Prototyps

Die Seiten laden `support.js` der Artefakt-Laufzeit (nicht im Repo). Zum Ansehen und Bearbeiten das
Artefakt öffnen. Die Begriffe sind im Prototyp bereits „Plopp“ und „Plopp-Moment“. Die App unter `src/`
nutzt noch „Check-in“ und „Session“.
