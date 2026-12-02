import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useStore } from '../data/store';
import { cooldownLeft, formatCountdown } from '../domain/rules';
import { statsOf } from '../domain/stats';
import { Icon } from '../components/Icon';
import { Wordmark, Empty } from '../components/ui';
import { PostCard } from './PostCard';
import type { FlowMode } from './CheckInFlow';

export function Home({ onCheckIn }: { onCheckIn: (m: FlowMode) => void; onOpenFeed?: () => void }) {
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
  const st = statsOf(sessions);
  const feed = useMemo(() => [...sessions, ...friendSessions].sort((a, b) => b.at - a.at).slice(0, 8), [sessions, friendSessions]);

  return (
    <main className="screen">
      <header className="home-head">
        <Wordmark />
      </header>

      <section className="hero">
        <p className="t-subhead muted">Hallo {account?.firstName || '@' + account?.username}</p>
        <h1 className="t-large-title">Popcorn gefunden?</h1>
        <button className="popcorn-btn" onClick={() => onCheckIn('button')} disabled={wait > 0}>
          <Icon name="popcorn" size={28} />
          <span>Popcorn ploppen</span>
        </button>
        {wait > 0 ? (
          <p className="t-footnote muted" aria-live="polite">
            Nächster Plopp in <span className="t-counter">{formatCountdown(wait)}</span>
          </p>
        ) : null}
        <button className="btn btn-quiet" onClick={() => onCheckIn('late')}>
          <Icon name="clock" size={20} /> Hatte vorhin Popcorn
        </button>
      </section>

      <section className="stat-row" aria-label="Deine Sammlung">
        <Counter value={st.countries} label={st.countries === 1 ? 'Land' : 'Länder'} delay={0} />
        <Counter value={st.cities} label={st.cities === 1 ? 'Stadt' : 'Städte'} delay={0.15} />
        <Counter value={st.sessions} label="Plopp-Momente" delay={0.3} />
      </section>

      <section className="stack-3">
        <h2 className="t-title-2">Neu bei dir und deinen Freunden</h2>
        {feed.length === 0 ? (
          <Empty>Noch kein Popcorn in deiner Sammlung. Der erste Bissen zählt.</Empty>
        ) : (
          feed.map((s) => <PostCard key={s.id} session={s} mine={s.userId === account?.id || sessions.includes(s)} author={friends.find((f) => f.id === s.userId)} />)
        )}
      </section>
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
