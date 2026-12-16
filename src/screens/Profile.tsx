import { useState } from 'react';
import {
  deleteAccount, exportData, getState, logout, setNotification, setHaptics, signOutCloud, setTheme, unblockUser, updateProfile, useStore,
  type Theme,
} from '../data/store';
import { ratingCounts, statsOf } from '../domain/stats';
import { PostCard } from './PostCard';
import { resetTour, visit } from '../lib/tour';
import { enablePush, pushState, type PushState } from '../lib/push';
import { deleteMyData, deleteMyFiles, saveNotificationPrefs, savePushSubscription, signOut } from '../lib/auth';
import { Avatar, Empty, Header, Sheet, Toggle } from '../components/ui';
import { squareAvatar } from '../lib/image';
import { Icon } from '../components/Icon';
import { buzz } from '../lib/haptics';
import { SlideOver } from '../components/SlideOver';
import { locate, LOCATE_ERRORS } from '../lib/location';
import { Legal, type LegalPage } from './Legal';
import { userById } from '../data/store';
import { askConfirm } from '../components/Confirm';

const THEMES: [Theme, string][] = [
  ['system', 'System'],
  ['light', 'Hell'],
  ['dark', 'Dunkel'],
  ['contrast', 'Hoher Kontrast'],
];

function permLabel(p: PushState) {
  return p === 'granted' ? 'Ein' : p === 'denied' ? 'Aus' : p === 'unsupported' ? 'Nicht verfügbar' : p === 'unconfigured' ? 'Noch nicht eingerichtet' : 'Nicht erlaubt';
}

function PermItem({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <li>
      <button className="row row-btn" onClick={onClick}>
        <span className="grow t-body">{label}</span>
        <span className="t-subhead muted">{value}</span>
        <Icon name="chevron" size={20} />
      </button>
    </li>
  );
}

type Panel = null | 'edit' | 'privacy' | 'location' | 'blocked' | 'help' | 'perm-notif' | LegalPage;

function SettingsScreen({ onBack }: { onBack: () => void }) {
  const settings = useStore((s) => s.settings);
  const blocked = useStore((s) => s.blocked);
  const [panel, setPanel] = useState<Panel>(null);
  const notifPerm = pushState();
  const accountId = useStore((x) => x.account?.id);
  const setPref = (k: 'friendRequest' | 'friendPopcorn' | 'inactivity', v: boolean) => {
    setNotification(k, v);
    const st = getState();
    if (st.cloud && accountId) {
      const n = st.settings.notifications;
      saveNotificationPrefs(accountId, { friendRequest: n.friendRequest, friendPopcorn: n.friendPopcorn, inactivity: n.inactivity });
    }
  };

  // Echtes Konto: auch beim Server abmelden bzw. dort löschen. Vorschau-Konto: nur lokal.
  const doLogout = async () => {
    if (getState().cloud) {
      await signOut();
      signOutCloud();
    } else logout();
  };
  const doDelete = async () => {
    if (!(await askConfirm('Alle Plopp-Momente, Fotos und Badges werden sofort gelöscht. Das lässt sich nicht rückgängig machen.', { title: 'Konto löschen?', ok: 'Endgültig löschen', danger: true }))) return;
    const st = getState();
    if (st.cloud && st.account) {
      // Erst die Dateien (Fotos, Profilbild), dann die Daten. Klappt etwas nicht, bleibt alles stehen und man kann es noch mal versuchen.
      const files = await deleteMyFiles(st.account.id);
      if (!files.ok) return alert(`Die Fotos konnten nicht gelöscht werden, deshalb wurde nichts gelöscht. ${files.message}`);
      const r = await deleteMyData();
      if (!r.ok) return alert(r.message);
      await signOut();
      signOutCloud();
    } else deleteAccount();
  };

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
      <Header title="Einstellungen" onBack={onBack} />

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
        <h2 className="t-headline">Berechtigungen</h2>
        <ul className="list card">
          <PermItem label="Benachrichtigungen" value={permLabel(notifPerm)} onClick={() => setPanel('perm-notif')} />
          <PermItem label="Fotos und Standort" value="Beim Verwenden" onClick={() => setPanel('location')} />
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
        <h2 className="t-headline">Gefühl</h2>
        <div className="list card">
          <Toggle label="Vibration" hint="Beim Ploppen kurz spürbar. Geht nur auf Geräten, die es zulassen (nicht auf dem iPhone)." checked={settings.haptics !== false} onChange={(v) => { setHaptics(v); if (v) buzz(20); }} />
        </div>
      </section>

      <section className="stack-3">
        <h2 className="t-headline">Mitteilungen</h2>
        <div className="list card">
          <Toggle label="Neue Freundschaftsanfrage" hint="Jemand will dich als Freund hinzufügen." checked={settings.notifications.friendRequest} onChange={(v) => setPref('friendRequest', v)} />
          <Toggle label="Freund isst Popcorn" hint="Ein Freund hat gerade geploppt." checked={settings.notifications.friendPopcorn} onChange={(v) => setPref('friendPopcorn', v)} />
          <Toggle label="Erinnerung" hint="Nur, wenn du seit mehr als 10 Tagen nicht geploppt hast, höchstens einmal in 14 Tagen." checked={settings.notifications.inactivity} onChange={(v) => setPref('inactivity', v)} />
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
        <button className="btn btn-secondary" onClick={doLogout}>
          Abmelden
        </button>
        <button className="btn btn-quiet danger" onClick={doDelete}>
          Konto löschen
        </button>
      </div>

      <p className="t-caption muted" style={{ textAlign: 'center' }}>
        Version {__BUILD__}
      </p>

      <Sheet open={panel !== null} onClose={() => setPanel(null)} title="Profil">
        {panel === 'edit' && <EditProfile onDone={() => setPanel(null)} />}
        {panel === 'privacy' && <WhoSeesWhat />}
        {panel === 'location' && <LocationHelp />}
        {panel === 'help' && <Help onClose={() => setPanel(null)} />}
        {panel === 'perm-notif' && <NotifHelp />}
        {panel === 'blocked' && (
          <div className="stack-3">
            <h2 className="t-title-2">Gesperrte Nutzer</h2>
            {blocked.length === 0 ? (
              <p className="t-body muted">Du hast niemanden gesperrt.</p>
            ) : (
              <ul className="list card">
                {blocked.map((id) => (
                  <li key={id} className="row">
                    <span className="grow">@{userById(id)?.username ?? id}</span>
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
        <p className="t-body">Name, Stadt, Sammlung, Karte, Plopp-Momente, Bewertungen, Preise, Fotos und Badges. Plopp-Momente „Zuhause“ und „Bei Freunden“ nur als Stadt.</p>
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

function Help({ onClose }: { onClose: () => void }) {
  return (
    <div className="stack-6">
      <h2 className="t-title-2">Hilfe und Kontakt</h2>
      <details className="card">
        <summary className="t-headline">Popi noch mal fragen</summary>
        <p className="t-body">Popi erklärt jeden Bereich beim nächsten Besuch noch einmal.</p>
        <button className="btn btn-primary btn-sm" onClick={() => {
            onClose();
            resetTour();
            visit('profile');
          }}>Erklärungen zurücksetzen</button>
      </details>
      <details className="card">
        <summary className="t-headline">Wie ploppe ich?</summary>
        <p className="t-body">Halt das Maiskorn auf der Startseite gedrückt, bis es ploppt (knapp eine Sekunde). Danach kannst du direkt Foto, Note und mehr eintragen. Erst mit „Fertig“ zählt der Plopp, vorher kannst du abbrechen. Danach liegen 20 Minuten bis zum nächsten. Alte Plopps löschst du im Feed oder in der Sammlung.</p>
      </details>
      <details className="card">
        <summary className="t-headline">Ich habe aus Versehen geploppt.</summary>
        <p className="t-body">Vor „Fertig“ kannst du jederzeit abbrechen, dann wird nichts gespeichert. Danach löschst du ihn in der Sammlung unter Plopp-Momente.</p>
      </details>
      <details className="card">
        <summary className="t-headline">Ich hatte vorhin Popcorn, aber die App war zu.</summary>
        <p className="t-body">Tipp auf „Nachtragen“. Das geht bis 24 Stunden später mit einem Ort aus deiner Sammlung.</p>
      </details>
    </div>
  );
}

function NotifHelp() {
  const [state, setState] = useState<PushState>(pushState);
  const text: Record<PushState, string> = {
    granted: 'Ein',
    default: 'Noch nicht erlaubt',
    denied: 'Aus (im Gerät blockiert)',
    unsupported: 'Nicht verfügbar',
    unconfigured: 'Noch nicht eingerichtet',
  };
  return (
    <div className="stack-6">
      <h2 className="t-title-2">Benachrichtigungen</h2>
      <p className="t-body">
        Status: <strong>{text[state]}</strong>. Popstop meldet sich nur bei einer neuen Freundschaftsanfrage, wenn ein Freund Popcorn isst und als Erinnerung nach mehr als 10 Tagen ohne Plopp.
      </p>
      {state === 'default' && (
        <button
          className="btn btn-primary"
          onClick={async () => {
            const r = await enablePush();
            setState(r.ok ? 'granted' : r.reason);
            const st = getState();
            if (r.ok && st.cloud && st.account) await savePushSubscription(st.account.id, r.subscription);
          }}
        >
          Benachrichtigungen erlauben
        </button>
      )}
      {state === 'denied' && <p className="t-subhead muted">Du hast Benachrichtigungen blockiert. Ändere das in den Einstellungen deines Geräts oder Browsers.</p>}
      {state === 'unsupported' && <p className="t-subhead muted">Dieser Browser kann keine Benachrichtigungen zeigen. Auf dem iPhone muss Popstop dafür auf dem Home-Bildschirm liegen.</p>}
      {state === 'unconfigured' && <p className="t-subhead muted">Der Server-Teil für Mitteilungen ist noch nicht eingerichtet. Die Schalter oben gelten ab dann.</p>}
    </div>
  );
}

export function ProfileScreen() {
  const [view, setView] = useState<'profile' | 'settings'>('profile');
  const account = useStore((s) => s.account)!;
  const demo = useStore((s) => s.demo);
  const sessions = useStore((s) => s.sessions);
  const st = statsOf(sessions);
  const { counts, total, avg } = ratingCounts(sessions);
  const max = Math.max(1, ...counts);
  return (
    <>
    {view === 'settings' && (
      <SlideOver onClosed={() => setView('profile')}>{(close) => <SettingsScreen onBack={close} />}</SlideOver>
    )}
    <main className="screen">
      <Header
        title="Profil"
        right={
          <button className="icon-btn icon-btn-ring" data-tour="settings" onClick={() => setView('settings')} aria-label="Einstellungen">
            <Icon name="gear" size={22} />
          </button>
        }
      />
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

      <section className="stat-row" aria-label="Deine Sammlung">
        <div className="stat">
          <span className="t-stat">{st.sessions}</span>
          <span className="t-footnote muted">Plopp-Momente</span>
        </div>
        <div className="stat">
          <span className="t-stat">{st.cities}</span>
          <span className="t-footnote muted">{st.cities === 1 ? 'Stadt' : 'Städte'}</span>
        </div>
        <div className="stat">
          <span className="t-stat">{st.countries}</span>
          <span className="t-footnote muted">{st.countries === 1 ? 'Land' : 'Länder'}</span>
        </div>
      </section>

      <section className="stack-3">
        <h2 className="t-title-2">Statistik</h2>
        <div className="card stack-3">
          <div className="between">
            <span className="t-headline">Meine Bewertungen</span>
            <span className="t-footnote muted">
              {avg !== undefined ? `Ø ${avg.toFixed(1).replace('.', ',')} · ` : ''}
              {total} bewertet
            </span>
          </div>
          <div className="rating-chart" role="img" aria-label={`Säulendiagramm: ${counts.map((n, i) => `${i + 1} Wolken ${n}-mal`).join(', ')}`}>
            {counts.map((n, i) => (
              <div key={i} className="rating-col">
                <span className="t-counter">{n}</span>
                <span className={`rating-bar${n ? '' : ' is-zero'}`} style={{ height: n ? `${Math.max(8, (n / max) * 110)}px` : 4 }} />
                <span className="t-footnote muted rating-x">
                  {i + 1}
                  <Icon name="like" size={14} selected />
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="stack-3">
        <h2 className="t-title-2">Meine Plopp-Momente</h2>
        {sessions.length === 0 ? <Empty>Noch kein Plopp-Moment.</Empty> : sessions.slice(0, 20).map((s) => <PostCard key={s.id} session={s} mine author={account} />)}
      </section>
    </main>
    </>
  );
}
