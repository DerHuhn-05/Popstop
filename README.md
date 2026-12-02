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

## Veröffentlichen (GitHub Pages)

`.github/workflows/deploy.yml` baut die App bei jedem Push und veröffentlicht `dist/`. **Einmalig nötig:** im Repo unter *Settings → Pages → Build and deployment → Source* „GitHub Actions“ wählen. Steht dort „Deploy from a branch“, liefert Pages die Quelldateien aus; `index.html` lädt dann `/src/main.tsx`, das der Browser nicht ausführen kann, und die Seite bleibt leer.

## Freunde, Markierungen, Meldungen (Migration 0004)

- **Suche und Anfragen:** `search_users()` findet nur den Anfang eines Benutzernamens (ab 2 Zeichen, höchstens 20 Treffer, keine Namen oder Städte). Anfragen laufen über `request_friend()`, `respond_friend()`, `cancel_request()` und `end_friendship()`; direkt in die Tabelle schreiben geht nicht. Höchstens 50 offene Anfragen. Hat die andere Seite schon angefragt, entsteht sofort die Freundschaft. Gesperrte sind nicht zu finden und sehen dieselbe Meldung wie bei einem unbekannten Namen.
- **Link „Füg mich hinzu“:** `#add=benutzername` wird beim Start gemerkt (übersteht Konto anlegen und Einführung) und danach als Anfrage angeboten (`src/lib/invite.ts`).
- **Gemeinsame Session:** `tag_friends()` markiert Freunde (nur eigene Session, höchstens 10, bis 24 Std. nach dem Popcorn). Die Markierten sehen eine Anfrage; `respond_tag()` legt bei „Übernehmen“ die Session als Nachtrag für sie an (Ort und Zeit des Originals, ohne Badge für neue Länder, keine Sperre). Freunde sehen nur bestätigte Markierungen.
- **Meldungen:** `report_content()` für Sessions und Kommentare, Prüfbereich nur für Admins (`admin_reports()`, `resolve_report()`). Admins trägst du im SQL Editor ein: `insert into popstop.admins values ('<user-id>');`. „Entfernen“ löscht Kommentare bzw. Fotos, Notiz und Anlass einer Session. **Die Bilddateien selbst bleiben im Storage** und müssen dort von Hand gelöscht werden (SQL löscht nur den Verweis); `admin_reports()` nennt die Pfade.
- **Storage:** zwei private Buckets, `popstop-photos` (Fotos, 2 MB, nur du und deine Freunde) und `popstop-avatars` (Profilbilder, 512 KB, alle mit Popstop-Profil). Pfade: `<user-id>/<session-id>/<datei>` und `<user-id>/avatar.jpg`. Das sind die einzigen Dinge außerhalb von `popstop`: Buckets und Regeln auf `storage.objects` mit Präfix `popstop_`. Hat Tresenschicht eine Storage-Regel ohne `bucket_id`-Bedingung, würde sie auch hier greifen. Prüfen mit `select policyname, qual from pg_policies where schemaname = 'storage';`.
- **Konto löschen:** `delete_my_data()` entfernt alle Popstop-Daten (Likes, Kommentare, Markierungen, Meldungen …) per Kaskade, **nicht** die Dateien im Storage und nicht das Anmeldekonto.
- **Absicherung gegenüber Teil 1:** `are_friends()` verrät nur noch Beziehungen, an denen man selbst beteiligt ist (vorher ließen sich Freundschaften beliebiger Dritter abfragen), und `public_profiles` zeigt nur Nutzern mit Popstop-Profil etwas (vorher auch reinen Tresenschicht-Konten).
- **Bekannte Lücken:** Wer abgelehnt wird, kann sofort wieder anfragen (dagegen hilft Sperren). Benutzernamen lassen sich über die Suche abgrasen, nicht aber über eine Liste. Es gibt keine Begrenzung der Anfragen pro Zeit.

## Mitteilungen (Web Push, Migration 0007)

Es gibt genau drei Anlässe, jeder mit eigenem Schalter in den Einstellungen:

1. **Neue Freundschaftsanfrage:** jemand will dich hinzufügen.
2. **Freund isst Popcorn:** ein Freund hat geploppt.
3. **Erinnerung:** du hast seit mehr als 10 Tagen nicht geploppt. Höchstens einmal in 14 Tagen, an einem zufällig verteilten Tag (fester Wurf je Nutzer und Tag, im Mittel nach etwa 4 Tagen), nie am selben Tag oder am Tag nach einer anderen Mitteilung.

Fertig und getestet: Regel in `src/domain/push.ts` (Tests) und als SQL in `supabase/migrations/0007_popstop_push.sql`
(`reminder_candidates`, `push_targets`, `log_push`, Tabellen `push_subscriptions` und `push_log`; Datenbanktests in `supabase/tests/social.sql`),
Service Worker (`public/sw.js`, zeigt Mitteilungen) und Abo im Browser (`src/lib/push.ts`, braucht `VITE_VAPID_PUBLIC_KEY`).

Noch zu bauen (Server): ein Versand-Job (zum Beispiel Supabase Edge Function mit der Bibliothek `web-push` und dem privaten VAPID-Schlüssel),
der (a) bei neuer Zeile in `popstop.friendships` mit Status `pending` `push_targets('friend_request', absender, empfänger)` abfragt,
(b) bei neuer Zeile in `popstop.sessions` `push_targets('friend_popcorn', nutzer)` abfragt und
(c) einmal täglich (pg_cron) `reminder_candidates()` abfragt. Danach jeweils senden und `log_push(nutzer, art)` aufrufen.
Die Abos legt die App noch nicht in `popstop.push_subscriptions` ab.

## Karte

Die Karte (Sammlung → Karte, Freundesprofil) nutzt keine fremden Kacheln: `public/data/countries.geojson` sind die Ländergrenzen aus Natural Earth 1:50m, vereinfacht auf 221 KB (`node scripts/build-map-data.mjs`). Gesammelte Länder in `butter`, Städte als `ultra`-Punkte, beim Herauszoomen mit Zahl zusammengefasst; Farben folgen hell, dunkel und hohem Kontrast. Gespeichert und gezeigt wird je Stadt nur ihr Mittelpunkt, nie die eigene Position. MapLibre lädt erst, wenn die Karte zu sehen ist.

## Orte importieren

`scripts/import-places.mjs` füllt `popstop.countries` (239 Länder, Natural Earth 1:10m) und `popstop.places` (rund 133.000 Orte ab 1000 Einwohnern aus GeoNames, 98,7 % mit Region, deutsche Namen für große Städte).

```bash
node scripts/import-places.mjs --dry-run
```

```bash
DATABASE_URL='postgresql://…' SUPABASE_CA=pfad/zu/prod-ca-2021.crt node scripts/import-places.mjs
```

- `DATABASE_URL`: Supabase → *Connect* → Session pooler.
- `SUPABASE_CA`: Supabase → *Database → Settings → SSL Configuration* → Zertifikat herunterladen. Die Verbindung wird damit geprüft.
- Läuft in einer Transaktion (bei Fehler ändert sich nichts) und lässt sich wiederholen.
- Regionen: `scripts/data/regions.json`, räumlich zugeordnet (`scripts/build-regions.mjs`), weil gleiche Schlüssel in GeoNames und Natural Earth Verschiedenes meinen (FR.11 = Île-de-France bzw. Aude).

Die App läuft im **Demo-Modus** ohne Backend: Konto, Sessions, Fotos und Einstellungen liegen im lokalen Speicher des Browsers. Ohne Standortfreigabe lässt sich im Demo-Modus ein Ort simulieren.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `design/tokens.json` | Tokens aus dem Design System; `node scripts/build-tokens.mjs` erzeugt `src/styles/tokens.css` |
| `src/domain/` | Regeln (`rules.ts`), 24 Badges (`badges.ts`), Sammlung und Statistik (`stats.ts`), Kontinente und Währungen (`geo.ts`), Auswahllisten (`options.ts`) |
| `src/data/store.ts` | lokaler Speicher für den Demo-Modus, gleiche Schnittstelle wie später Supabase |
| `src/screens/` | Start, Check-in, Sammlung, Freunde/Feed, Badges, Profil, Rechtliches, Onboarding |
| `src/screens/signup/` | Konto anlegen als Wizard in 4 Schritten: **Zugang** (E-Mail, Passwort, Benutzername mit Live-Prüfung) · **Profil** (Vor- und Nachname, Geburtsdatum ab 16, Stadt, Profilbild, drei Zustimmungen) · **Bestätigen** (Code aus der E-Mail) · **Los geht's** (Einführung, Standort). Alle Fehler eines Schritts erscheinen zusammen, der Fokus springt zum ersten. |
| `src/domain/account.ts`, `src/domain/signup.ts` | Prüfregeln für die Registrierung (einzeln und je Wizard-Schritt) |
| `src/legal.ts` | Impressum-Angaben zentral (vor dem Start ausfüllen) |
| `supabase/migrations/` | `0001` Konten, Sessions, Freunde, Nachtrag, Zurücknehmen, „Nein“-Pause, Row Level Security · `0002` PostGIS, Orte, `check_in()` · `0003` Stadt je Session, Einwohnerzahl, bessere Ortswahl, `city_points()` für die Karte · `0004` Freunde finden und anfragen, Sperren, Likes, Reaktionen, Kommentare, Merkliste, Markierungen, Meldungen, Mitteilungseinstellungen, Speicher für Fotos und Profilbilder |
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
2. Im SQL Editor `0001_popstop_schema.sql`, `0002_popstop_places.sql` und `0003_popstop_map.sql` und `0004_popstop_social.sql` nacheinander ausführen, danach die Orte importieren (siehe oben). Beide lassen sich nicht aus Versehen auf Tresenschicht los: Teil 2 nutzt PostGIS dort, wo es schon liegt (z. B. `public`), und installiert es nur, falls es fehlt.
3. Unter Project Settings → API → *Exposed schemas* `popstop` hinzufügen. Ohne das erreicht die App das Schema nicht.
4. In der App `createClient(url, key, { db: { schema: 'popstop' } })` verwenden.

**Was trotzdem gemeinsam bleibt: die Anmeldung (`auth.users`)**
- Dieselbe E-Mail und dasselbe Passwort melden sich in beiden Apps an. Ein Popstop-Konto ist damit technisch auch ein Konto für Tresenschicht.
- Tresenschicht ist ab 18, Popstop ab 16. Prüft Tresenschicht nur die Anmeldung und nicht ein eigenes Profil, könnte sich eine 16-Jährige dort anmelden. Das vor dem Start in Tresenschicht prüfen.
- Hat Tresenschicht einen Trigger auf `auth.users`, legt eine Popstop-Registrierung dort ein Profil an. Prüfen mit `select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;`.
- Einstellungen unter Authentication (E-Mail-Vorlagen, Weiterleitungs-URLs, Passwortregeln, Bestätigungspflicht) gelten für das ganze Projekt.
- „Konto löschen“ in Popstop (`popstop.delete_my_data()`) entfernt nur die Popstop-Daten, nicht das Anmeldekonto.

## Anmeldung mit Supabase (vorbereitet, noch nicht in der Oberfläche)

`src/lib/supabase.ts` und `src/lib/auth.ts` sind die Anbindung für Registrieren, Code-Bestätigung, Anmelden, Passwort zurücksetzen und Profil (`create_profile`, Profilbild). `src/lib/session.ts` klärt nach dem Anmelden, ob schon ein Popstop-Profil existiert (ein Konto aus einer anderen App im selben Projekt hat noch keins). Alles bleibt **aus**, bis diese Build-Variablen gesetzt sind (GitHub: Settings → Secrets and variables → Actions → Variables):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Die Anmeldung ist unter einem eigenen Speicherschlüssel (`popstop-auth`) abgelegt, damit sie nicht mit einer anderen App unter derselben Adresse geteilt wird. Migration `0005` ergänzt die Namensprüfung vor der Anmeldung und sperrt reservierte Namen auch auf dem Server. Was noch fehlt: Anmelden- und „Passwort vergessen“-Bildschirme und der Wizard-Anschluss (bis dahin zeigt der Code-Schritt den Code als Vorschau an).

## Noch offen

- App an Supabase anbinden (die Tabellen und Funktionen stehen, die App nutzt noch lokale Beispieldaten): Supabase-Auth (`signUp` und `verifyOtp` im Wizard; bis dahin zeigt der Code-Schritt den Code als Vorschau an), Anmelden mit bestehendem Konto, Passwort vergessen, Daten über das Schema in `supabase/migrations`, Ortsauflösung serverseitig.
- Web Push (Abo-Tabelle und Versand fehlen noch; die Einstellungen pro Art stehen in `notification_prefs`) und eine Mitteilungsliste in der App.
- Oberfläche für den Prüfbereich (die Funktionen `admin_reports()` und `resolve_report()` stehen, Admins arbeiten bisher im SQL Editor) und für „Freunde markieren“ mit Bestätigung auf der Seite des Absenders (bisher nur als Auswahl im Formular).
- Englische Sprache, Impressum-Angaben, rechtliche Prüfung.
