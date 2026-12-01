// Freiwillige Angaben zur Session: zuerst Vibe, dann Ort-Art, Geschmack und Note, der Rest aufklappbar.
import { useState } from 'react';
import type { Photo, SessionDetails } from '../domain/types';
import { DETAIL_RATINGS, DUDS, FLAVORS, MAX_VIBES, NOTE_MAX, ORIGINS, PHOTOS_MAX, PLACE_TYPES, SIZES, VIBES } from '../domain/options';
import { ChipGroup, Chip, KernelRating } from '../components/ui';
import { Icon } from '../components/Icon';
import { uid } from '../lib/format';
import type { Profile } from '../domain/types';

const one = <T extends string>(v?: T) => (v ? [v] : []);

/** Foto verkleinern und neu kodieren: entfernt dabei den Aufnahmeort (EXIF). */
async function shrink(file: File, max = 1024): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.72);
}

export function DetailsForm({
  value, onChange, currency, friends,
}: { value: SessionDetails; onChange: (d: SessionDetails) => void; currency: string; friends: Profile[] }) {
  const [more, setMore] = useState(false);
  const d = value;
  const up = (p: Partial<SessionDetails>) => onChange({ ...d, ...p });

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

  return (
    <div className="stack-6">
      <ChipGroup label="Vibe" options={VIBES} value={d.vibes as (typeof VIBES)[number][]} onChange={(v) => up({ vibes: v })} max={MAX_VIBES} />
      <ChipGroup label="Ort-Art" options={PLACE_TYPES} value={one(d.placeType as (typeof PLACE_TYPES)[number])} onChange={(v) => up({ placeType: v[0] })} />
      <ChipGroup label="Geschmack" options={FLAVORS} value={one(d.flavor as (typeof FLAVORS)[number])} onChange={(v) => up({ flavor: v[0] })} />
      <div className="field">
        <div className="t-headline">Note</div>
        <KernelRating label="Note" value={d.rating} onChange={(rating) => up({ rating })} />
      </div>

      <button type="button" className="btn btn-quiet" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? 'Weniger anzeigen' : 'Mehr Details hinzufügen'}
      </button>

      {more && (
        <div className="stack-6">
          <div className="field">
            <div className="t-headline">Genauer bewerten</div>
            {DETAIL_RATINGS.map((r) => (
              <div key={r.key} className="rating-row">
                <span className="t-subhead">{r.label}</span>
                <KernelRating
                  label={r.label}
                  size={24}
                  value={d.ratings?.[r.key]}
                  onChange={(v) => up({ ratings: { ...d.ratings, [r.key]: v } })}
                />
              </div>
            ))}
          </div>
          <ChipGroup label="Größe" options={SIZES} value={one(d.size as (typeof SIZES)[number])} onChange={(v) => up({ size: v[0] })} />
          <ChipGroup label="Herkunft" options={ORIGINS} value={one(d.origin as (typeof ORIGINS)[number])} onChange={(v) => up({ origin: v[0] })} />
          <label className="field">
            <span className="t-headline">Preis ({d.price?.currency ?? currency})</span>
            <input
              className="input"
              inputMode="decimal"
              placeholder="z. B. 5,50"
              value={d.price ? String(d.price.amount).replace('.', ',') : ''}
              onChange={(e) => {
                const n = parseFloat(e.target.value.replace(',', '.'));
                up({ price: Number.isFinite(n) && n >= 0 ? { amount: n, currency: d.price?.currency ?? currency } : undefined });
              }}
            />
          </label>
          <ChipGroup label="Blindgänger" options={DUDS} value={one(d.duds as (typeof DUDS)[number])} onChange={(v) => up({ duds: v[0] })} />
          <label className="field">
            <span className="t-headline">Film, Spiel oder Anlass</span>
            <input className="input" maxLength={120} value={d.occasion ?? ''} onChange={(e) => up({ occasion: e.target.value || undefined })} />
          </label>
          {friends.length > 0 && (
            <fieldset className="field">
              <legend className="t-headline">Begleitung</legend>
              <div className="chips">
                {friends.map((f) => (
                  <Chip
                    key={f.id}
                    selected={d.friends.includes(f.username)}
                    onClick={() => up({ friends: d.friends.includes(f.username) ? d.friends.filter((x) => x !== f.username) : [...d.friends, f.username] })}
                  >
                    @{f.username}
                  </Chip>
                ))}
              </div>
              <span className="t-footnote muted">Markierte Freunde erscheinen erst, wenn sie es bestätigen.</span>
            </fieldset>
          )}
          <label className="field">
            <span className="t-headline">Notiz</span>
            <textarea className="input" rows={3} maxLength={NOTE_MAX} value={d.note ?? ''} onChange={(e) => up({ note: e.target.value || undefined })} />
            <span className="t-caption muted counter-right">{(d.note ?? '').length}/{NOTE_MAX}</span>
          </label>
          <div className="field">
            <span className="t-headline">Fotos</span>
            <div className="photos">
              {d.photos.map((p) => (
                <figure key={p.id} className="photo">
                  <img src={p.dataUrl} alt={p.alt ?? ''} />
                  <input
                    className="input input-sm"
                    placeholder="Bildbeschreibung (optional)"
                    value={p.alt ?? ''}
                    onChange={(e) => up({ photos: d.photos.map((x) => (x.id === p.id ? { ...x, alt: e.target.value || undefined } : x)) })}
                  />
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => up({ photos: d.photos.filter((x) => x.id !== p.id) })}>
                    Entfernen
                  </button>
                </figure>
              ))}
              {d.photos.length < PHOTOS_MAX && (
                <label className="photo-add">
                  <Icon name="camera" />
                  <span>Foto hinzufügen</span>
                  <input type="file" accept="image/*" multiple hidden onChange={(e) => addPhotos(e.target.files)} />
                </label>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
