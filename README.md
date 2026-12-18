# Popstop

Popcorn sammeln, überall auf der Welt. Auf der Startseite hält man das Maiskorn 0,9 Sekunden gedrückt, bis es zu Popcorn ploppt. Das bestimmt den Standort, löst ihn in Stadt, Region und Land auf und legt die Session in deiner Sammlung ab. Vibe, Ort-Art, Geschmack und Note sind freiwillig.

- Anforderungen: [Popstop: Inhalte & Features](https://claude.ai/artifact/Jth5zosX2FNRNFKb7DqUcZ)
- Branding und Design System: [Popstop – Branding](https://claude.ai/artifact/Gd7XWP8TssTi3wA4XFFHeQ)

## Starten

```bash
npm install
npm run dev      # Entwicklung
npm run build    # PWA nach dist/ (für GitHub Pages)
```

## Veröffentlichen (GitHub Pages)

`.github/workflows/deploy.yml` baut die App bei jedem Push und veröffentlicht `dist/`. **Einmalig nötig:** im Repo unter *Settings → Pages → Build and deployment → Source* „GitHub Actions“ wählen. Steht dort „Deploy from a branch“, liefert Pages die Quelldateien aus; `index.html` lädt dann `/src/main.tsx`, das der Browser nicht ausführen kann, und die Seite bleibt leer.

## Freunde, Likes, Kommentare, Meldungen (Migration 0004)

**Entfernt in 0009:** Reaktionen, Markierungen (`session_tags`, `tag_friends`, `respond_tag`) und die Wunschliste. „Wer war dabei?“ bleibt als einfache Angabe in den Details, ohne Bestätigung.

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
3. **Erinnerung:** du hast seit mehr als 10 Tagen nicht geploppt. Danach alle 10 Tage wieder, solange kein Plopp kommt, jedes Mal mit einem zufälligen Spruch (Liste in der Edge Function). Nie am selben Tag oder am Tag nach einer anderen Mitteilung (Migration 0013).

Fertig: Regel in `src/domain/push.ts` und als SQL in `supabase/migrations/0007_popstop_push.sql`
(`reminder_candidates`, `push_targets`, `log_push`, Tabellen `push_subscriptions` und `push_log`),
Service Worker (`public/sw.js`, zeigt Mitteilungen) und Abo im Browser (`src/lib/push.ts`, braucht `VITE_VAPID_PUBLIC_KEY`).

Der Versand-Job liegt in `supabase/functions/popstop-send-push/index.ts` (Supabase Edge Function mit `web-push`). **Er ist geschrieben, aber noch nicht ausgeführt oder getestet**, weil hier weder Deno noch ein Supabase-Projekt zur Verfügung stand.

**Was du einrichten musst**
1. Schlüsselpaar erzeugen: `npx web-push generate-vapid-keys`.
2. GitHub-Variable `VITE_VAPID_PUBLIC_KEY` = öffentlicher Schlüssel (kommt in den Build).
3. Supabase-Secrets setzen (der private Schlüssel nie in GitHub oder in die App):
   `supabase secrets set POPSTOP_VAPID_PUBLIC_KEY=… POPSTOP_VAPID_PRIVATE_KEY=… POPSTOP_VAPID_SUBJECT=mailto:du@example.de POPSTOP_PUSH_SECRET=<lange Zufallszeichenfolge>` (die Namen tragen absichtlich das Präfix `POPSTOP_`, damit bestehende Secrets von Tresenschicht nicht überschrieben werden)
4. Funktion bereitstellen: `supabase functions deploy popstop-send-push --no-verify-jwt`
5. Zwei Database Webhooks (Dashboard → Database → Webhooks), Typ „Supabase Edge Functions“ oder HTTP-Request an `https://<projekt>.supabase.co/functions/v1/popstop-send-push` mit Kopfzeile `x-push-secret: <POPSTOP_PUSH_SECRET>`:
   Tabelle `popstop.friendships`, Ereignis INSERT, und Tabelle `popstop.sessions`, Ereignis INSERT.
6. Die tägliche Erinnerung (Erweiterungen `pg_cron` und `pg_net` einschalten), im SQL Editor:
   ```sql
   select cron.schedule('popstop-erinnerung', '0 17 * * *', $$
     select net.http_post(
       url := 'https://<projekt>.supabase.co/functions/v1/popstop-send-push',
       headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', '<POPSTOP_PUSH_SECRET>'),
       body := '{"kind":"reminders"}'::jsonb) $$);
   ```
7. Test: In der App angemeldet unter Einstellungen → Berechtigungen → Benachrichtigungen erlauben, dann mit einem zweiten Konto eine Freundschaftsanfrage schicken.

Die Abos und die drei Schalter speichert die App beim Server, sobald man angemeldet ist.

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
2. Im SQL Editor `0001_popstop_schema.sql`, `0002_popstop_places.sql` und `0003_popstop_map.sql` und `0004_popstop_social.sql`, `0005_popstop_signup.sql`, `0006_popstop_no_age.sql`, `0007_popstop_push.sql`, `0008_popstop_sync.sql`, `0009_popstop_social_cleanup.sql`, `0010_popstop_photo_space.sql`, `0011_popstop_orphans.sql`, `0012_popstop_hardening.sql`, `0013_popstop_reminder_10d.sql` und `0014_popstop_sync_all.sql` nacheinander ausführen, danach die Orte importieren (siehe oben). Beide lassen sich nicht aus Versehen auf Tresenschicht los: Teil 2 nutzt PostGIS dort, wo es schon liegt (z. B. `public`), und installiert es nur, falls es fehlt.
3. Unter Project Settings → API → *Exposed schemas* `popstop` hinzufügen. Ohne das erreicht die App das Schema nicht.
4. In der App `createClient(url, key, { db: { schema: 'popstop' } })` verwenden.

**Was trotzdem gemeinsam bleibt: die Anmeldung (`auth.users`)**
- Dieselbe E-Mail und dasselbe Passwort melden sich in beiden Apps an. Ein Popstop-Konto ist damit technisch auch ein Konto für Tresenschicht.
- Tresenschicht ist ab 18, Popstop hat kein Mindestalter. Prüft Tresenschicht nur die Anmeldung und nicht ein eigenes Profil, könnte sich ein jüngerer Popstop-Nutzer dort anmelden. Das vor dem Start in Tresenschicht prüfen.
- Hat Tresenschicht einen Trigger auf `auth.users`, legt eine Popstop-Registrierung dort ein Profil an. Prüfen mit `select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;`.
- Einstellungen unter Authentication (E-Mail-Vorlagen, Weiterleitungs-URLs, Passwortregeln, Bestätigungspflicht) gelten für das ganze Projekt.
- „Konto löschen“ in Popstop entfernt zuerst alle Foto- und Profilbild-Dateien des Kontos aus dem Speicher (`deleteMyFiles`), dann die Popstop-Daten (`popstop.delete_my_data()`), nicht das Anmeldekonto. Schlägt das Löschen der Dateien fehl, bleibt alles stehen.

## Anmeldung mit Supabase

Die Oberfläche ist angeschlossen. Sobald die zwei Build-Variablen gesetzt sind, zeigt die Startseite „Anmelden“, der Konto-Assistent legt echte Konten an
(E-Mail-Code per Supabase, Profil über `create_profile`, Profilbild in den Bucket `popstop-avatars`) und beim Öffnen der App wird die gespeicherte Sitzung wiederhergestellt.
Ohne die Variablen läuft die App wie bisher als lokale Vorschau.

**Was du einrichten musst**
1. In GitHub unter Settings → Secrets and variables → Actions → *Variables*: `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` (anon, nie `service_role`).
2. In Supabase unter Authentication → URL Configuration: *Site URL* und *Redirect URLs* auf die GitHub-Pages-Adresse der App setzen.
3. **Bestätigungs-Code, ja oder nein?** Die App kommt mit beidem zurecht. Schaltest du unter Authentication → Sign In / Providers → Email die Option *Confirm email* **aus**, legt die Registrierung das Konto sofort an, und der Code-Schritt entfällt (4 statt 5 Schritte). Die Einstellung gilt für das ganze Projekt, also auch für Tresenschicht. Ohne Bestätigung kann man sich mit einer fremden oder falsch getippten Adresse anmelden, und „Passwort vergessen“ erreicht dann nicht die richtige Person. Bleibt die Bestätigung an, müssen die Vorlagen „Confirm signup“ und „Reset password“ den Code (`{{ .Token }}`) enthalten, und *Email OTP Length* muss 6 sein.
4. Für echten Mailversand einen eigenen SMTP-Anbieter eintragen (Authentication → SMTP). Der eingebaute Versand ist stark begrenzt.

**Konto ohne Bestätigung, ohne die Projekteinstellung zu ändern (Edge Function `popstop-signup`):** *Confirm email* bleibt an, damit sich für Tresenschicht nichts ändert. Popstop legt Konten über `supabase/functions/popstop-signup/index.ts` schon als bestätigt an und meldet danach an: kein Code, keine Mail. Bereitstellen: Dashboard, Edge Functions, *Deploy a new function*, Name `popstop-signup`, Code einfügen, *Verify JWT* aus. **Achtung:** Im Editor angelegte Funktionen bekommen in der Adresse einen eigenen Kurznamen (hier `clever-service`, im Code als Standard eingetragen). Die Adresse (Kopier-Symbol in der Liste der Edge Functions) kommt in die GitHub-Variable `VITE_SIGNUP_FUNCTION` (ganze Adresse oder nur der Kurzname). Optional das Secret `POPSTOP_ALLOWED_ORIGINS` (Standard: die GitHub-Pages-Adresse). Ist die Funktion nicht bereitgestellt, meldet die App „Das Anlegen eines Kontos ist noch nicht eingerichtet“. Es gibt keinen Code-Schritt mehr. **Risiko:** Jeder kann so ein bestätigtes Konto mit beliebiger Adresse anlegen, auch für Tresenschicht (geteilte Anmeldung). Das eingebaute Limit ist nur ein Notbehelf, für den Dauerbetrieb ein Captcha davorsetzen.

**Fehler „Database error saving new user“ beim Registrieren:** Ein Trigger auf `auth.users` (meist aus Tresenschicht, zum Beispiel `handle_new_user`) schlägt fehl, weil er ein Profil mit Pflichtfeldern anlegen will, die Popstop nicht mitschickt. Popstop schickt bei der Registrierung `app: 'popstop'` in den Metadaten mit (`raw_user_meta_data`). Der Trigger muss dann überspringen, zum Beispiel am Anfang seiner Funktion: `if new.raw_user_meta_data ->> 'app' = 'popstop' then return new; end if;`. Den Trigger findest du mit `select tgname, pg_get_functiondef(tgfoid) from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;`.

**Datenabgleich (Migrationen 0008 und 0009, `src/lib/sync.ts`):** Bei echten Konten werden Plopp-Momente (anlegen, Nachtrag, Details, löschen, zurücknehmen), die „Nein“-Pause, Freunde, Anfragen, Sperren, **Likes, Kommentare und Fotos** mit der Datenbank abgeglichen. Die App schreibt zuerst lokal und schickt die Änderung der Reihe nach zum Server, danach lädt sie Feed, Freunde, Likes und Kommentare neu (`feed()`, `friend_overview()`, `social()`). Der Ort wird auf dem Gerät aufgelöst, der Server bekommt nur Land, Region, Stadt und den Stadtmittelpunkt, nie die eigene Position. **Fotos:** Beim Aufnehmen werden sie auf höchstens 1280 px (lange Seite) verkleinert und als JPEG mit Qualität 0,82 gespeichert (meist unter 300 KB, EXIF mit Aufnahmeort entfällt). Daneben liegt ein Vorschaubild `…_s.jpg` (720 px, 30 bis 60 KB), das Feed und Listen laden; ein Tipp öffnet das große Foto. Ältere Fotos ohne Vorschau zeigen das große. Dateien tragen einen Cache-Header von einem Jahr, die Adressen bleiben bis zum Ablauf in der Sitzung erhalten, damit der Browser nichts doppelt lädt. **Speicherwarnung (0010):** `photo_capacity()` meldet den freien Platz; bei höchstens 50 freien Fotos erscheint ein Hinweis, bei 0 sind Kamera und Album gesperrt. Das Limit steht in `popstop.app_config` (`photo_quota_mb`, Standard 900) und wird bei Bedarf so erhöht: `update popstop.app_config set value='90000' where key='photo_quota_mb';`. Sie liegen als Datei im privaten Bucket `popstop-photos` (Ordner: eigene ID, Session, Foto), in der Datenbank steht nur der Pfad. Eigene und Fotos von Freunden werden über zeitlich begrenzte Adressen geladen. Ein ZIP würde bei JPEG nichts sparen, weil das Format schon komprimiert ist.

## Noch offen

- **Mitteilungen testen:** Der Versand-Job (`popstop-send-push`) ist noch nie gelaufen. Eine Mitteilungsliste in der App fehlt.
- **Fotos:** Für schnelle Feeds wären kleine Vorschaubilder (zum Beispiel 400 px) neben dem großen Foto sinnvoll.
- Oberfläche für den Prüfbereich (die Funktionen `admin_reports()` und `resolve_report()` stehen, Admins arbeiten bisher im SQL Editor). „Beitrag melden“ in der App ist noch nicht mit `report_content()` verbunden.
- Englische Sprache, Impressum-Angaben, rechtliche Prüfung (ohne Mindestalter: Einwilligung der Eltern bei Kindern unter 16 nach DSGVO klären).


## Schutz vor Bots

- **Captcha ohne Fremdanbieter (Proof of Work):** Die Edge Function liefert per GET eine signierte Rechenaufgabe, das Gerät löst sie im Hintergrund (1 bis 3 s, während man tippt), beim Anlegen geht die Lösung mit. Jede Aufgabe gilt 10 Minuten und einmal. Einschalten: in Supabase bei der Funktion das Secret `POPSTOP_CAPTCHA_SECRET` setzen (beliebiger langer Zufallstext). Ohne Secret gibt es kein Captcha. Es bremst Massenanmeldungen, erkennt aber keine Menschen.
- **Wegwerf-Adressen:** Liste in `src/domain/disposable.ts` (Hinweis im Formular) und in `supabase/functions/popstop-signup/index.ts` (wird wirklich durchgesetzt). Die Funktion danach neu deployen.
- **Kleine Hürden:** verstecktes Feld (Honeypot), Mindestzeit von 2,5 s im Formular, 5 Konten je Aufrufer und Stunde, Suche nach Benutzernamen erst ab 3 Zeichen.
- **Aufräumen (0011):** `popstop.cleanup_orphans()` löscht Popstop-Konten ohne Profil, die älter als 2 Tage sind. Läuft täglich per pg_cron, sofern die Erweiterung aktiv ist, sonst von Hand: `select popstop.cleanup_orphans();`.

## Popi erklärt (Tutorial)

**Popi**, das Popcorn-Maskottchen (dasselbe Wesen wie bei leeren Listen), erklärt jeden Bereich beim **ersten Besuch**: Start, Plopp-Formular, Sammlung, Freunde, Badges, Profil. Pro Bereich gibt es ein bis drei kurze Sprechblasen (Schrift ab 19 px). Der Rest des Bildschirms wird dunkel, nur das Erklärte bleibt hell und antippbar. Die Texte stehen in `src/lib/tour.ts`, die Oberfläche in `src/components/Tour.tsx`.

- **Einklappen** (Pfeil in der Blase) macht daraus ein kleines Popi-Symbol, ein Tipp klappt es wieder auf (auch Esc).
- **Überspringen** gibt es immer, auch eingeklappt; es beendet alle Erklärungen.
- „Schon gesehen“ gilt je Bereich und Konto: im Browser (`popstop:tour:<id>`) und bei echten Konten in den Konto-Metadaten (`popstop_tour`), damit nichts auf einem zweiten Gerät noch mal kommt.
- Wer ploppt, hat die Start-Erklärung erledigt; das Formular wird beim ersten Mal erklärt.
- Noch mal sehen: Profil → Einstellungen → Hilfe und Kontakt → „Erklärungen zurücksetzen“, oder in der leeren Freundesliste „Popi erklärt dir, wie Freunde funktionieren“.

## Bewertung im Plopp-Formular

- **Pflicht** (mit schwarzem „Pflicht“-Schild): **Foto** (entfällt, solange der Foto-Speicher voll ist) und **Gesamtnote** (1 bis 5). Tippt man „Fertig“ ohne sie, wird nichts gespeichert; die fehlenden Felder werden rot gemeldet und die Seite springt dorthin. Gilt nur für neue Plopps; das Nachtragen und das Bearbeiten alter Plopps verlangen nichts. Festgelegt in `missingRequired()` (`src/domain/options.ts`).
- **Optional** (alles andere, in fünf Zeilen zum Aufklappen): Ort und Stimmung, Geschmack und Portion, Detailbewertung, Preis und Anlass, Wer war dabei und Notiz.
- **Weniger Einzel-Elemente:** Statt Chip-Wänden und 25 Punkten gibt es Auswahlfelder (Ort, Geschmack, Portion, Herkunft, Blindgänger) und Regler von 1 bis 5 mit Beschriftung an beiden Enden (Detailbewertungen).
- **Neu:** Regler „Süß oder salzig?“ (`sweetSalty`) und „Würdest du es noch mal essen?“ (`again`: Ja, Vielleicht, Nein). Beides liegt wie die übrigen Angaben im JSON `details`, es ist keine Migration nötig.

## Sicherheit (Stand der Prüfung)

- Datenbank: Row Level Security auf allen Tabellen, `security definer`-Funktionen mit festem `search_path`, Funktionsrechte nur für Angemeldete, Foto-Speicher nur im eigenen Ordner, Längenlimits für Notiz, Kommentare und Fotos pro Plopp.
- Browser: Inhaltsrichtlinie (CSP) per Meta-Tag in `index.html` (Skripte nur von der eigenen Seite, Verbindungen nur zu Supabase und dem Ortsdienst). Kommt eine neue externe Adresse dazu, muss sie dort eingetragen werden.
- Abhängigkeiten: `npm audit --omit=dev` ohne Funde (maplibre-gl 5.24.2).
- Absicherung (0012): Details je Plopp höchstens 16 KB, höchstens 30 Kommentare und 150 Likes je Person in 10 Minuten, Nachträge brauchen 20 Minuten Abstand zu anderen Plopps, die alte Nachtrag-Funktion ist gesperrt, das Aufräumen löscht nur Konten, die sich nach der Registrierung nie wieder angemeldet haben.
- Bekannte Grenzen: Der Ort wird auf dem Gerät aufgelöst, wer die API direkt anspricht, kann also einen falschen Ort angeben (betrifft nur die eigene Sammlung). Ohne E-Mail-Bestätigung kann jemand mit einer fremden E-Mail-Adresse ein Konto anlegen.

## Ladezeit und Datenverkehr

- Service Worker: gehashte Dateien (`assets/`), Kartendaten und Icons kommen aus dem Cache, nur `index.html` lädt bei jedem Start neu.
- Abgleich: ein Aufruf `sync_all` (Migration 0014) statt vier; beim Zurückkehren in die App höchstens alle 20 Sekunden.
- Fotos: Adressen werden gebündelt geholt (ein Aufruf für alle Bilder eines Moments) und 2 Tage lang gleich gehalten, damit der Browser die Bilder aus seinem Cache nimmt.
- Profilbild wird nur neu geladen, wenn es sich geändert hat.
