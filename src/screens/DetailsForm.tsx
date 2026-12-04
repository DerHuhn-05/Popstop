// Angaben zum Plopp-Moment (wie im Prototyp): oben Kamera und Album, dann Gesamtnote, Vibe, Geschmack, Portion,
// Preis und eine FAQ-Liste zum Aufklappen (Wo bist du?, Detailbewertung, Wer war dabei?, Notiz, Mehr Angaben).
import { useState } from 'react';
import type { Photo, Profile, SessionDetails } from '../domain/types';
import { DETAIL_RATINGS, DUDS, FLAVORS, MAX_VIBES, NOTE_MAX, ORIGINS, PHOTOS_MAX, PLACE_TYPES, SIZES, VIBES } from '../domain/options';
import { ChipGroup, KernelRating } from '../components/ui';
import { Icon } from '../components/Icon';
import { PhotoImg } from '../components/PhotoImg';
import { uid } from '../lib/format';
import { shrinkImage as shrink } from '../lib/image';
import { useStore } from '../data/store';

const one = <T extends string>(v?: T) => (v ? [v] : []);
// `name` macht aus den Zeilen eine Gruppe, in der nur eine offen ist (neuere Browser).
const FAQ = { name: 'faq' } as Record<string, string>;

/** Fünf Punkte zum Antippen (1 bis 5), gelb bis zur Bewertung. Nochmal auf denselben Punkt tippen setzt zurück. */
function DotRating({ label, value, onChange }: { label: string; value?: number; onChange: (v: number | undefined) => void }) {
  return (
    <div className="dot-rating" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${label} ${n} von 5`} onClick={() => onChange(value === n ? undefined : n)}>
          <span className={(value ?? 0) >= n ? 'is-on' : ''} />
        </button>
      ))}
    </div>
  );
}

export function DetailsForm({
  value, onChange, currency, friends,
}: { value: SessionDetails; onChange: (d: SessionDetails) => void; currency: string; friends: Profile[] }) {
  const d = value;
  const up = (p: Partial<SessionDetails>) => onChange({ ...d, ...p });
  const [priceText, setPriceText] = useState(() => (d.price ? String(d.price.amount).replace('.', ',') : ''));

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    const room = PHOTOS_MAX - d.photos.length;
    const added: Photo[] = [];
    for (const f of [...files].slice(0, room)) {
      try {
        added.push({ id: uid(), dataUrl: await shrink(f) });
      } catch {
        /* nicht lesbares Bild überspringen */
      }
    }
    up({ photos: [...d.photos, ...added] });
  };

  const rated = DETAIL_RATINGS.map((r) => d.ratings?.[r.key]).filter((v): v is number => typeof v === 'number');
  const avg = rated.length ? `Ø ${(rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(1).replace('.', ',')} von 5` : 'Nicht bewertet';
  const space = useStore((st) => (st.cloud ? st.photoSpace : undefined));
  const noSpace = space !== undefined && space <= 0;
  const full = d.photos.length >= PHOTOS_MAX || noSpace;

  return (
    <div className="stack-6">
      {space !== undefined && space <= 50 && (
        <p className={`t-footnote ${noSpace ? 'danger' : 'warn'}`} role={noSpace ? 'alert' : 'status'}>
          {noSpace ? 'Der Speicher für Fotos ist voll. Neue Fotos gehen gerade nicht, der Plopp-Moment lässt sich trotzdem speichern.' : `Der Speicher für Fotos ist fast voll: Es passen nur noch etwa ${space} Fotos hinein.`}
        </p>
      )}
      <div className="photo-tiles" data-tour="photo">
        <label className={`photo-tile photo-tile-primary${full ? ' is-disabled' : ''}`}>
          <Icon name="camera" size={32} />
          <span>Kamera</span>
          <input type="file" accept="image/*" capture="environment" hidden disabled={full} onChange={(e) => addPhotos(e.target.files)} />
        </label>
        <label className={`photo-tile${full ? ' is-disabled' : ''}`}>
          <Icon name="album" size={32} />
          <span>Foto aus Album</span>
          <input type="file" accept="image/*" hidden disabled={full} onChange={(e) => addPhotos(e.target.files)} />
        </label>
      </div>
      {d.photos.length > 0 && (
        <div className="photos">
          {d.photos.map((p) => (
            <figure key={p.id} className="photo">
              <PhotoImg photo={p} />
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => up({ photos: d.photos.filter((x) => x.id !== p.id) })}>
                Entfernen
              </button>
            </figure>
          ))}
        </div>
      )}

      <div className="note-card" data-tour="rating">
        <div className="t-headline">Gesamtnote</div>
        <KernelRating label="Gesamtnote" size={40} value={d.rating} onChange={(rating) => up({ rating })} />
      </div>

      <ChipGroup label="Vibe" options={VIBES} value={d.vibes as (typeof VIBES)[number][]} onChange={(v) => up({ vibes: v })} max={MAX_VIBES} />

      <div className="stack-3">
        <ChipGroup label="Geschmack" options={FLAVORS} value={one(d.flavor as (typeof FLAVORS)[number])} onChange={(v) => up({ flavor: v[0] })} />
        {d.flavor === 'Sonstiges' && (
          <input className="input input-accent" aria-label="Anderer Geschmack" placeholder="Welcher Geschmack? Direkt eintippen" maxLength={60} value={d.flavorOther ?? ''} onChange={(e) => up({ flavorOther: e.target.value || undefined })} />
        )}
      </div>

      <ChipGroup label="Portion" options={SIZES} value={one(d.size as (typeof SIZES)[number])} onChange={(v) => up({ size: v[0] })} />

      <label className="between price-row">
        <span className="t-headline">Preis</span>
        <span className="price-input">
          <input
            inputMode="decimal"
            aria-label={`Preis in ${d.price?.currency ?? currency}`}
            placeholder="0,00"
            value={priceText}
            onChange={(e) => {
              // Der Text bleibt, wie getippt (auch „12,“), nur der Betrag wird daraus gelesen.
              const t = e.target.value.replace(/[^\d.,]/g, '');
              setPriceText(t);
              const n = parseFloat(t.replace(',', '.'));
              up({ price: Number.isFinite(n) && n >= 0 ? { amount: n, currency: d.price?.currency ?? currency } : undefined });
            }}
          />
          <span aria-hidden="true">{d.price?.currency ?? currency}</span>
        </span>
      </label>

      <div className="faq" data-tour="faq">
        <details className="acc" {...FAQ}>
          <summary>
            <span>Wo bist du?</span>
            <span className="val">{d.placeType === 'Sonstiges' && d.placeOther ? d.placeOther : d.placeType || 'Auswählen'}</span>
          </summary>
          <div className="stack-3">
            <div className="place-tiles">
              {PLACE_TYPES.map((p) => {
                const on = d.placeType === p;
                return (
                  <button key={p} type="button" className={`place-tile${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => up({ placeType: on ? undefined : p })}>
                    <span className="place-dot" aria-hidden="true">{on ? '✓' : ''}</span>
                    <span>{p}</span>
                  </button>
                );
              })}
            </div>
            {d.placeType === 'Sonstiges' && (
              <input className="input input-accent" aria-label="Anderer Ort" placeholder="Wo bist du? Direkt eintippen" maxLength={60} value={d.placeOther ?? ''} onChange={(e) => up({ placeOther: e.target.value || undefined })} />
            )}
          </div>
        </details>

        <details className="acc" {...FAQ}>
          <summary>
            <span>Detailbewertung</span>
            <span className="val">{avg}</span>
          </summary>
          <ul className="dot-list">
            {DETAIL_RATINGS.map((r) => (
              <li key={r.key}>
                <span className="t-subhead grow">{r.label}</span>
                <DotRating label={r.label} value={d.ratings?.[r.key]} onChange={(v) => up({ ratings: { ...d.ratings, [r.key]: v } })} />
              </li>
            ))}
          </ul>
        </details>

        <details className="acc" {...FAQ}>
          <summary>
            <span>Wer war dabei?</span>
            <span className="val">{d.friends.length ? d.friends.map((f) => '@' + f).join(', ') : 'Niemand'}</span>
          </summary>
          {friends.length === 0 ? (
            <p className="t-subhead muted">Noch keine Freunde zur Auswahl.</p>
          ) : (
            <>
              <div className="friend-pick">
                {friends.map((f) => {
                  const on = d.friends.includes(f.username);
                  return (
                    <button key={f.id} type="button" className={`friend-pick-item${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => up({ friends: on ? d.friends.filter((x) => x !== f.username) : [...d.friends, f.username] })}>
                      <span className="avatar">{f.firstName[0]}</span>
                      <span className="t-caption">{f.firstName}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </details>

        <details className="acc" {...FAQ}>
          <summary>
            <span>Notiz</span>
            <span className="val">{d.note ? `${d.note.length}/${NOTE_MAX}` : ''}</span>
          </summary>
          <textarea className="input" rows={3} maxLength={NOTE_MAX} placeholder="Was war besonders?" value={d.note ?? ''} onChange={(e) => up({ note: e.target.value || undefined })} />
        </details>

        <details className="acc" {...FAQ}>
          <summary>
            <span>Mehr Angaben</span>
            <span className="val">{[d.origin, d.duds, d.occasion].filter(Boolean).length ? 'ausgefüllt' : ''}</span>
          </summary>
          <div className="stack-6">
            <ChipGroup label="Herkunft" options={ORIGINS} value={one(d.origin as (typeof ORIGINS)[number])} onChange={(v) => up({ origin: v[0] })} />
            <ChipGroup label="Blindgänger" options={DUDS} value={one(d.duds as (typeof DUDS)[number])} onChange={(v) => up({ duds: v[0] })} />
            <label className="field">
              <span className="t-headline">Film, Spiel oder Anlass</span>
              <input className="input" maxLength={120} value={d.occasion ?? ''} onChange={(e) => up({ occasion: e.target.value || undefined })} />
            </label>
          </div>
        </details>
      </div>
    </div>
  );
}
