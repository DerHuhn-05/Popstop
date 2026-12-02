import type { Profile, Session } from '../domain/types';
import { PRIVATE_PLACE_TYPES } from '../domain/options';
import { relTime, fmtMoney } from '../lib/format';
import { KernelRating } from '../components/ui';
import { Icon } from '../components/Icon';
import type { ReactNode } from 'react';

export function SessionCard({ session: s, author, children, onClick }: { session: Session; author?: Profile; children?: ReactNode; onClick?: () => void }) {
  const d = s.details;
  const tags = [...d.vibes, d.placeType, d.flavor].filter(Boolean) as string[];
  // Zuhause / Bei Freunden: auch für Freunde nur die Stadt, nie ein Punkt.
  const where = `${s.place.city}, ${s.place.country}`;
  const Tag = onClick ? 'button' : 'article';
  return (
    <Tag className={`card session-card${onClick ? ' is-tappable' : ''}`} onClick={onClick}>
      <div className="session-top">
        <div className="avatar" aria-hidden="true">
          {author ? author.firstName[0] : <Icon name="popcorn" size={20} />}
        </div>
        <div className="grow">
          <div className="t-headline">{author ? `@${author.username}` : where}</div>
          <div className="t-footnote muted">
            {author ? `${where} · ` : ''}
            {relTime(s.at)}
            {s.late && ' · Nachtrag'}
            {author && d.placeType && PRIVATE_PLACE_TYPES.includes(d.placeType) ? ' · nur Stadt sichtbar' : ''}
          </div>
        </div>
        {typeof d.rating === 'number' && <KernelRating label="Note" value={d.rating} size={18} />}
      </div>
      {tags.length > 0 && (
        <ul className="tag-list" aria-label="Angaben">
          {tags.map((t) => (
            <li key={t} className="tag">
              {t}
            </li>
          ))}
        </ul>
      )}
      {(d.occasion || d.note || d.price) && (
        <p className="t-subhead">
          {d.occasion && <span>{d.occasion}</span>}
          {d.occasion && d.note && ' · '}
          {d.note}
          {d.price && <span className="muted"> · {fmtMoney(d.price.amount, d.price.currency)}</span>}
        </p>
      )}
      {d.photos.length > 0 && (
        <div className="photo-strip">
          {d.photos.map((p) => (
            <img key={p.id} src={p.dataUrl} alt={p.alt ?? 'Foto zur Session'} />
          ))}
        </div>
      )}
      {d.friends.length > 0 && (
        <p className="t-footnote muted">
          {author ? 'mit' : 'Markiert:'} {d.friends.map((f) => '@' + f).join(', ')}
          {!author && ' (wartet auf Bestätigung)'}
        </p>
      )}
      {children}
    </Tag>
  );
}
