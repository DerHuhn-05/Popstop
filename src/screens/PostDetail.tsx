// Geöffneter Beitrag (wie bei Instagram): großes Bild, Herz, alle Angaben und Kommentare.
import { useState } from 'react';
import type { Profile, Session } from '../domain/types';
import { addComment, deleteComment, toggleLike, useStore, userById } from '../data/store';
import { SlideOver } from '../components/SlideOver';
import { Avatar, KernelRating } from '../components/ui';
import { PhotoImg } from '../components/PhotoImg';
import { Icon, Mark } from '../components/Icon';
import { relTime } from '../lib/format';
import { askConfirm } from '../components/Confirm';

const NONE: string[] = [];
const NO_COMMENTS: never[] = [];

export function PostDetail({ session: s, author, mine, onClosed, onEdit }: { session: Session; author?: Profile; mine?: boolean; onClosed: () => void; onEdit?: () => void }) {
  const me = useStore((st) => st.account?.id ?? 'me');
  const likes = useStore((st) => st.likes[s.id]) ?? NONE;
  const comments = useStore((st) => st.comments[s.id]) ?? NO_COMMENTS;
  const [text, setText] = useState('');
  const d = s.details;
  const liked = likes.includes(me);
  const photo = d.photos[0];
  const name = mine ? 'Du' : `@${author?.username ?? ''}`;
  const tags = [...d.vibes, d.placeType, d.flavor].filter(Boolean) as string[];

  return (
    <SlideOver onClosed={onClosed}>
      {(close) => (
        <div className="detail">
          <div className="detail-bar">
            <button className="icon-btn" onClick={close} aria-label="Zurück">
              <Icon name="chevron" size={22} style={{ transform: 'rotate(180deg)' }} />
            </button>
            <h2 className="t-headline">Plopp-Moment</h2>
            {mine && onEdit ? (
              <button className="icon-btn" onClick={onEdit} aria-label="Bearbeiten oder löschen">
                <Icon name="edit" size={22} />
              </button>
            ) : (
              <span className="icon-btn" aria-hidden="true" />
            )}
          </div>
          <div className="detail-scroll">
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
            {photo ? (
              <PhotoImg photo={photo} className="detail-photo" alt={photo.alt ?? 'Foto'} zoom={false} />
            ) : (
              <div className="detail-photo is-placeholder" role="img" aria-label="Kein Foto">
                <Mark size={120} color="var(--kernel)" />
              </div>
            )}
            <div className="post-body">
              <div className="post-actions">
                <button className={`social-btn${liked ? ' is-on' : ''}`} aria-pressed={liked} onClick={() => toggleLike(s.id)}>
                  <Icon name="like" size={26} selected={liked} />
                  {likes.length > 0 && <span className="t-counter">{likes.length}</span>}
                  <span className="sr-only">Like</span>
                </button>
                <span className="social-btn" aria-label={`${comments.length} Kommentare`}>
                  <Icon name="comment" size={26} />
                  {comments.length > 0 && <span className="t-counter">{comments.length}</span>}
                </span>
              </div>
              {(d.occasion || d.note) && (
                <p className="t-body">
                  {d.occasion && <strong>{d.occasion}.</strong>} {d.note}
                </p>
              )}
              {tags.length > 0 && (
                <ul className="tag-list" aria-label="Angaben">
                  {tags.map((t) => (
                    <li key={t} className="tag">{t}</li>
                  ))}
                </ul>
              )}
              <h3 className="t-headline detail-h">Kommentare</h3>
              {comments.length === 0 && <p className="t-subhead muted">Noch keine Kommentare.</p>}
              <div className="comments stack-3">
                {comments.map((c) => (
                  <div key={c.id} className="comment">
                    <span className="t-subhead">
                      <strong>{c.userId === me ? 'Du' : '@' + (userById(c.userId)?.username ?? 'unbekannt')}</strong> {c.text}
                    </span>
                    {c.userId === me && (
                      <button
                        className="link"
                        onClick={async () => {
                          if (await askConfirm('Dein Kommentar wird entfernt.', { title: 'Kommentar löschen?', ok: 'Löschen', danger: true })) deleteComment(s.id, c.id);
                        }}
                      >
                        Löschen
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <form
            className="detail-input"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) addComment(s.id, text.trim());
              setText('');
            }}
          >
            <input className="input" placeholder="Kommentar schreiben" value={text} onChange={(e) => setText(e.target.value)} aria-label="Kommentar" />
            <button className="btn btn-primary btn-sm" type="submit" disabled={!text.trim()}>Senden</button>
          </form>
        </div>
      )}
    </SlideOver>
  );
}
