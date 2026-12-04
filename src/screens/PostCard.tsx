// Beitrag im Feed: Kopfzeile, großes Bild, Herz und Kommentare, Beschreibung, Tags (wie im Prototyp).
import { useState } from 'react';
import type { Profile, Session } from '../domain/types';
import { EditSession } from './EditSession';
import { PostDetail } from './PostDetail';
import { relTime } from '../lib/format';
import { toggleLike, useStore } from '../data/store';
import { Avatar, KernelRating } from '../components/ui';
import { PhotoImg } from '../components/PhotoImg';
import { Icon, Mark } from '../components/Icon';

const GRADIENTS = [
  'linear-gradient(135deg, #FFC83D, #FF9A3D)',
  'linear-gradient(135deg, #ECE9FF, #B9B0FF)',
  'linear-gradient(135deg, #FFF0C2, #FFD56B)',
  'linear-gradient(135deg, #17141C, #3D2BFF)',
];
const NONE: string[] = [];

function pick(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return GRADIENTS[h % GRADIENTS.length];
}

export function PostCard({ session: s, author, mine }: { session: Session; author?: Profile; mine?: boolean }) {
  const me = useStore((st) => st.account?.id ?? 'me');
  const [editing, setEditing] = useState(false);
  const [detail, setDetail] = useState(false);
  const likes = useStore((st) => st.likes[s.id]) ?? NONE;
  const comments = useStore((st) => st.comments[s.id]?.length ?? 0);
  const d = s.details;
  const liked = likes.includes(me);
  const tags = [...d.vibes, d.placeType, d.flavor].filter(Boolean) as string[];
  const title = d.occasion || (d.placeType ? `${d.placeType}` : s.place.city);
  const name = mine ? 'Du' : `@${author?.username ?? ''}`;
  const photo = d.photos[0];
  return (
    <article className="post">
      <header className="post-head">
        <Avatar name={author?.firstName ?? name} src={author?.avatar} />
        <div className="grow">
          <div className="t-headline">{name}</div>
          <div className="t-footnote muted">
            {s.place.city}, {s.place.country} · {relTime(s.at)}
            {s.late && ' · Nachtrag'}
          </div>
        </div>
        {typeof d.rating === 'number' && <KernelRating label="Note" value={d.rating} size={16} />}
      </header>
      <button type="button" className="photo-open" onClick={() => setDetail(true)} aria-label={`Beitrag öffnen: ${title}`}>
        {photo ? (
          <PhotoImg photo={photo} className="post-photo" alt={photo.alt ?? `Foto: ${title}`} zoom={false} />
        ) : (
          <div className="post-photo is-placeholder" aria-hidden="true" style={{ background: pick(s.id) }}>
            <Mark size={120} color="var(--kernel)" />
          </div>
        )}
      </button>
      <div className="post-body">
        <div className="post-actions">
          <button className={`social-btn${liked ? ' is-on' : ''}`} aria-pressed={liked} onClick={() => toggleLike(s.id)}>
            <Icon name="like" size={22} selected={liked} />
            {likes.length > 0 && <span className="t-counter">{likes.length}</span>}
            <span className="sr-only">Like</span>
          </button>
          <button className="social-btn" onClick={() => setDetail(true)} aria-label={`${comments} Kommentare, Beitrag öffnen`}>
            <Icon name="comment" size={22} />
            {comments > 0 && <span className="t-counter">{comments}</span>}
          </button>
          {mine && (
            <button className="icon-btn post-edit" onClick={() => setEditing(true)} aria-label="Plopp-Moment bearbeiten oder löschen">
              <Icon name="edit" size={22} />
            </button>
          )}
        </div>
        {(d.occasion || d.note) && (
          <p className="t-subhead">
            {d.occasion && <strong>{d.occasion}.</strong>} {d.note}
          </p>
        )}
        {tags.length > 0 && (
          <ul className="tag-list" aria-label="Angaben">
            {tags.map((t) => (
              <li key={t} className="tag">
                {t}
              </li>
            ))}
          </ul>
        )}
      </div>
      {detail && <PostDetail session={s} author={author} mine={mine} onClosed={() => setDetail(false)} onEdit={() => setEditing(true)} />}
      {editing && <EditSession session={s} onClose={() => setEditing(false)} />}
    </article>
  );
}
