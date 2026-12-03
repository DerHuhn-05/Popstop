import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { getState, useStore } from './data/store';
import { shouldAsk } from './domain/rules';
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
import { PushAsk, shouldAskPush } from './components/PushAsk';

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
  const [restoring, setRestoring] = useState(AUTH_CONFIGURED); // gespeicherte Sitzung prüfen, bevor etwas erscheint
  const [tab, setTab] = useState<Tab>('start');
  const [flow, setFlow] = useState<FlowMode | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [invite, setInvite] = useState<string | null>(() => captureInvite());
  const sessionCount = useStore((s) => s.sessions.length);
  const [pushAsk, setPushAsk] = useState(false);
  const openAsks = useStore((s) => s.requestsIn.length);
  const editing = useRef(false);
  const setEditing = useCallback((v: boolean) => {
    editing.current = v;
  }, []);

  // „Isst du gerade Popcorn?“ bei jedem Öffnen, solange keine Sperre läuft.
  useEffect(() => {
    if (!account || !onboarded) return;
    const ask = () => {
      const s = getState();
      if (document.visibilityState === 'visible' && !flow && shouldAsk({ sessions: s.sessions, prompt: s.prompt, now: Date.now(), editing: editing.current })) {
        setFlow('ask');
      }
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => document.removeEventListener('visibilitychange', ask);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id, onboarded]);

  // Beim Start: gibt es eine gespeicherte Anmeldung? Und reagieren, wenn sie woanders endet.
  useEffect(() => {
    if (!AUTH_CONFIGURED) return;
    let off = () => {};
    // Hängt die Prüfung (z. B. kein Netz), geht es nach 5 Sekunden trotzdem weiter.
    const giveUp = setTimeout(() => setRestoring(false), 5000);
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

  // Nach dem ersten Plopp einmal nach Mitteilungen fragen (nur wenn der Browser es kann und der Server dafür eingerichtet ist).
  useEffect(() => {
    if (cloud && account && onboarded && !flow && shouldAskPush(sessionCount)) {
      const t = setTimeout(() => setPushAsk(true), 1500);
      return () => clearTimeout(t);
    }
  }, [cloud, account, onboarded, flow, sessionCount]);

  const closeToast = useCallback(() => setToast(null), []);

  // Weicher Wechsel zwischen den Reitern: der Bildschirm blendet über, die Leiste bleibt stehen.
  const switchTab = (t: Tab) => {
    if (t === tab) return;
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (doc.startViewTransition && !calm) doc.startViewTransition(() => flushSync(() => setTab(t)));
    else setTab(t);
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
    <div className="app">
      <div className="content" key={tab}>
        {tab === 'start' && <Home onCheckIn={setFlow} onOpenFeed={() => switchTab('friends')} />}
        {tab === 'collection' && <Collection />}
        {tab === 'friends' && <Feed />}
        {tab === 'badges' && <Badges />}
        {tab === 'profile' && <ProfileScreen />}
      </div>
      <nav className="tabbar" aria-label="Hauptnavigation">
        {TABS.map((t) => (
          <button key={t.id} className={`tab${tab === t.id ? ' is-active' : ''}`} aria-current={tab === t.id ? 'page' : undefined} onClick={() => switchTab(t.id)}>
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
      {flow && <CheckInFlow mode={flow} onClose={() => setFlow(null)} onEditingChange={setEditing} onToast={setToast} />}
      {pushAsk && <PushAsk onClose={() => setPushAsk(false)} />}
      {toast && <Toast onDone={closeToast}>{toast}</Toast>}
    </div>
  );
}
