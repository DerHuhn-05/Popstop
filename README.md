# Popstop

Popcorn sammeln, überall auf der Welt. Beim Öffnen fragt Popstop: **„Isst du gerade Popcorn?“** Ein Ja bestimmt den Standort, löst ihn in Stadt, Region und Land auf und legt die Session in deiner Sammlung ab. Vibe, Ort-Art, Geschmack und Note sind freiwillig.

- Anforderungen: [Popstop: Inhalte & Features](https://claude.ai/artifact/Jth5zosX2FNRNFKb7DqUcZ)
- Branding und Design System: [Popstop – Branding](https://claude.ai/artifact/Gd7XWP8TssTi3wA4XFFHeQ)

## Starten

```bash
npm install
npm run dev      # Entwicklung
npm test         # Regeln, Badges, Statistik
npm run build    # PWA nach dist/ (für GitHub Pages)
```

Die App läuft im **Demo-Modus** ohne Backend: Konto, Sessions, Fotos und Einstellungen liegen im lokalen Speicher des Browsers. Ohne Standortfreigabe lässt sich im Demo-Modus ein Ort simulieren.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `design/tokens.json` | Tokens aus dem Design System; `node scripts/build-tokens.mjs` erzeugt `src/styles/tokens.css` |
| `src/domain/` | Regeln (`rules.ts`), 24 Badges (`badges.ts`), Sammlung und Statistik (`stats.ts`), Kontinente und Währungen (`geo.ts`), Auswahllisten (`options.ts`) |
| `src/data/store.ts` | lokaler Speicher für den Demo-Modus, gleiche Schnittstelle wie später Supabase |
| `src/screens/` | Start, Check-in, Sammlung, Freunde/Feed, Badges, Profil, Rechtliches, Onboarding |
| `src/screens/signup/` | Konto anlegen als Wizard: E-Mail, Passwort, Benutzername (Live-Prüfung), Name, Geburtsdatum (ab 16), Stadt, Profilbild, Zustimmung, Code, Einführung, Standort |
| `src/domain/account.ts` | Prüfregeln für die Registrierung |
| `src/legal.ts` | Impressum-Angaben zentral (vor dem Start ausfüllen) |
| `supabase/migrations/` | Schema mit `check_in()`, Nachtrag, Zurücknehmen, „Nein“-Pause und Row Level Security |

## Regeln

| Regel | Wert |
| --- | --- |
| Sperre nach Check-in | 20 Min., auch keine Abfrage während der Bewertung |
| „Nein“ getippt | 2 Std. nicht fragen (Button geht trotzdem) |
| Fehlklick zurücknehmen | 10 Min. |
| GPS-Genauigkeit | höchstens 100 m, ohne Standort kein Check-in |
| Nachtrag | bis 24 Std., Ort aus der Sammlung, keine Badge-Wertung für neue Länder |
| Mindestalter | 16 |

## Noch offen

- Backend anbinden: Supabase-Auth (`signUp` und `verifyOtp` im Wizard; bis dahin zeigt der Code-Schritt den Code als Vorschau an), Anmelden mit bestehendem Konto, Passwort vergessen, Daten über das Schema in `supabase/migrations`, Ortsauflösung serverseitig.
- Karte mit MapLibre im Popstop-Skin (Länder in `butter-soft`, Städte als `ultra`-Punkte), Freundeskarte.
- Web Push, Freundschaftsanfragen per Suche, gemeinsame Session, Prüfbereich für Admins.
- Englische Sprache, Impressum-Angaben, rechtliche Prüfung.
