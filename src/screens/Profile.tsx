import { useState } from 'react';
import {
  deleteAccount, exportData, logout, setNotification, setTheme, unblockUser, updateProfile, useStore,
  type NotificationPrefs, type Theme,
} from '../data/store';
import { statsOf } from '../domain/stats';
import { Avatar, Header, Sheet, Toggle } from '../components/ui';
import { squareAvatar } from '../lib/image';
import { Icon } from '../components/Icon';
import { locate, LOCATE_ERRORS } from '../lib/location';
import { Legal, type LegalPage } from './Legal';
import { DEMO_FRIENDS } from '../data/demo';

const THEMES: [Theme, string][] = [
  ['system', 'System'],
  ['light', 'Hell'],
  ['dark', 'Dunkel'],
  ['contrast', 'Hoher Kontrast'],
];

const NOTIFS: [keyof NotificationPrefs, string, string?][] = [
  ['friendRequest', 'Freundschaftsanfragen'],
  ['requestAccepted', 'Anfrage angenommen'],
  ['friendPopcorn', 'Freund hat Popcorn'],
  ['tagged', 'Markiert in Session'],
  ['social', 'Likes, Reaktionen, Kommentare', 'Likes gesammelt statt einzeln'],
  ['badge', 'Badge erreicht', 'Nur in der App, nicht als Push'],
  ['movieNight', 'Filmabend-Spruch', 'Alle zwei Wochen freitags'],
  ['inactivity', 'Erinnerung bei Inaktivität', 'Höchstens einmal pro Woche'],
];

type Panel = null | 'edit' | 'privacy' | 'location' | 'blocked' | 'help' | LegalPage;

export function ProfileScreen() {
  const account = useStore((s) => s.account)!;
  const demo = useStore((s) => s.demo);
  const sessions = useStore((s) => s.sessions);
  const settings = useStore((s) => s.settings);
  const blocked = useStore((s) => s.blocked);
  const [panel, setPanel] = useState<Panel>(null);
  const st = statsOf(sessions);

  const download = () => {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `popstop-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const Item = ({ label, onClick, icon }: { label: string; onClick: () => void; icon?: Parameters<typeof Icon>[0]['name'] }) => (
    <li>
      <button className="row row-btn" onClick={onClick}>
        {icon && <Icon name={icon} />}
        <span className="grow t-body">{label}</span>
        <Icon name="chevron" size={20} />
      </button>
    </li>
  );

  return (
    <main className="screen">
      <Header title="Profil" />
      <div className="profile-head">
        <Avatar name={account.firstName || account.username} src={account.avatar} size="xl" />
        <div>
          <h2 className="t-title-2">
            {account.firstName} {account.lastName}
          </h2>
          <p className="t-subhead muted">
            @{account.username}
            {account.city && ` · ${account.city}`}
            {demo && ' · Demo-Modus'}
          </p>
        </div>
      </div>
      <p className="t-subhead">
        <span className="t-counter">{st.sessions}</span> Sessions in <span className="t-counter">{st.cities}</span> Städten und{' '}
        <span className="t-counter">{st.countries}</span> Ländern.
      </p>

      <section className="stack-3">
        <h2 className="t-headline">Konto</h2>
        <ul className="list card">
          <Item label="Profil bearbeiten" icon="user" onClick={() => setPanel('edit')} />
          <Item label="Wer sieht was" icon="friends" onClick={() => setPanel('privacy')} />
          <Item label="Gesperrte Nutzer" onClick={() => setPanel('blocked')} />
          <Item label="Standort-Hilfe" icon="pin" onClick={() => setPanel('location')} />
        </ul>
      </section>

      <section className="stack-3">
        <h2 className="t-headline">Ansicht</h2>
        <div className="segmented" role="radiogroup" aria-label="Ansicht">
          {THEMES.map(([t, l]) => (
            <button key={t} role="radio" aria-checked={settings.theme === t} className={settings.theme === t ? 'is-active' : ''} onClick={() => setTheme(t)}>
              {l}
            </button>
          ))}
        </div>
      </section>

      <section className="stack-3">
        <h2 className="t-headline">Mitteilungen</h2>
        <p className="t-footnote muted">Auf dem iPhone kommen Push-Mitteilungen nur, wenn Popstop auf dem Home-Bildschirm liegt.</p>
        <div className="list card">
          {NOTIFS.map(([k, l, h]) => (
            <Toggle key={k} label={l} hint={h} checked={settings.notifications[k]} onChange={(v) => setNotification(k, v)} />
          ))}
        </div>
      </section>

      <section className="stack-3">
        <h2 className="t-headline">Daten und Rechtliches</h2>
        <ul className="list card">
          <Item label="Daten exportieren" icon="share" onClick={download} />
          <Item label="Hilfe und Kontakt" onClick={() => setPanel('help')} />
          <Item label="Impressum" onClick={() => setPanel('imprint')} />
          <Item label="Datenschutz" onClick={() => setPanel('privacy-policy')} />
          <Item label="Nutzungsbedingungen" onClick={() => setPanel('terms')} />
        </ul>
      </section>

      <div className="stack-3">
        <button className="btn btn-secondary" onClick={logout}>
          Abmelden
        </button>
        <button
          className="btn btn-quiet danger"
          onClick={() => {
            if (confirm('Konto löschen? Alle Sessions, Fotos und Badges werden sofort gelöscht.')) deleteAccount();
          }}
        >
          Konto löschen
        </button>
      </div>

      <Sheet open={panel !== null} onClose={() => setPanel(null)} title="Profil">
        {panel === 'edit' && <EditProfile onDone={() => setPanel(null)} />}
        {panel === 'privacy' && <WhoSeesWhat />}
        {panel === 'location' && <LocationHelp />}
        {panel === 'help' && <Help />}
        {panel === 'blocked' && (
          <div className="stack-3">
            <h2 className="t-title-2">Gesperrte Nutzer</h2>
            {blocked.length === 0 ? (
              <p className="t-body muted">Du hast niemanden gesperrt.</p>
            ) : (
              <ul className="list card">
                {blocked.map((id) => (
                  <li key={id} className="row">
                    <span className="grow">@{DEMO_FRIENDS.find((f) => f.id === id)?.username ?? id}</span>
                    <button className="link" onClick={() => unblockUser(id)}>
                      Entsperren
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {(panel === 'imprint' || panel === 'privacy-policy' || panel === 'terms') && <Legal page={panel} />}
      </Sheet>
    </main>
  );
}

function EditProfile({ onDone }: { onDone: () => void }) {
  const a = useStore((s) => s.account)!;
  const [f, setF] = useState({ firstName: a.firstName, lastName: a.lastName, city: a.city, avatar: a.avatar });
  return (
    <form
      className="stack-6"
      onSubmit={(e) => {
        e.preventDefault();
        updateProfile(f);
        onDone();
      }}
    >
      <h2 className="t-title-2">Profil bearbeiten</h2>
      <div className="avatar-pick">
        <Avatar name={f.firstName || a.username} src={f.avatar} size="xxl" />
        <label className="btn btn-secondary">
          <Icon name="camera" size={20} />
          Profilbild ändern
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) setF({ ...f, avatar: await squareAvatar(file).catch(() => f.avatar) });
            }}
          />
        </label>
        {f.avatar && (
          <button type="button" className="btn btn-quiet" onClick={() => setF({ ...f, avatar: undefined })}>
            Profilbild entfernen
          </button>
        )}
      </div>
      {(['firstName', 'lastName', 'city'] as const).map((k) => (
        <label key={k} className="field">
          <span className="t-headline">{{ firstName: 'Vorname', lastName: 'Nachname', city: 'Stadt' }[k]}</span>
          <input className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
        </label>
      ))}
      <button className="btn btn-primary btn-lg" type="submit">
        Speichern
      </button>
    </form>
  );
}

function WhoSeesWhat() {
  return (
    <div className="stack-6">
      <h2 className="t-title-2">Wer sieht was</h2>
      <div className="card stack-3">
        <h3 className="t-headline">Alle sehen</h3>
        <p className="t-body">Profilbild und Benutzernamen.</p>
      </div>
      <div className="card stack-3">
        <h3 className="t-headline">Freunde sehen</h3>
        <p className="t-body">Name, Stadt, Sammlung, Karte, Sessions, Bewertungen, Preise, Fotos und Badges. Check-ins „Zuhause“ und „Bei Freunden“ nur als Stadt.</p>
      </div>
      <div className="card stack-3">
        <h3 className="t-headline">Niemand sieht</h3>
        <p className="t-body">Deinen genauen Standort. Wir speichern nur Land, Region, Stadt, Zeitpunkt und Genauigkeit.</p>
      </div>
    </div>
  );
}

function LocationHelp() {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="stack-6">
      <h2 className="t-title-2">Standort-Hilfe</h2>
      <button
        className="btn btn-primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const r = await locate();
          setBusy(false);
          setMsg(r.ok ? `Klappt. Du bist in ${r.place.city}, ${r.place.country} (± ${r.accuracy} m).` : LOCATE_ERRORS[r.reason]);
        }}
      >
        {busy ? 'Suche Standort …' : 'Standort jetzt testen'}
      </button>
      {msg && (
        <p className="t-body" role="status">
          {msg}
        </p>
      )}
      <ol className="steps t-body">
        <li>Öffne die Einstellungen auf dem iPhone.</li>
        <li>Tippe auf Datenschutz und Sicherheit, dann auf Ortungsdienste.</li>
        <li>Schalte Ortungsdienste ein.</li>
        <li>Tippe auf Safari-Websites (oder Popstop, wenn die App auf dem Home-Bildschirm liegt) und wähle „Beim Verwenden der App“.</li>
        <li>Schalte „Genauer Standort“ ein.</li>
      </ol>
    </div>
  );
}

function Help() {
  return (
    <div className="stack-6">
      <h2 className="t-title-2">Hilfe und Kontakt</h2>
      <details className="card">
        <summary className="t-headline">Warum fragt Popstop beim Öffnen nach Popcorn?</summary>
        <p className="t-body">So checkst du mit einem Tipp ein. Nach einem Check-in fragen wir 20 Minuten nicht, nach einem Nein 2 Stunden.</p>
      </details>
      <details className="card">
        <summary className="t-headline">Ich habe aus Versehen eingecheckt.</summary>
        <p className="t-body">Du kannst einen Check-in 10 Minuten lang zurücknehmen. Danach löschst du ihn in der Sammlung unter Sessions.</p>
      </details>
      <details className="card">
        <summary className="t-headline">Ich hatte vorhin Popcorn, aber die App war zu.</summary>
        <p className="t-body">Tipp auf „Hatte vorhin Popcorn“. Das geht bis 24 Stunden später mit einem Ort aus deiner Sammlung.</p>
      </details>
    </div>
  );
}
