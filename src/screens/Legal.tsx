// Rechtliche Seiten. Kein Ersatz für Rechtsberatung: vor dem Start prüfen lassen.
import { LEGAL } from '../legal';

export type LegalPage = 'imprint' | 'privacy-policy' | 'terms';

export function Legal({ page }: { page: LegalPage }) {
  if (page === 'imprint')
    return (
      <article className="legal stack-3">
        <h2 className="t-title-2">Impressum</h2>
        <p className="t-footnote muted">Angaben nach § 5 DDG</p>
        <p className="t-body">
          {LEGAL.operator}
          <br />
          {LEGAL.street}
          <br />
          {LEGAL.city}
          <br />
          E-Mail: {LEGAL.email}
        </p>
        <p className="t-body">Verantwortlich nach § 18 Abs. 2 MStV: {LEGAL.responsible}</p>
        <p className="t-footnote muted">English: The German version of this page is legally binding.</p>
      </article>
    );
  if (page === 'terms')
    return (
      <article className="legal stack-3">
        <h2 className="t-title-2">Nutzungsbedingungen und Community-Regeln</h2>
        <ul className="t-body">
          <li>Popstop ist ab 16 Jahren.</li>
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
            <td>Standort (nur während der Nutzung)</td>
            <td>Stadt, Region und Land bestimmen; Position wird danach verworfen</td>
            <td>Nutzungsvertrag</td>
            <td>gespeichert nur Land, Region, Stadt, Zeitpunkt, Genauigkeit, bis du sie löschst</td>
          </tr>
          <tr>
            <td>Fotos (bis zu 3 je Plopp-Moment)</td>
            <td>Plopp-Momente zeigen, nur für Freunde</td>
            <td>Nutzungsvertrag</td>
            <td>bis du sie löschst; verkleinert, ohne Aufnahmeort</td>
          </tr>
          <tr>
            <td>Preise und Bewertungen</td>
            <td>Statistik, nur für Freunde sichtbar</td>
            <td>freiwillige Angabe, Nutzungsvertrag</td>
            <td>bis du sie löschst</td>
          </tr>
          <tr>
            <td>Push-Mitteilungen</td>
            <td>Anfragen, Freunde, Markierungen, Sprüche</td>
            <td>Einwilligung, jederzeit widerrufbar</td>
            <td>bis zum Widerruf</td>
          </tr>
          <tr>
            <td>Lokaler Speicher im Browser</td>
            <td>Anmeldung, Einstellungen, Offline-Cache</td>
            <td>unbedingt erforderlich (§ 25 Abs. 2 TDDDG)</td>
            <td>bis zum Abmelden</td>
          </tr>
        </tbody>
      </table>
      <p className="t-body">
        Ortsauflösung: Die Position geht an Photon (komoot) und wird dort mit Ländergrenzen und Städten verglichen; dabei werden IP-Adresse und Position
        übertragen. Markierte Freunde erscheinen erst nach eigener Bestätigung. Weitere Empfänger: Supabase (Frankfurt), GitHub Pages, Push-Dienste von Apple,
        Google und Mozilla. Kartendaten © OpenStreetMap-Mitwirkende.
      </p>
      <p className="t-body">
        Deine Rechte: Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch und Datenübertragbarkeit (in der App unter „Daten exportieren“).
        Beschwerden an: {LEGAL.supervisory}.
      </p>
      <p className="t-footnote muted">English: The German version of this page is legally binding.</p>
    </article>
  );
}
