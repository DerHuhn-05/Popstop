import { useMemo, useState } from 'react';
import { deleteSession, toggleWish, updateDetails, useStore } from '../data/store';
import { cities, countries, statsOf } from '../domain/stats';
import { CONTINENTS, CONTINENT_TOTAL, COUNTRY_TOTAL, currencyOf, type ContinentCode } from '../domain/geo';
import { PLACE_TYPES } from '../domain/options';
import type { Session, SessionDetails } from '../domain/types';
import { Chip, Empty, Header, Sheet } from '../components/ui';
import { Icon } from '../components/Icon';
import { SessionCard } from './SessionCard';
import { DetailsForm } from './DetailsForm';
import { fmtDate, fmtMoney } from '../lib/format';
import { MapView } from '../components/map/MapView';

const TABS = ['Übersicht', 'Länder', 'Städte', 'Ort-Arten', 'Plopp-Momente'] as const;
type Tab = (typeof TABS)[number];

export function Collection() {
  const [view, setView] = useState<'map' | 'stats'>('map');
  const [tab, setTab] = useState<Tab>('Übersicht');
  if (view === 'stats')
    return (
      <main className="screen">
        <Header title="Statistik" onBack={() => setView('map')} />
        <div className="pill-tabs" role="tablist" aria-label="Statistik">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'is-active' : ''} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === 'Übersicht' && <Statistics />}
        {tab === 'Länder' && <Countries />}
        {tab === 'Städte' && <Cities />}
        {tab === 'Ort-Arten' && <PlaceTypes />}
        {tab === 'Plopp-Momente' && <Sessions />}
      </main>
    );
  return (
    <main className="screen">
      <Header
        title="Sammlung"
        right={
          <button className="btn btn-primary btn-sm" onClick={() => setView('stats')}>
            <Icon name="chart" size={20} /> Statistik
          </button>
        }
      />
      <CollectionMap />
    </main>
  );
}

function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <div className="progress-row">
      <div className="progress-label">
        <span className="t-subhead">{label}</span>
        <span className="t-counter">
          {value} von {max}
        </span>
      </div>
      <div className="progress" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
        <span style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} />
      </div>
    </div>
  );
}

function CollectionMap() {
  const sessions = useStore((s) => s.sessions);
  const list = useMemo(() => cities(sessions), [sessions]);
  const n = new Set(sessions.map((s) => s.place.countryCode)).size;
  return (
    <div className="stack-3">
      <MapView cities={list} height={540} label="Deine Sammlung" />
      <p className="t-subhead muted">
        <span className="t-counter">{n}</span> von {COUNTRY_TOTAL} Ländern, <span className="t-counter">{list.length}</span> {list.length === 1 ? 'Stadt' : 'Städte'}. Tipp auf ein Land oder einen Punkt.
      </p>
    </div>
  );
}

function Countries() {
  const sessions = useStore((s) => s.sessions);
  const list = useMemo(() => countries(sessions), [sessions]);
  const per = (c: ContinentCode) => list.filter((x) => x.continent === c).length;
  return (
    <div className="stack-6">
      <div className="card stack-3">
        <div className="big-progress">
          <span className="t-stat">{list.length}</span>
          <span className="t-subhead muted">von {COUNTRY_TOTAL} Ländern</span>
        </div>
        {(Object.keys(CONTINENTS) as ContinentCode[])
          .filter((c) => CONTINENT_TOTAL[c] > 0)
          .map((c) => (
            <Progress key={c} label={CONTINENTS[c]} value={per(c)} max={CONTINENT_TOTAL[c]} />
          ))}
      </div>
      {list.length === 0 ? (
        <Empty>Noch kein Land gesammelt.</Empty>
      ) : (
        <ul className="list card">
          {list.map((c) => (
            <li key={c.countryCode} className="row">
              <span className="flag" aria-hidden="true">
                {c.countryCode}
              </span>
              <span className="grow">
                <span className="t-body block">{c.country}</span>
                <span className="t-footnote muted">seit {fmtDate(c.first)}</span>
              </span>
              <span className="t-counter">{c.sessions}×</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Cities() {
  const sessions = useStore((s) => s.sessions);
  const friendSessions = useStore((s) => s.friendSessions);
  const wishlist = useStore((s) => s.wishlist);
  const list = useMemo(() => cities(sessions), [sessions]);
  const friendsHere = (key: string) => new Set(friendSessions.filter((s) => `${s.place.countryCode}|${s.place.region}|${s.place.city}` === key).map((s) => s.userId)).size;
  const friendOnly = useMemo(() => cities(friendSessions).filter((c) => !list.some((x) => x.key === c.key)), [friendSessions, list]);

  return (
    <div className="stack-6">
      {list.length === 0 ? (
        <Empty>Noch keine Stadt gesammelt.</Empty>
      ) : (
        <ul className="list card">
          {list.map((c) => {
            const f = friendsHere(c.key);
            return (
              <li key={c.key} className="row">
                <span className="grow">
                  <span className="t-body block">{c.city}</span>
                  <span className="t-footnote muted">
                    {c.region !== c.city ? `${c.region}, ` : ''}
                    {c.country} · {fmtDate(c.first)} bis {fmtDate(c.last)}
                  </span>
                  {f > 0 && <span className="t-footnote ultra block">{f === 1 ? '1 Freund hatte' : `${f} Freunde hatten`} hier schon Popcorn</span>}
                </span>
                <span className="t-counter">{c.sessions}×</span>
              </li>
            );
          })}
        </ul>
      )}

      <section className="stack-3">
        <h2 className="t-title-2">Will ich hin</h2>
        <p className="t-subhead muted">Hier will ich mal Popcorn essen.</p>
        {wishlist.length > 0 && (
          <ul className="list card">
            {wishlist.map((w) => (
              <li key={w.key} className="row">
                <Icon name="pin" />
                <span className="grow t-body">{w.label}</span>
                <button className="link" onClick={() => toggleWish(w.key, w.label)}>
                  Entfernen
                </button>
              </li>
            ))}
          </ul>
        )}
        {friendOnly.length > 0 && (
          <>
            <p className="t-footnote muted">Wo deine Freunde schon waren:</p>
            <div className="chips">
              {friendOnly.map((c) => {
                const on = wishlist.some((w) => w.key === c.key);
                return (
                  <Chip key={c.key} selected={on} onClick={() => toggleWish(c.key, `${c.city}, ${c.country}`)}>
                    {c.city}
                  </Chip>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function PlaceTypes() {
  const sessions = useStore((s) => s.sessions);
  const got = new Set(sessions.map((s) => s.details.placeType).filter(Boolean));
  return (
    <div className="card stack-3">
      <Progress label="Ort-Arten gesammelt" value={got.size} max={PLACE_TYPES.length} />
      <ul className="tag-list">
        {PLACE_TYPES.map((p) => (
          <li key={p} className={`tag ${got.has(p) ? 'tag-got' : 'tag-missing'}`}>
            {got.has(p) && '✓ '}
            {p}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Sessions() {
  const sessions = useStore((s) => s.sessions);
  const friends = useStore((s) => s.friends);
  const [editing, setEditing] = useState<Session | null>(null);
  const [draft, setDraft] = useState<SessionDetails | null>(null);
  if (!sessions.length) return <Empty>Noch kein Plopp-Moment.</Empty>;
  return (
    <div className="stack-3">
      {sessions.map((s) => (
        <SessionCard key={s.id} session={s}>
          <div className="card-actions">
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setEditing(s);
                setDraft(s.details);
              }}
            >
              Bearbeiten
            </button>
            <button
              className="btn btn-quiet btn-sm danger"
              onClick={() => {
                if (confirm('Diesen Plopp-Moment löschen? Das lässt sich nicht rückgängig machen.')) deleteSession(s.id);
              }}
            >
              Löschen
            </button>
          </div>
        </SessionCard>
      ))}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Plopp-Moment bearbeiten">
        {editing && draft && (
          <div className="stack-6">
            <h2 className="t-title-2">{editing.place.city}</h2>
            <DetailsForm value={draft} onChange={setDraft} currency={currencyOf(editing.place.countryCode)} friends={friends} />
            <button
              className="btn btn-primary btn-lg"
              onClick={() => {
                updateDetails(editing.id, draft);
                setEditing(null);
              }}
            >
              Speichern
            </button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function Statistics() {
  const sessions = useStore((s) => s.sessions);
  const st = useMemo(() => statsOf(sessions), [sessions]);
  if (!sessions.length) return <Empty>Statistik gibt es ab dem ersten Plopp-Moment.</Empty>;
  const maxDay = Math.max(1, ...st.byWeekday);
  const tiles: [string, string | number][] = [
    ['Plopp-Momente', st.sessions],
    ['Länder', st.countries],
    ['Regionen', st.regions],
    ['Städte', st.cities],
    ['Kontinente', st.continents],
    ['Längste Wochenserie', st.longestWeekStreak],
  ];
  return (
    <div className="stack-6">
      <div className="tile-grid">
        {tiles.map(([l, v]) => (
          <div key={l} className="card tile">
            <span className="t-stat">{v}</span>
            <span className="t-footnote muted">{l}</span>
          </div>
        ))}
      </div>
      <ul className="list card">
        <Fact label="Lieblingssorte" value={st.favoriteFlavor} />
        <Fact label="Lieblings-Ort-Art" value={st.favoritePlaceType} />
        <Fact label="Stammstadt" value={st.homeCity && `${st.homeCity.city} (${st.homeCity.sessions}×)`} />
        <Fact label="Durchschnittsnote" value={st.avgRating !== undefined ? st.avgRating.toFixed(1).replace('.', ',') + ' von 5' : undefined} />
        <Fact label="Bester Plopp-Moment" value={st.best && `${st.best.place.city}, ${fmtDate(st.best.at)} (${st.best.details.rating} von 5)`} />
        {st.spent.length > 0 && <Fact label="Ausgaben gesamt" value={st.spent.map((x) => fmtMoney(x.amount, x.currency)).join(' · ')} />}
      </ul>
      <section className="card stack-3">
        <h2 className="t-headline">Plopp-Momente je Wochentag</h2>
        <div className="bars" role="img" aria-label={WEEKDAYS.map((d, i) => `${d}: ${st.byWeekday[i]}`).join(', ')}>
          {st.byWeekday.map((n, i) => (
            <div key={i} className="bar-col">
              <span className="t-caption">{n || ''}</span>
              <span className="bar" style={{ height: `${(n / maxDay) * 100}%` }} />
              <span className="t-caption muted">{WEEKDAYS[i]}</span>
            </div>
          ))}
        </div>
      </section>
      {st.topCities.length > 1 && (
        <section className="card stack-3">
          <h2 className="t-headline">Meistbesuchte Städte</h2>
          <ol className="ranked">
            {st.topCities.map((c) => (
              <li key={c.key}>
                <span>{c.city}</span>
                <span className="t-counter">{c.sessions}×</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <li className="row">
      <span className="grow t-subhead muted">{label}</span>
      <span className="t-body">{value}</span>
    </li>
  );
}
