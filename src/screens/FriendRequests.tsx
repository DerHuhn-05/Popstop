// Freunde finden, Anfragen beantworten, Markierungen übernehmen, Einladungslink.
import { useState } from 'react';
import {
  HAS_BACKEND, cancelRequest, findUser, relationOf, requestFriend, respondFriend, respondTag, searchUsers, useStore, userById,
  type Relation,
} from '../data/store';
import { DEMO_USERS } from '../data/demo';
import { lateAllowed, RULES } from '../domain/rules';
import type { Profile } from '../domain/types';
import { Avatar, Sheet } from '../components/ui';
import { Icon } from '../components/Icon';
import { relTime } from '../lib/format';

const who = (p: Profile) => `${p.firstName} ${p.lastName}`.trim();

/** Anfragen an mich, eigene offene Anfragen und Markierungen. Zeigt nichts, wenn nichts offen ist. */
export function RequestsSection() {
  const requestsIn = useStore((s) => s.requestsIn);
  const requestsOut = useStore((s) => s.requestsOut);
  const tags = useStore((s) => s.tags);
  const friends = useStore((s) => s.friends);
  const friendSessions = useStore((s) => s.friendSessions);
  const [note, setNote] = useState<string | null>(null);

  const pendingTags = tags.filter((t) => t.status === 'pending' && friends.some((f) => f.id === t.fromId));
  if (!requestsIn.length && !requestsOut.length && !pendingTags.length && !note) return null;

  return (
    <section className="stack-3" aria-label="Offene Anfragen">
      {note && (
        <p className="note-ok t-subhead" role="status">
          <Icon name="check-in" size={20} /> {note}
        </p>
      )}

      {requestsIn.length > 0 && (
        <>
          <h2 className="t-title-2">Anfragen</h2>
          <ul className="list card">
            {requestsIn.map((id) => {
              const u = userById(id);
              if (!u) return null;
              return (
                <li key={id} className="row request-row stacked">
                  <Avatar name={u.firstName} src={u.avatar} />
                  <span className="grow">
                    <span className="t-body block">@{u.username}</span>
                    <span className="t-footnote muted">{[who(u), u.city].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="request-actions">
                    <button
                      className="btn btn-primary btn-sm"
                      aria-label={`Anfrage von @${u.username} annehmen`}
                      onClick={() => {
                        respondFriend(id, true);
                        setNote(`Du und @${u.username} seid jetzt befreundet.`);
                      }}
                    >
                      Annehmen
                    </button>
                    <button className="btn btn-quiet btn-sm" aria-label={`Anfrage von @${u.username} ablehnen`} onClick={() => respondFriend(id, false)}>
                      Ablehnen
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {pendingTags.length > 0 && (
        <>
          <h2 className="t-title-2">Markiert</h2>
          <ul className="list card">
            {pendingTags.map((t) => {
              const from = userById(t.fromId);
              const src = friendSessions.find((s) => s.id === t.sessionId);
              if (!from || !src) return null;
              const open = lateAllowed(src.at, Date.now());
              return (
                <li key={t.sessionId} className="row request-row stacked">
                  <Avatar name={from.firstName} src={from.avatar} />
                  <span className="grow">
                    <span className="t-body block">
                      @{from.username} hat dich bei {src.place.city} markiert
                    </span>
                    <span className="t-footnote muted">
                      {relTime(src.at)}
                      {open
                        ? ' · Übernehmen legt den Plopp-Moment als Nachtrag in deiner Sammlung ab.'
                        : ` · Abgelaufen: Übernehmen geht nur bis ${RULES.lateMaxH} Stunden danach.`}
                    </span>
                  </span>
                  <span className="request-actions">
                    {open && (
                      <button
                        className="btn btn-primary btn-sm"
                        aria-label={`Plopp-Moment von @${from.username} in ${src.place.city} übernehmen`}
                        onClick={() => {
                          const r = respondTag(t.sessionId, true);
                          if (r.ok)
                            setNote(
                              `Übernommen: ${src.place.city} liegt jetzt als Nachtrag in deiner Sammlung.` +
                                (r.badges.length ? ` Neues Badge: ${r.badges.map((b) => b.name).join(', ')}.` : ''),
                            );
                          else setNote('Das geht nicht mehr: Die Markierung ist abgelaufen.');
                        }}
                      >
                        Übernehmen
                      </button>
                    )}
                    <button className="btn btn-quiet btn-sm" aria-label={`Markierung von @${from.username} ${open ? 'ablehnen' : 'entfernen'}`} onClick={() => respondTag(t.sessionId, false)}>
                      {open ? 'Nein danke' : 'Entfernen'}
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {requestsOut.length > 0 && (
        <>
          <h2 className="t-headline">Von dir angefragt</h2>
          <ul className="list card">
            {requestsOut.map((id) => {
              const u = userById(id);
              if (!u) return null;
              return (
                <li key={id} className="row">
                  <Avatar name={u.firstName} src={u.avatar} />
                  <span className="grow t-body">@{u.username}</span>
                  <button className="link" aria-label={`Anfrage an @${u.username} zurückziehen`} onClick={() => cancelRequest(id)}>
                    Zurückziehen
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function RelationAction({ user, relation, onDone }: { user: Profile; relation: Relation; onDone?: () => void }) {
  switch (relation) {
    case 'friends':
      return (
        <span className="t-subhead muted inline-icon">
          <Icon name="check-in" size={18} /> Befreundet
        </span>
      );
    case 'pending_out':
      return (
        <span className="request-actions">
          <span className="t-subhead muted">Angefragt</span>
          <button className="link" aria-label={`Anfrage an @${user.username} zurückziehen`} onClick={() => cancelRequest(user.id)}>
            Zurückziehen
          </button>
        </span>
      );
    case 'pending_in':
      return (
        <button
          className="btn btn-primary btn-sm"
          aria-label={`Anfrage von @${user.username} annehmen`}
          onClick={() => {
            respondFriend(user.id, true);
            onDone?.();
          }}
        >
          Annehmen
        </button>
      );
    default:
      return (
        <button className="btn btn-primary btn-sm" aria-label={`@${user.username} anfragen`} onClick={() => requestFriend(user.username)}>
          Anfragen
        </button>
      );
  }
}

/** Suche nach Benutzernamen. */
export function FindFriends({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Freunde finden">
      <FindFriendsBody />
    </Sheet>
  );
}

function FindFriendsBody() {
  useStore((s) => s); // neu zeichnen, wenn sich Beziehungen ändern
  const [q, setQ] = useState('');
  const results = searchUsers(q);
  const typed = q.trim().replace(/^@/, '').length;

  return (
    <div className="stack-6">
      <h2 className="t-title-2">Freunde finden</h2>
      <label className="field">
        <span className="t-headline">Benutzername</span>
        <div className="input-prefix">
          <span aria-hidden="true">@</span>
          <input
            className="input input-lg"
            type="search"
            autoFocus
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={q}
            onChange={(e) => setQ(e.target.value.replace(/\s/g, ''))}
            aria-describedby="find-hint"
          />
        </div>
      </label>
      <p id="find-hint" className="t-footnote muted">
        Such nach dem Anfang eines Benutzernamens, mindestens 2 Zeichen. Namen und Städte lassen sich nicht durchsuchen.
        {!HAS_BACKEND && ` Vorschau: Es gibt nur Beispielnutzer (${DEMO_USERS.map((u) => '@' + u.username).join(', ')}).`}
      </p>
      <div aria-live="polite">
        {typed >= 2 && results.length === 0 && <p className="t-body muted">Niemand mit diesem Namen.</p>}
        {results.length > 0 && (
          <ul className="list card">
            {results.map(({ user, relation }) => (
              <li key={user.id} className="row">
                <Avatar name={user.firstName} src={user.avatar} />
                <span className="grow t-body">@{user.username}</span>
                <RelationAction user={user} relation={relation} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Einladungslink „Füg mich hinzu“: Profil ansehen und Anfrage schicken. */
export function InviteSheet({ username, onClose }: { username: string; onClose: () => void }) {
  useStore((s) => s);
  const me = useStore((s) => s.account?.username);
  const user = findUser(username);
  const self = username.toLowerCase() === me;
  const relation = user ? relationOf(user.id) : 'none';
  const [error, setError] = useState<string | null>(null);

  return (
    <Sheet open onClose={onClose} title="Einladung">
      <div className="stack-6">
        {self ? (
          <>
            <h2 className="t-title-2">Das ist dein eigener Link</h2>
            <p className="t-body muted">Schick ihn Freunden, damit sie dir eine Anfrage senden können.</p>
          </>
        ) : !user ? (
          <>
            <h2 className="t-title-2">@{username} nicht gefunden</h2>
            <p className="t-body muted">
              Wir finden niemanden mit diesem Namen. Vielleicht ist der Link veraltet.
              {!HAS_BACKEND && ' In dieser Vorschau gibt es nur Beispielnutzer.'}
            </p>
          </>
        ) : (
          <>
            <div className="profile-head">
              <Avatar name={user.firstName} src={user.avatar} size="xl" />
              <div>
                <h2 className="t-title-2">@{user.username}</h2>
                <p className="t-subhead muted">hat dich zu Popstop eingeladen</p>
              </div>
            </div>
            {relation === 'none' && <p className="t-body">Schick eine Anfrage, dann seht ihr gegenseitig eure Sammlungen.</p>}
            {relation === 'pending_out' && <p className="t-body" role="status">Die Anfrage ist raus. Sobald @{user.username} sie annimmt, seid ihr befreundet.</p>}
            {relation === 'pending_in' && <p className="t-body">@{user.username} hat dir auch schon eine Anfrage geschickt.</p>}
            {relation === 'friends' && <p className="t-body" role="status">Ihr seid befreundet.</p>}
            {error && <p className="t-footnote danger" role="alert">{error}</p>}
            {relation === 'none' && (
              <button
                className="btn btn-primary btn-lg"
                onClick={() => {
                  const r = requestFriend(user.username);
                  if (!r.ok) setError(r.reason === 'too_many' ? 'Du hast zu viele offene Anfragen. Zieh zuerst ein paar zurück.' : 'Das hat nicht geklappt.');
                }}
              >
                Anfrage senden
              </button>
            )}
            {relation === 'pending_in' && (
              <button className="btn btn-primary btn-lg" onClick={() => respondFriend(user.id, true)}>
                Annehmen
              </button>
            )}
          </>
        )}
        <button className="btn btn-secondary" onClick={onClose}>
          {relation === 'none' && user && !self ? 'Später' : 'Schließen'}
        </button>
      </div>
    </Sheet>
  );
}

/** Suchfeld über die volle Breite: direkt eintippen, die Treffer erscheinen darunter (ersetzt den Overlay „Freunde finden“). */
export function FriendSearch() {
  useStore((s) => s); // neu zeichnen, wenn sich Beziehungen ändern
  const [q, setQ] = useState('');
  const results = searchUsers(q);
  const typed = q.trim().replace(/^@/, '').length;
  return (
    <div className="stack-3">
      <div className="search-field">
        <Icon name="search" size={22} />
        <input
          type="search"
          aria-label="Freunde finden: Benutzername"
          placeholder="Freunde finden: @benutzername"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={q}
          onChange={(e) => setQ(e.target.value.replace(/\s/g, ''))}
        />
      </div>
      <div aria-live="polite">
        {typed >= 2 && results.length === 0 && <p className="t-subhead muted">Niemand mit diesem Namen gefunden.</p>}
        {results.length > 0 && (
          <ul className="list card">
            {results.map(({ user, relation }) => (
              <li key={user.id} className="row">
                <Avatar name={user.firstName} src={user.avatar} />
                <span className="grow t-body">@{user.username}</span>
                <RelationAction user={user} relation={relation} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
