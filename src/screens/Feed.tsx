import { useMemo, useState } from 'react';
import { type Comment, addComment, blockUser, deleteComment, removeFriend, setReaction, toggleLike, useStore } from '../data/store';
import { REACTIONS } from '../domain/options';
import type { Profile } from '../domain/types';
import { cities, statsOf } from '../domain/stats';
import { MapView } from '../components/map/MapView';
import { Header, Empty, Chip, Sheet } from '../components/ui';
import { Icon } from '../components/Icon';
import { SessionCard } from './SessionCard';
import { FindFriends, RequestsSection } from './FriendRequests';

const PAGE = 30;
const NONE: string[] = [];
const NO_REACTIONS: Record<string, string> = {};
const NO_COMMENTS: Comment[] = [];

export function Feed() {
  const friends = useStore((s) => s.friends);
  const account = useStore((s) => s.account);
  const sessions = useStore((s) => s.friendSessions);
  const [page, setPage] = useState(1);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [shared, setShared] = useState(false);
  const [finding, setFinding] = useState(false);
  const sorted = useMemo(() => [...sessions].sort((a, b) => b.at - a.at), [sessions]);

  const share = async () => {
    const text = `Füg mich hinzu: @${account?.username}`;
    const url = `${location.origin}${location.pathname}#add=${encodeURIComponent(account?.username ?? '')}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Popstop', text, url });
      else await navigator.clipboard.writeText(`${text} ${url}`);
      setShared(true);
    } catch {
      /* abgebrochen */
    }
  };

  return (
    <main className="screen">
      <Header title="Freunde" />
      <div className="friend-actions">
        <button className="btn btn-primary btn-sm" onClick={() => setFinding(true)}>
          <Icon name="friends" size={18} /> Freunde finden
        </button>
        <button className="btn btn-secondary btn-sm" onClick={share}>
          <Icon name="share" size={18} /> Profil teilen
        </button>
      </div>
      {shared && (
        <p className="t-footnote success" role="status">
          Der Link „Füg mich hinzu: @{account?.username}“ ist kopiert oder geteilt.
        </p>
      )}
      <RequestsSection />
      <div className="friend-row" aria-label="Deine Freunde">
        {friends.map((f) => (
          <button key={f.id} className="friend" onClick={() => setProfile(f)}>
            <span className="avatar avatar-lg">{f.firstName[0]}</span>
            <span className="t-caption">@{f.username}</span>
          </button>
        ))}
      </div>
      {sorted.length === 0 ? (
        <Empty>Noch nichts von deinen Freunden. Teil dein Profil, damit sie dich finden.</Empty>
      ) : (
        <div className="stack-3">
          {sorted.slice(0, page * PAGE).map((s) => (
            <FeedItem key={s.id} sessionId={s.id} author={friends.find((f) => f.id === s.userId)} />
          ))}
          {sorted.length > page * PAGE && (
            <button className="btn btn-secondary" onClick={() => setPage(page + 1)}>
              Mehr laden
            </button>
          )}
        </div>
      )}
      <FindFriends open={finding} onClose={() => setFinding(false)} />
      <Sheet open={!!profile} onClose={() => setProfile(null)} title="Profil">
        {profile && <FriendProfile friend={profile} onDone={() => setProfile(null)} />}
      </Sheet>
    </main>
  );
}

function FeedItem({ sessionId, author }: { sessionId: string; author?: Profile }) {
  const s = useStore((st) => st.friendSessions.find((x) => x.id === sessionId));
  const me = useStore((st) => st.account?.id ?? 'me');
  const likes = useStore((st) => st.likes[sessionId]) ?? NONE;
  const reactions = useStore((st) => st.reactions[sessionId]) ?? NO_REACTIONS;
  const comments = useStore((st) => st.comments[sessionId]) ?? NO_COMMENTS;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [reported, setReported] = useState(false);
  if (!s || !author) return null;
  const liked = likes.includes(me);
  const mine = reactions[me];

  return (
    <SessionCard session={s} author={author}>
      <div className="social">
        <button className={`social-btn${liked ? ' is-on' : ''}`} aria-pressed={liked} onClick={() => toggleLike(s.id)}>
          <Icon name="like" size={22} selected={liked} />
          <span className="t-counter">{likes.length || ''}</span>
          <span className="sr-only">Like</span>
        </button>
        <button className="social-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="comment" size={22} />
          <span className="t-counter">{comments.length || ''}</span>
          <span className="sr-only">Kommentare</span>
        </button>
      </div>
      <div className="chips chips-sm">
        {REACTIONS.map((r) => (
          <Chip key={r} selected={mine === r} onClick={() => setReaction(s.id, r)}>
            {r}
          </Chip>
        ))}
      </div>
      {open && (
        <div className="comments stack-3">
          {comments.map((c) => (
            <div key={c.id} className="comment">
              <span className="t-subhead">
                <strong>{c.userId === me ? 'Du' : '@' + author.username}</strong> {c.text}
              </span>
              {c.userId === me && (
                <button className="link" onClick={() => deleteComment(s.id, c.id)}>
                  Löschen
                </button>
              )}
            </div>
          ))}
          <form
            className="comment-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) addComment(s.id, text.trim());
              setText('');
            }}
          >
            <input className="input" placeholder="Kommentar schreiben" value={text} onChange={(e) => setText(e.target.value)} aria-label="Kommentar" />
            <button className="btn btn-primary btn-sm" type="submit" disabled={!text.trim()}>
              Senden
            </button>
          </form>
          <button className="link muted" disabled={reported} onClick={() => setReported(true)}>
            {reported ? 'Gemeldet. Danke, wir sehen es uns an.' : 'Beitrag melden'}
          </button>
        </div>
      )}
    </SessionCard>
  );
}

function FriendProfile({ friend, onDone }: { friend: Profile; onDone: () => void }) {
  const all = useStore((s) => s.friendSessions);
  const theirs = useMemo(() => all.filter((x) => x.userId === friend.id), [all, friend.id]);
  const st = useMemo(() => statsOf(theirs), [theirs]);
  const theirCities = useMemo(() => cities(theirs), [theirs]);
  return (
    <div className="stack-6">
      <div className="profile-head">
        <span className="avatar avatar-xl">{friend.firstName[0]}</span>
        <div>
          <h2 className="t-title-2">
            {friend.firstName} {friend.lastName}
          </h2>
          <p className="t-subhead muted">
            @{friend.username} · {friend.city}
          </p>
        </div>
      </div>
      <div className="stat-row">
        <div className="stat">
          <span className="t-stat">{st.countries}</span>
          <span className="t-footnote muted">Länder</span>
        </div>
        <div className="stat">
          <span className="t-stat">{st.cities}</span>
          <span className="t-footnote muted">Städte</span>
        </div>
        <div className="stat">
          <span className="t-stat">{st.sessions}</span>
          <span className="t-footnote muted">Plopp-Momente</span>
        </div>
      </div>
      <MapView cities={theirCities} height={240} label={`Sammlung von @${friend.username}`} />
      <div className="stack-3">
        <button
          className="btn btn-secondary"
          onClick={() => {
            if (confirm(`Freundschaft mit @${friend.username} beenden? Sie bekommen keine Nachricht.`)) {
              removeFriend(friend.id);
              onDone();
            }
          }}
        >
          Freundschaft beenden
        </button>
        <button
          className="btn btn-quiet danger"
          onClick={() => {
            if (confirm(`@${friend.username} sperren?`)) {
              blockUser(friend.id);
              onDone();
            }
          }}
        >
          Sperren
        </button>
      </div>
    </div>
  );
}
