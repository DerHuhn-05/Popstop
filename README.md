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
| `supabase/migrations/` | `0001` Konten, Sessions, Freunde, Nachtrag, Zurücknehmen, „Nein“-Pause, Row Level Security · `0002` Ortsauflösung mit PostGIS und `check_in()` |
| `supabase/tests/` | Test der Migration in einer nachgebauten Supabase-Umgebung mit vorhandener Tresenschicht (`run.sh`) |

## Regeln

| Regel | Wert |
| --- | --- |
| Sperre nach Check-in | 20 Min., auch keine Abfrage während der Bewertung |
| „Nein“ getippt | 2 Std. nicht fragen (Button geht trotzdem) |
| Fehlklick zurücknehmen | 10 Min. |
| GPS-Genauigkeit | höchstens 100 m, ohne Standort kein Check-in |
| Nachtrag | bis 24 Std., Ort aus der Sammlung, keine Badge-Wertung für neue Länder |
| Mindestalter | 16 |

## Datenbank im selben Supabase-Projekt wie Tresenschicht

Popstop legt alles ins eigene Schema `popstop` und ändert nichts in `public`, wo Tresenschicht liegt: keine gemeinsamen Tabellen, keine Fremdschlüssel in beide Richtungen, kein Trigger auf `auth.users`. `create schema popstop` hat kein `if not exists`, ein zweiter Lauf bricht also ab, statt etwas zu überschreiben. `supabase/tests/run.sh` prüft das gegen eine nachgebaute Umgebung (Tabellen mit gleichen Namen, Daten, Rechte und Funktionen in `public` bleiben bitgleich).

**Einrichten**
1. Vorher eine Sicherung ziehen (Dashboard → Database → Backups oder `pg_dump`).
2. Im SQL Editor `0001_popstop_schema.sql` ausführen, danach `0002_popstop_places.sql`. Beide lassen sich nicht aus Versehen auf Tresenschicht los: Teil 2 nutzt PostGIS dort, wo es schon liegt (z. B. `public`), und installiert es nur, falls es fehlt.
3. Unter Project Settings → API → *Exposed schemas* `popstop` hinzufügen. Ohne das erreicht die App das Schema nicht.
4. In der App `createClient(url, key, { db: { schema: 'popstop' } })` verwenden.

**Was trotzdem gemeinsam bleibt: die Anmeldung (`auth.users`)**
- Dieselbe E-Mail und dasselbe Passwort melden sich in beiden Apps an. Ein Popstop-Konto ist damit technisch auch ein Konto für Tresenschicht.
- Tresenschicht ist ab 18, Popstop ab 16. Prüft Tresenschicht nur die Anmeldung und nicht ein eigenes Profil, könnte sich eine 16-Jährige dort anmelden. Das vor dem Start in Tresenschicht prüfen.
- Hat Tresenschicht einen Trigger auf `auth.users`, legt eine Popstop-Registrierung dort ein Profil an. Prüfen mit `select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;`.
- Einstellungen unter Authentication (E-Mail-Vorlagen, Weiterleitungs-URLs, Passwortregeln, Bestätigungspflicht) gelten für das ganze Projekt.
- „Konto löschen“ in Popstop (`popstop.delete_my_data()`) entfernt nur die Popstop-Daten, nicht das Anmeldekonto.

## Noch offen

- Backend anbinden: Supabase-Auth (`signUp` und `verifyOtp` im Wizard; bis dahin zeigt der Code-Schritt den Code als Vorschau an), Anmelden mit bestehendem Konto, Passwort vergessen, Daten über das Schema in `supabase/migrations`, Ortsauflösung serverseitig.
- Karte mit MapLibre im Popstop-Skin (Länder in `butter-soft`, Städte als `ultra`-Punkte), Freundeskarte.
- Web Push, Freundschaftsanfragen per Suche, gemeinsame Session, Prüfbereich für Admins.
- Englische Sprache, Impressum-Angaben, rechtliche Prüfung.
