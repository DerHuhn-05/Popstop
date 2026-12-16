import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useStore } from '../data/store';
import { cooldownLeft, formatCountdown } from '../domain/rules';
import { statsOf } from '../domain/stats';
import { Icon } from '../components/Icon';
import { Wordmark, Empty } from '../components/ui';
import { PostCard } from './PostCard';
import { CheckInFlow, type FlowMode } from './CheckInFlow';
import { PopButton } from '../components/PopButton';
import { startPractice, useTour, wantsPractice } from '../lib/tour';

export function Home({ flow, onCheckIn, onFlowClose, onEditingChange, onToast }: {
  flow: FlowMode | null;
  onCheckIn: (m: FlowMode) => void;
  onFlowClose: () => void;
  onEditingChange: (editing: boolean) => void;
  onToast: (t: string) => void;
}) {
  const sessions = useStore((s) => s.sessions);
  const account = useStore((s) => s.account);
  const friendSessions = useStore((s) => s.friendSessions);
  const friends = useStore((s) => s.friends);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const wait = cooldownLeft(sessions, now);
  const tour = useTour();
  const practice = wantsPractice(tour); // die Tour wartet auf den Probe-Plopp
  const inline = flow === 'button' || flow === 'practice';
  // Ist das Formular zu, steht die Seite sonst mitten im Feed: zurück nach oben zum Knopf.
  const wasInline = useRef(false);
  useEffect(() => {
    if (wasInline.current && !inline) window.scrollTo(0, 0);
    wasInline.current = inline;
  }, [inline]);
  const st = statsOf(sessions);
  const feed = useMemo(() => [...sessions, ...friendSessions].sort((a, b) => b.at - a.at).slice(0, 8), [sessions, friendSessions]);

  return (
    <main className="screen">
      <header className="home-head home-rest">
        <Wordmark />
      </header>

      <section className="hero">
        <p className="t-subhead muted home-rest">Hallo {account?.firstName || '@' + account?.username}</p>
        <h1 className="t-large-title">Popcorn gefunden?</h1>
        <PopButton disabled={wait > 0 && !practice} busy={inline} onPop={() => {
            if (practice) {
              startPractice();
              onCheckIn('practice');
            } else onCheckIn('button');
          }} hint={wait > 0 ? `Nächster Plopp in ${formatCountdown(wait)}` : undefined} />
        {!inline && (
          <button className="btn btn-secondary btn-lg late-btn" data-tour="late" onClick={() => onCheckIn('late')}>
            <Icon name="clock" size={22} /> Nachtragen
          </button>
        )}
      </section>

      {inline && (
        <div className="inline-flow">
          <CheckInFlow inline mode={flow === 'practice' ? 'practice' : 'button'} onClose={onFlowClose} onEditingChange={onEditingChange} onToast={onToast} />
        </div>
      )}

      {!inline && (
      <>
      <section className="stat-row home-rest" aria-label="Deine Sammlung">
        <Counter value={st.countries} label={st.countries === 1 ? 'Land' : 'Länder'} delay={0} />
        <Counter value={st.cities} label={st.cities === 1 ? 'Stadt' : 'Städte'} delay={0.15} />
        <Counter value={st.sessions} label="Plopp-Momente" delay={0.3} />
      </section>

      <section className="stack-3 home-rest">
        <h2 className="t-title-2">Neu bei dir und deinen Freunden</h2>
        {feed.length === 0 ? (
          <Empty>Noch kein Popcorn in deiner Sammlung. Der erste Bissen zählt.</Empty>
        ) : (
          feed.map((s) => <PostCard key={s.id} session={s} mine={s.userId === account?.id || sessions.includes(s)} author={friends.find((f) => f.id === s.userId)} />)
        )}
      </section>
      </>
      )}
    </main>
  );
}

function Counter({ value, label, delay }: { value: number; label: string; delay: number }) {
  return (
    <div className="stat">
      <span className="sr-only">{value}</span>
      <span className="t-stat cnt" aria-hidden="true" style={{ '--to': value, animationDelay: `${delay}s` } as CSSProperties} />
      <span className="t-footnote muted">{label}</span>
    </div>
  );
}
