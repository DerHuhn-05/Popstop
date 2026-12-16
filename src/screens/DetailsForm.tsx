// Angaben zum Plopp-Moment. Oben die Pflicht (Foto und Gesamtnote, mit „Pflicht“ gekennzeichnet), darunter alles Freiwillige
// in wenigen Zeilen zum Aufklappen. Statt Wänden aus Chips gibt es Auswahlfelder und Regler.
import { useState, type ReactNode } from 'react';
import type { Photo, Profile, SessionDetails } from '../domain/types';
import { AGAIN, DETAIL_RATINGS, DUDS, FLAVORS, MAX_VIBES, NOTE_MAX, ORIGINS, PHOTOS_MAX, PLACE_TYPES, SIZES, VIBES, missingRequired } from '../domain/options';
import { ChipGroup, KernelRating } from '../components/ui';
import { Icon } from '../components/Icon';
import { PhotoImg } from '../components/PhotoImg';
import { uid } from '../lib/format';
import { shrinkImage as shrink } from '../lib/image';
import { useStore } from '../data/store';

// `name` macht aus den Zeilen eine Gruppe, in der nur eine offen ist (neuere Browser).
const FAQ = { name: 'faq' } as Record<string, string>;

/** Pflicht-Kennzeichnung neben einer Überschrift. */
function Req({ show }: { show: boolean }) {
  return show ? <span className="req" role="img" aria-label="Pflichtangabe" title="Pflichtangabe">!</span> : null;
}

/** Regler von 1 bis 5 mit Beschriftung an beiden Enden. Solange er nicht angefasst wurde, ist er grau („–“). */
function Slider5({ label, low, high, value, onChange }: { label: string; low: string; high: string; value?: number; onChange: (v: number | undefined) => void }) {
  return (
    <div className="slide">
      <div className="slide-head">
        <span className="t-subhead">{label}</span>
        {value === undefined ? (
          <span className="t-footnote muted">nicht bewertet</span>
        ) : (
          <span className="slide-val">
            <span className="t-footnote muted">{value} von 5</span>
            <button type="button" className="clear-btn" onClick={() => onChange(undefined)} aria-label={`${label} zurücksetzen`}>
              <Icon name="close" size={16} />
            </button>
          </span>
        )}
      </div>
      <input
        type="range" min={1} max={5} step={1} value={value ?? 3} className={value === undefined ? 'is-unset' : ''}
        aria-label={label} aria-valuetext={value === undefined ? 'nicht bewertet' : `${value} von 5`}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={(e) => value === undefined && onChange(Number(e.currentTarget.value))}
      />
      <div className="slide-ends t-footnote muted">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

/** Auswahlfeld statt einer Wand aus Chips (öffnet auf dem Handy die Auswahl des Geräts). */
function Pick<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value?: string; onChange: (v: T | undefined) => void }) {
  return (
    <label className="field">
      <span className="t-subhead">{label}</span>
      <select className="input" value={value ?? ''} onChange={(e) => onChange((e.target.value || undefined) as T | undefined)}>
        <option value="">Nicht angegeben</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

function Acc({ title, val, onReset, children }: { title: string; val?: ReactNode; onReset: () => void; children: ReactNode }) {
  return (
    <details className="acc" {...FAQ}>
      <summary>
        <span>{title}</span>
        <span className="val">{val}</span>
      </summary>
      <div className="stack-6">
        {children}
        {val ? (
          <button type="button" className="btn btn-secondary btn-sm acc-reset" onClick={onReset}>
            <Icon name="close" size={16} /> Diesen Abschnitt zurücksetzen
          </button>
        ) : null}
      </div>
    </details>
  );
}

export function DetailsForm({
  value, onChange, currency, friends, required, showErrors,
}: {
  value: SessionDetails; onChange: (d: SessionDetails) => void; currency: string; friends: Profile[];
  /** 'show': „Pflicht“ und „Optional“ kennzeichnen. 'enforce': dazu fehlende Pflichtangaben melden (neuer Plopp). Ohne: schlichtes Formular (Bearbeiten). */
  required?: 'show' | 'enforce'; showErrors?: boolean;
}) {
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

  const marks = !!required;
  const miss = required ? missingRequired(d, !noSpace) : [];
  const err = (k: 'photo' | 'rating') => required === 'enforce' && showErrors && miss.includes(k);
  const vibeVal = d.vibes.length ? d.vibes.join(', ') : '';

  return (
    <div className="stack-6">
      {space !== undefined && space <= 50 && (
        <p className={`t-footnote ${noSpace ? 'danger' : 'warn'}`} role={noSpace ? 'alert' : 'status'}>
          {noSpace ? 'Der Speicher für Fotos ist voll. Neue Fotos gehen gerade nicht, der Plopp-Moment lässt sich trotzdem speichern.' : `Der Speicher für Fotos ist fast voll: Es passen nur noch etwa ${space} Fotos hinein.`}
        </p>
      )}

      <section className="stack-3" aria-label="Pflichtangaben">
        <div className="stack-3" data-missing={err('photo') ? '' : undefined}>
          <div className="between">
            <span className="t-headline">Foto <Req show={marks && !noSpace} /></span>
          </div>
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
          {err('photo') && <p className="t-footnote danger" role="alert">Bitte füge ein Foto hinzu.</p>}
        </div>

        <div className={`note-card${err('rating') ? ' has-error' : ''}`} data-tour="rating" data-missing={err('rating') ? '' : undefined}>
          <div className="t-headline">Gesamtnote <Req show={marks} /></div>
          <KernelRating label="Gesamtnote" size={40} value={d.rating} onChange={(rating) => up({ rating })} />
          {err('rating') && <p className="t-footnote danger" role="alert">Bitte vergib eine Gesamtnote.</p>}
        </div>
      </section>

      <section className="stack-3" aria-label="Freiwillige Angaben">
        {marks && (
          <div>
            <h3 className="sect t-footnote">Optional</h3>
            <p className="t-footnote muted">Alles hier ist freiwillig. Nimm dir, was du magst.</p>
          </div>
        )}
        <div className="faq" data-tour="faq">
          <Acc title="Ort und Stimmung" onReset={() => up({ placeType: undefined, placeOther: undefined, vibes: [] })} val={[d.placeType === 'Sonstiges' && d.placeOther ? d.placeOther : d.placeType, vibeVal].filter(Boolean).join(' · ') || undefined}>
            <Pick label="Wo bist du?" options={PLACE_TYPES} value={d.placeType} onChange={(v) => up({ placeType: v })} />
            {d.placeType === 'Sonstiges' && (
              <input className="input input-accent" aria-label="Anderer Ort" placeholder="Wo bist du? Direkt eintippen" maxLength={60} value={d.placeOther ?? ''} onChange={(e) => up({ placeOther: e.target.value || undefined })} />
            )}
            <ChipGroup label="Stimmung" options={VIBES} value={d.vibes as (typeof VIBES)[number][]} onChange={(v) => up({ vibes: v })} max={MAX_VIBES} />
          </Acc>

          <Acc title="Geschmack und Portion" onReset={() => up({ flavor: undefined, flavorOther: undefined, size: undefined, sweetSalty: undefined, origin: undefined, duds: undefined })} val={[d.flavor === 'Sonstiges' && d.flavorOther ? d.flavorOther : d.flavor, d.size].filter(Boolean).join(' · ') || undefined}>
            <div className="field-row">
              <Pick label="Geschmack" options={FLAVORS} value={d.flavor} onChange={(v) => up({ flavor: v })} />
              <Pick label="Portion" options={SIZES} value={d.size} onChange={(v) => up({ size: v })} />
            </div>
            {d.flavor === 'Sonstiges' && (
              <input className="input input-accent" aria-label="Anderer Geschmack" placeholder="Welcher Geschmack? Direkt eintippen" maxLength={60} value={d.flavorOther ?? ''} onChange={(e) => up({ flavorOther: e.target.value || undefined })} />
            )}
            <Slider5 label="Süß oder salzig?" low="süß" high="salzig" value={d.sweetSalty} onChange={(v) => up({ sweetSalty: v })} />
            <div className="field-row">
              <Pick label="Herkunft" options={ORIGINS} value={d.origin} onChange={(v) => up({ origin: v })} />
              <Pick label="Blindgänger" options={DUDS} value={d.duds} onChange={(v) => up({ duds: v })} />
            </div>
          </Acc>

          <Acc title="Detailbewertung" onReset={() => up({ ratings: {}, again: undefined })} val={rated.length ? avg : d.again ? 'Angaben' : undefined}>
            {DETAIL_RATINGS.map((r) => (
              <Slider5 key={r.key} label={r.label} low={r.low} high={r.high} value={d.ratings?.[r.key]} onChange={(v) => up({ ratings: { ...d.ratings, [r.key]: v } })} />
            ))}
            <fieldset className="field">
              <legend className="t-subhead">Würdest du es noch mal essen?</legend>
              <div className="seg3" role="radiogroup" aria-label="Noch mal essen">
                {AGAIN.map((a) => (
                  <button key={a.v} type="button" role="radio" aria-checked={d.again === a.v} className={d.again === a.v ? 'is-on' : ''} onClick={() => up({ again: d.again === a.v ? undefined : a.v })}>
                    {a.label}
                  </button>
                ))}
              </div>
            </fieldset>
          </Acc>

          <Acc title="Preis und Anlass" onReset={() => { setPriceText(''); up({ price: undefined, occasion: undefined }); }} val={[d.price ? `${priceText} ${d.price.currency}` : '', d.occasion ?? ''].filter(Boolean).join(' · ') || undefined}>
            <label className="between price-row">
              <span className="t-subhead">Preis</span>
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
            <label className="field">
              <span className="t-subhead">Film, Spiel oder Anlass</span>
              <input className="input" maxLength={120} value={d.occasion ?? ''} onChange={(e) => up({ occasion: e.target.value || undefined })} />
            </label>
          </Acc>

          <Acc title="Wer war dabei, Notiz" onReset={() => up({ friends: [], note: undefined })} val={[d.friends.length ? d.friends.map((f) => '@' + f).join(', ') : '', d.note ? 'Notiz' : ''].filter(Boolean).join(' · ') || undefined}>
            {friends.length === 0 ? (
              <p className="t-subhead muted">Noch keine Freunde zur Auswahl.</p>
            ) : (
              <div className="stack-3">
                <span className="t-subhead">Wer war dabei?</span>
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
              </div>
            )}
            <label className="field">
              <span className="t-subhead">Notiz</span>
              <textarea className="input" rows={3} maxLength={NOTE_MAX} placeholder="Was war besonders?" value={d.note ?? ''} onChange={(e) => up({ note: e.target.value || undefined })} />
            </label>
          </Acc>
        </div>
      </section>
    </div>
  );
}
