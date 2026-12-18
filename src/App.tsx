import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from './data/store';
import { Icon, type IconName } from './components/Icon';
import { Toast } from './components/ui';
import { Home } from './screens/Home';
import { Collection } from './screens/Collection';
import { Feed } from './screens/Feed';
import { Badges } from './screens/Badges';
import { ProfileScreen } from './screens/Profile';
import { Welcome, Onboarding } from './screens/Welcome';
import { CheckInFlow, type FlowMode } from './screens/CheckInFlow';
import { InviteSheet } from './screens/FriendRequests';
import { captureInvite, clearInvite } from './lib/invite';
import { restoreSession, watchSignOut } from './lib/session';
import { AUTH_CONFIGURED } from './lib/supabase';
import { SignupWizard } from './screens/signup/SignupWizard';
import { signOut } from './lib/auth';
import { Mark } from './components/Icon';
import { PushAsk, pushAskReason, type AskReason } from './components/PushAsk';
import { Tour } from './components/Tour';
import { finishSection, tourFor, tourSync, visit } from './lib/tour';

type Tab = 'start' | 'collection' | 'friends' | 'badges' | 'profile';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'start', label: 'Start', icon: 'popcorn' },
  { id: 'collection', label: 'Sammlung', icon: 'globe' },
  { id: 'friends', label: 'Freunde', icon: 'friends' },
  { id: 'badges', label: 'Badges', icon: 'badge' },
  { id: 'profile', label: 'Profil', icon: 'user' },
];

function useTheme() {
  const theme = useStore((s) => s.settings.theme);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
  }, [theme]);
}

export function App() {
  useTheme();
  const account = useStore((s) => s.account);
  const onboarded = useStore((s) => s.onboarded);
  const [resume, setResume] = useState<string | null>(null); // angemeldet, aber noch kein Popstop-Profil
  const [restoring, setRestoring] = useState(AUTH_CONFIGURED && !(account && onboarded)); // ohne lokalen Stand: Sitzung prüfen, bevor etwas erscheint; sonst sofort starten und im Hintergrund prüfen
  const [tab, setTab] = useState<Tab>('start');
  const [flow, setFlow] = useState<FlowMode | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [invite, setInvite] = useState<string | null>(() => captureInvite());
  const sessionCount = useStore((s) => s.sessions.length);
  const [pushAsk, setPushAsk] = useState<AskReason | null>(null);
  const friendCount = useStore((s) => s.friends.length);
  const openAsks = useStore((s) => s.requestsIn.length);
  const editing = useRef(false);
  const setEditing = useCallback((v: boolean) => {
    editing.current = v;
  }, []);

  // Beim Start: gibt es eine gespeicherte Anmeldung? Und reagieren, wenn sie woanders endet.
  useEffect(() => {
    if (!AUTH_CONFIGURED) return;
    let off = () => {};
    // Hängt die Prüfung (z. B. kein Netz), geht es nach 2,5 Sekunden trotzdem weiter.
    const giveUp = setTimeout(() => setRestoring(false), 2500);
    restoreSession()
      .then((r) => r.kind === 'needs_profile' && setResume(r.email))
      .catch((e) => console.error('[popstop] Sitzung', e))
      .finally(() => {
        clearTimeout(giveUp);
        setRestoring(false);
      });
    watchSignOut().then((f) => (off = f));
    return () => off();
  }, []);

  // Echtes Konto: Stand vom Server laden (beim Start und wenn die App wieder sichtbar wird) und Fehler beim Speichern melden.
  const cloud = useStore((st) => st.cloud);
  useEffect(() => {
    if (!cloud || !account) return;
    const load = () => import('./lib/sync').then((m) => m.refresh());
    const onVisible = () => document.visibilityState === 'visible' && load();
    const onError = (e: Event) => setToast((e as CustomEvent<string>).detail);
    load();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('popstop:sync-error', onError);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('popstop:sync-error', onError);
    };
  }, [cloud, account?.id]);

  // Popi erklärt jeden Bereich beim ersten Besuch (nach der Einführung), jedes Konto sieht jede Erklärung einmal.
  const [tourReady, setTourReady] = useState(false);
  useEffect(() => {
    if (!account || !onboarded) return setTourReady(false);
    tourFor(account.id);
    let gone = false;
    tourSync().finally(() => !gone && setTourReady(true));
    return () => {
      gone = true;
    };
  }, [account?.id, onboarded]);
  useEffect(() => {
    if (!tourReady || flow) return;
    const t = setTimeout(() => visit(tab), 600);
    return () => clearTimeout(t);
  }, [tourReady, tab, flow]);
  useEffect(() => {
    if (flow === 'button') finishSection('start'); // geploppt: das Wichtigste ist gelernt
  }, [flow]);

  // Nach dem ersten Plopp und nach dem ersten Freund je einmal nach Mitteilungen fragen (nur wenn der Browser es kann und der Server dafür eingerichtet ist).
  useEffect(() => {
    if (!cloud || !account || !onboarded || flow || pushAsk) return;
    const reason = pushAskReason(sessionCount, friendCount);
    if (!reason) return;
    const t = setTimeout(() => setPushAsk(reason), 1500);
    return () => clearTimeout(t);
  }, [cloud, account, onboarded, flow, sessionCount, friendCount, pushAsk]);

  const closeToast = useCallback(() => setToast(null), []);

  // Reiterwechsel wie bei iOS: Die Leiste bleibt fest im Vordergrund, nur der Inhalt gleitet kurz in Wechselrichtung ein.
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const switchTab = (t: Tab) => {
    if (t === tab) return;
    setDir(TABS.findIndex((x) => x.id === t) > TABS.findIndex((x) => x.id === tab) ? 'fwd' : 'back');
    window.scrollTo(0, 0);
    setTab(t);
  };

  if (restoring)
    return (
      <main className="welcome" aria-busy="true">
        <div className="welcome-art" aria-hidden="true">
          <Mark size={120} color="var(--ink)" />
        </div>
      </main>
    );
  if (!account && resume !== null)
    return (
      <SignupWizard
        resume={{ email: resume }}
        onCancel={() => {
          signOut();
          setResume(null);
        }}
      />
    );
  if (!account) return <Welcome />;
  if (!onboarded) return <Onboarding />;

  return (
    <div className={`app${flow === 'button' || flow === 'practice' ? ' is-flow' : ''}`}>
      <div className="content" key={tab} data-dir={dir}>
        {tab === 'start' && <Home flow={flow} onCheckIn={setFlow} onFlowClose={() => setFlow(null)} onEditingChange={setEditing} onToast={setToast} />}
        {tab === 'collection' && <Collection />}
        {tab === 'friends' && <Feed />}
        {tab === 'badges' && <Badges />}
        {tab === 'profile' && <ProfileScreen />}
      </div>
      <nav className="tabbar" aria-label="Hauptnavigation" style={{ ['--i' as string]: Math.max(0, TABS.findIndex((x) => x.id === tab)) }}>
        <span className="tab-pill" aria-hidden="true" />
        {TABS.map((t) => (
          <button key={t.id} data-tour={`tab-${t.id}`} className={`tab${tab === t.id ? ' is-active' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => switchTab(t.id)}>
            <span className="tab-icon">
              <Icon name={t.icon} size={22} selected={tab === t.id} />
              {t.id === 'friends' && openAsks > 0 && <span className="tab-badge" aria-hidden="true">{openAsks}</span>}
            </span>
            <span>
              {t.label}
              {t.id === 'friends' && openAsks > 0 && <span className="sr-only"> ({openAsks} offen)</span>}
            </span>
          </button>
        ))}
      </nav>
      {invite && (
        <InviteSheet
          username={invite}
          onClose={() => {
            clearInvite();
            setInvite(null);
          }}
        />
      )}
      {flow && flow !== 'button' && flow !== 'practice' && <CheckInFlow mode={flow} onClose={() => setFlow(null)} onEditingChange={setEditing} onToast={setToast} />}
      <Tour />
      {pushAsk && <PushAsk reason={pushAsk} onClose={() => setPushAsk(null)} />}
      {toast && <Toast onDone={closeToast}>{toast}</Toast>}
    </div>
  );
}
