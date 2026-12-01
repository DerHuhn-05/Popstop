import { useMemo } from 'react';
import { useStore } from '../data/store';
import { badgeStatus, type BadgeGroup } from '../domain/badges';
import { Header } from '../components/ui';
import { Icon } from '../components/Icon';

const GROUPS: BadgeGroup[] = ['Sammeln', 'Reisen', 'Orte', 'Geschmack', 'Momente'];

export function Badges() {
  const sessions = useStore((s) => s.sessions);
  const all = useMemo(() => badgeStatus(sessions), [sessions]);
  const earned = all.filter((b) => b.earned).length;
  return (
    <main className="screen">
      <Header title="Badges" />
      <p className="t-subhead muted">
        <span className="t-counter">{earned}</span> von {all.length} erreicht
      </p>
      {GROUPS.map((g) => (
        <section key={g} className="stack-3">
          <h2 className="t-title-2">{g}</h2>
          <ul className="badge-grid">
            {all
              .filter((b) => b.group === g)
              .map((b) => (
                <li key={b.id} className={`badge-item${b.earned ? ' is-earned' : ''}`}>
                  <span className="plaque" aria-hidden="true">
                    <Icon name="badge" size={32} selected={b.earned} />
                  </span>
                  <span className="t-headline">{b.name}</span>
                  <span className="t-footnote muted">{b.condition}</span>
                  <span className="t-counter">{b.earned ? 'Erreicht' : `${b.value} von ${b.goal}`}</span>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
