// Rechtliche Seiten. Kein Ersatz für Rechtsberatung: vor dem Start prüfen lassen.
import { LEGAL } from '../legal';

export type LegalPage = 'imprint' | 'privacy-policy' | 'terms';

export function Legal({ page }: { page: LegalPage }) {
  if (page === 'imprint')
    return (
      <article className="legal stack-3">
        <h2 className="t-title-2">Impressum</h2>
        <p className="t-footnote muted">Angaben gemäß § 5 Digitale-Dienste-Gesetz (DDG)</p>
        <p className="t-body">
          {LEGAL.operator}
          <br />
          {LEGAL.street}
          <br />
          {LEGAL.city}
          <br />
          E-Mail: {LEGAL.email}
        </p>
        <p className="t-body">
          <strong>Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV:</strong>
          <br />
          {LEGAL.responsible}
        </p>
        <p className="t-footnote muted">Popstop ist ein privates, nicht kommerzielles Projekt für einen Freundeskreis. Ländergrenzen: Natural Earth; Ortsdaten © OpenStreetMap-Mitwirkende.</p>
        <p className="t-footnote muted">English: The German version of this page is legally binding.</p>
      </article>
    );
  if (page === 'terms')
    return (
      <article className="legal stack-3">
        <h2 className="t-title-2">Nutzungsbedingungen und Community-Regeln</h2>
        <ul className="t-body">
          <li>Fotos nur von dir oder mit Einverständnis aller, die darauf zu sehen sind.</li>
          <li>Keine Beleidigungen, Hetze oder Werbung in Kommentaren.</li>
          <li>Gemeldete Inhalte prüfen wir und entfernen sie, wenn sie gegen diese Regeln verstoßen.</li>
          <li>Wer wiederholt gegen die Regeln verstößt, wird gesperrt.</li>
        </ul>
        <p className="t-footnote muted">English: The German version of this page is legally binding.</p>
      </article>
    );
  return (
    <article className="legal stack-3">
      <h2 className="t-title-2">Datenschutz</h2>
      <p className="t-footnote muted">
        Stand: {LEGAL.privacyDate} · Verantwortlich: {LEGAL.operator}
      </p>
      <table className="legal-table t-subhead">
        <thead>
          <tr>
            <th>Daten</th>
            <th>Wofür</th>
            <th>Rechtsgrundlage</th>
            <th>Wie lange</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td data-label="Daten">Konto: E-Mail-Adresse, Passwort (nur als Hash), Benutzername</td>
            <td data-label="Wofür">Anmelden, Konto verwalten; die E-Mail-Adresse sieht kein anderer Nutzer</td>
            <td data-label="Rechtsgrundlage">Nutzungsvertrag</td>
            <td data-label="Wie lange">Popstop-Daten bis du das Konto löschst. Die Anmeldung (E-Mail, Passwort) ist mit einer anderen App des Betreibers geteilt und bleibt dabei bestehen; auf Anfrage per E-Mail löschen wir sie ganz. Nicht abgeschlossene Registrierungen werden nach 2 Tagen gelöscht</td>
          </tr>
          <tr>
            <td data-label="Daten">Profil: Vorname, Nachname (optional), Stadt, Profilbild (optional)</td>
            <td data-label="Wofür">Freunde finden und erkennen, nur für Nutzer mit Popstop-Profil bzw. Freunde sichtbar</td>
            <td data-label="Rechtsgrundlage">Nutzungsvertrag</td>
            <td data-label="Wie lange">bis du sie änderst oder das Konto löschst</td>
          </tr>
          <tr>
            <td data-label="Daten">Standort (nur während der Nutzung)</td>
            <td data-label="Wofür">Stadt, Region und Land bestimmen; die genaue Position wird danach verworfen</td>
            <td data-label="Rechtsgrundlage">Nutzungsvertrag</td>
            <td data-label="Wie lange">gespeichert nur Land, Region, Stadt, Zeitpunkt, Genauigkeit, bis du sie löschst</td>
          </tr>
          <tr>
            <td data-label="Daten">Foto (eines je Plopp-Moment)</td>
            <td data-label="Wofür">Plopp-Momente zeigen, nur für deine Freunde; wir lesen nur das Bild, das du auswählst, nicht deine Galerie; beim Nachtragen kann daraus die Aufnahmezeit übernommen werden (im Browser gelesen, nicht gespeichert)</td>
            <td data-label="Rechtsgrundlage">Nutzungsvertrag</td>
            <td data-label="Wie lange">bis du es oder den Plopp-Moment löschst; verkleinert, ohne Aufnahmeort</td>
          </tr>
          <tr>
            <td data-label="Daten">Bewertungen, Preis, Notiz und weitere Angaben zum Plopp</td>
            <td data-label="Wofür">Statistik und Feed, nur für Freunde sichtbar</td>
            <td data-label="Rechtsgrundlage">freiwillige Angabe, Nutzungsvertrag</td>
            <td data-label="Wie lange">bis du sie löschst</td>
          </tr>
          <tr>
            <td data-label="Daten">Freunde, Anfragen, Sperren, Likes, Kommentare, Meldungen</td>
            <td data-label="Wofür">Soziale Funktionen; Kommentare und Likes sind für Freunde des Autors sichtbar; Meldungen sieht nur das Betreuerteam</td>
            <td data-label="Rechtsgrundlage">Nutzungsvertrag, berechtigtes Interesse (Missbrauchsschutz)</td>
            <td data-label="Wie lange">bis du sie löschst bzw. bis zur Kontolöschung</td>
          </tr>
          <tr>
            <td data-label="Daten">Push-Mitteilungen (Abo-Adresse deines Geräts)</td>
            <td data-label="Wofür">Freundschaftsanfrage, Freund hat Popcorn gegessen, Erinnerung nach über 10 Tagen</td>
            <td data-label="Rechtsgrundlage">Einwilligung, jederzeit widerrufbar</td>
            <td data-label="Wie lange">bis zum Widerruf oder zur Kontolöschung</td>
          </tr>
          <tr>
            <td data-label="Daten">IP-Adresse bei der Registrierung</td>
            <td data-label="Wofür">Schutz vor Missbrauch (höchstens 5 Registrierungen pro Stunde); nur im Arbeitsspeicher, nicht gespeichert</td>
            <td data-label="Rechtsgrundlage">berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO)</td>
            <td data-label="Wie lange">wenige Stunden, danach verworfen</td>
          </tr>
          <tr>
            <td data-label="Daten">Lokaler Speicher im Browser (Anmeldung, Einstellungen, Tutorial-Stand, Foto-Zwischenspeicher)</td>
            <td data-label="Wofür">Betrieb der App, Offline-Nutzung</td>
            <td data-label="Rechtsgrundlage">unbedingt erforderlich (§ 25 Abs. 2 TDDDG)</td>
            <td data-label="Wie lange">bis zum Abmelden bzw. bis du die Browserdaten löschst</td>
          </tr>
        </tbody>
      </table>
      <p className="t-body">
        Ortsauflösung: Die Position geht an Photon (komoot) und wird dort mit Ländergrenzen und Städten verglichen; dabei werden IP-Adresse und Position
        übertragen. Weitere Empfänger: Supabase (Datenbank, Anmeldung und Foto-Speicher, Auftragsverarbeiter), GitHub Pages (Hosting; dort fallen übliche Server-Protokolle mit IP-Adresse an) und die Push-Dienste von Apple, Google und Mozilla (nur wenn du Mitteilungen erlaubst). Schriften und Kartengrenzen laden aus der App selbst, es gibt keine Werbung und kein Tracking. Ländergrenzen: Natural Earth; Ortsdaten © OpenStreetMap-Mitwirkende (über Photon).
      </p>
      <p className="t-body">
        Deine Rechte: Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch und Datenübertragbarkeit (in der App unter „Daten exportieren“).
        Beschwerden an: {LEGAL.supervisory}.
      </p>
      <p className="t-footnote muted">English: The German version of this page is legally binding.</p>
    </article>
  );
}
