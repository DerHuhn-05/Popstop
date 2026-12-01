import { useEffect, useState } from 'react';
import { useStore } from '../data/store';
import { cooldownLeft, formatCountdown } from '../domain/rules';
import { statsOf } from '../domain/stats';
import { Icon } from '../components/Icon';
import { Wordmark, Empty } from '../components/ui';
import { SessionCard } from './SessionCard';
import type { FlowMode } from './CheckInFlow';

export function Home({ onCheckIn, onOpenFeed }: { onCheckIn: (m: FlowMode) => void; onOpenFeed: () => void }) {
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
  const last = sessions[0];
  const latestFriend = [...friendSessions].sort((a, b) => b.at - a.at)[0];
  const friend = latestFriend && friends.find((f) => f.id === latestFriend.userId);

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
          <span>Popcorn einchecken</span>
        </button>
        {wait > 0 ? (
          <p className="t-footnote muted" aria-live="polite">
            Nächster Check-in in <span className="t-counter">{formatCountdown(wait)}</span>
          </p>
        ) : null}
        <button className="btn btn-quiet" onClick={() => onCheckIn('late')}>
          <Icon name="clock" size={20} /> Hatte vorhin Popcorn
        </button>
      </section>

      <section className="stat-row" aria-label="Deine Sammlung">
        <div className="stat">
          <span className="t-stat">{st.countries}</span>
          <span className="t-footnote muted">{st.countries === 1 ? 'Land' : 'Länder'}</span>
        </div>
        <div className="stat">
          <span className="t-stat">{st.cities}</span>
          <span className="t-footnote muted">{st.cities === 1 ? 'Stadt' : 'Städte'}</span>
        </div>
        <div className="stat">
          <span className="t-stat">{st.sessions}</span>
          <span className="t-footnote muted">Sessions</span>
        </div>
      </section>

      <section className="stack-3">
        <h2 className="t-title-2">Zuletzt</h2>
        {last ? <SessionCard session={last} /> : <Empty>Noch kein Popcorn in deiner Sammlung. Der erste Bissen zählt.</Empty>}
      </section>

      {latestFriend && friend && (
        <section className="stack-3">
          <div className="section-head">
            <h2 className="t-title-2">Bei Freunden</h2>
            <button className="link" onClick={onOpenFeed}>
              Alle ansehen
            </button>
          </div>
          <SessionCard session={latestFriend} author={friend} />
        </section>
      )}
    </main>
  );
}
