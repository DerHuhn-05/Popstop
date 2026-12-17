// „Isst du gerade Popcorn?“ → Ja: Standort → Stadt, Region, Land → Sammlung → freiwillig Vibe & Co.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Photo, Place, Profile, Session, SessionDetails } from '../domain/types';
import { Sheet } from '../components/ui';
import { Icon } from '../components/Icon';
import { DetailsForm } from './DetailsForm';
import { checkIn, getState, practiceResult, previewCheckIn, sayNo, undoCheckIn, updateDetails, useStore, StorageFullError, type CheckInResult } from '../data/store';
import { locate, LOCATE_ERRORS } from '../lib/location';
import { canUndo, formatCountdown, RULES } from '../domain/rules';
import { currencyOf } from '../domain/geo';
import { cities } from '../domain/stats';
import type { BadgeDef } from '../domain/badges';
import { endPractice } from '../lib/tour';
import { missingRequired } from '../domain/options';
import { askConfirm } from '../components/Confirm';
import { photoTakenAt, shrinkImage } from '../lib/image';
import { uid } from '../lib/format';

export type FlowMode = 'ask' | 'button' | 'late' | 'practice';

type Step =
  | { k: 'ask' }
  | { k: 'locating' }
  | { k: 'error'; msg: string }
  | { k: 'late' }
  | { k: 'done'; result: Extract<CheckInResult, { ok: true }>; committed: boolean };

const DEMO_PLACES: Place[] = [
  { countryCode: 'DE', country: 'Deutschland', region: 'Berlin', city: 'Berlin', lat: 52.524, lon: 13.411 },
  { countryCode: 'PT', country: 'Portugal', region: 'Lissabon', city: 'Lissabon', lat: 38.717, lon: -9.133 },
  { countryCode: 'JP', country: 'Japan', region: 'Tokio', city: 'Tokio', lat: 35.69, lon: 139.692 },
  { countryCode: 'US', country: 'Vereinigte Staaten', region: 'New York', city: 'New York', lat: 40.714, lon: -74.006 },
  { countryCode: 'BR', country: 'Brasilien', region: 'Rio de Janeiro', city: 'Rio de Janeiro', lat: -22.903, lon: -43.208 },
];

function headline(r: Extract<CheckInResult, { ok: true }>): string {
  const { novelty: n, session: s } = r;
  if (n.newCountry && !s.late) return `Pop! ${s.place.country} ist neu in deiner Sammlung.`;
  if (n.newCity) return `Pop! ${s.place.city} ist neu in deiner Sammlung.`;
  return `Dein ${n.nthHere}. Popcorn in ${s.place.city}.`;
}

export function CheckInFlow({ mode, onClose, onEditingChange, onToast, inline }: {
  inline?: boolean; // auf der Startseite statt des Feeds, nicht als Fenster
  mode: FlowMode;
  onClose: () => void;
  onEditingChange: (editing: boolean) => void;
  onToast: (t: string) => void;
}) {
  const demo = useStore((s) => s.demo);
  const friends = useStore((s) => s.friends);
  const sessions = useStore((s) => s.sessions);
  const [step, setStep] = useState<Step>(mode === 'practice' ? { k: 'locating' } : mode === 'late' ? { k: 'late' } : mode === 'button' ? { k: 'locating' } : { k: 'ask' });
  const [details, setDetails] = useState<SessionDetails | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    onEditingChange(step.k === 'done');
  }, [step.k, onEditingChange]);

  const cancelled = useRef(false); // abgebrochen, bevor der Ort da war
  const committedId = useRef<string | null>(null); // Plopp ist gespeichert (nach „Fertig“ oder beim Nachtragen)
  const initialDetails = useRef('');
  const [tried, setTried] = useState(false); // „Fertig“ wurde versucht: fehlende Pflichtangaben zeigen

  const finish = (r: CheckInResult, committed = true) => {
    if (cancelled.current) return;
    if (r.ok) {
      setStep({ k: 'done', result: r, committed });
      if (committed) committedId.current = r.session.id;
      setDetails(r.session.details);
      initialDetails.current = JSON.stringify(r.session.details);
    } else if (r.reason === 'cooldown') {
      setStep({ k: 'error', msg: `Nächster Plopp in ${formatCountdown(r.waitMs ?? 0)}.` });
    } else if (r.reason === 'late-close') {
      setStep({ k: 'error', msg: `Um diese Zeit hast du schon geploppt. Ein Nachtrag braucht ${RULES.cooldownMin} Minuten Abstand.` });
    } else {
      setStep({ k: 'error', msg: `Nachtragen geht nur bis ${RULES.lateMaxH} Stunden später.` });
    }
  };

  const run = async () => {
    setStep({ k: 'locating' });
    const res = await locate();
    if (cancelled.current) return;
    if (!res.ok) return setStep({ k: 'error', msg: LOCATE_ERRORS[res.reason] });
    // Noch nichts speichern: der Plopp zählt erst mit „Fertig“ (dann startet auch die Sperre für den nächsten).
    finish(previewCheckIn({ place: res.place, accuracy: res.accuracy }), false);
  };

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (mode === 'button') run();
    if (mode === 'practice') finish(practiceResult(), false); // Übung: kein Standort, nichts wird gespeichert
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => {
    if (mode === 'practice') endPractice();
    cancelled.current = true;
    onEditingChange(false);
    onClose();
  };

  const save = () => {
    if (mode === 'practice') {
      onToast('Übung geschafft! Jetzt ploppst du richtig.');
      return close();
    }
    if (step.k === 'done' && details) {
      // Neuer Plopp: Foto und Gesamtnote sind Pflicht (das Foto nur, solange noch Platz im Foto-Speicher ist).
      if (!committedId.current) {
        const st = getState();
        const miss = missingRequired(details, !(st.cloud && st.photoSpace !== undefined && st.photoSpace <= 0));
        if (miss.length) {
          setTried(true);
          requestAnimationFrame(() => document.querySelector('[data-missing]')?.scrollIntoView({ block: 'center' }));
          onToast(miss.length === 2 ? 'Bitte füge ein Foto hinzu und vergib eine Gesamtnote.' : miss[0] === 'photo' ? 'Bitte füge ein Foto hinzu.' : 'Bitte vergib eine Gesamtnote.');
          return;
        }
      }
      try {
        let id = committedId.current;
        if (!id) {
          const r = checkIn({ place: step.result.session.place, accuracy: step.result.session.accuracy, at: step.result.session.at });
          if (!r.ok) {
            onToast(r.reason === 'cooldown' ? `Nächster Plopp in ${formatCountdown(r.waitMs ?? 0)}.` : 'Das hat nicht geklappt.');
            return close();
          }
          id = committedId.current = r.session.id;
        }
        const b = updateDetails(id, details);
        if (b.length) onToast(`Badge erreicht: ${b.map((x) => x.name).join(', ')}`);
        else onToast('Geploppt');
      } catch (e) {
        onToast(e instanceof StorageFullError ? 'Speicher voll. Entferne ein Foto und versuch es noch mal.' : 'Speichern hat nicht geklappt.');
        return;
      }
    }
    close();
  };

  /** Verwerfen: Bei einem noch nicht gespeicherten Plopp passiert nichts, es gibt auch keine Sperre. */
  const discard = async () => {
    const edited = details && JSON.stringify(details) !== initialDetails.current;
    if (edited && !(await askConfirm('Deine Angaben gehen verloren.', { title: 'Plopp verwerfen?', ok: 'Verwerfen', cancel: 'Weitermachen', danger: true }))) return;
    close();
  };

  const title = step.k === 'done' ? 'Geploppt' : step.k === 'late' ? 'Nachtragen' : 'Popcorn ploppen';

  const body = (
    <>
      {step.k === 'ask' && (
        <div className="ask">
          <div className="ask-art" aria-hidden="true">
            <Icon name="popcorn" size={72} selected />
          </div>
          <h2 className="t-title-1">Isst du gerade Popcorn?</h2>
          <div className="stack-3">
            <button className="btn btn-primary btn-lg" onClick={run} autoFocus>
              Ja, ploppen
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => {
                sayNo();
                close();
              }}
            >
              Nein
            </button>
          </div>
          <p className="t-footnote muted">Nach einem Nein fragen wir {RULES.noPauseMin / 60} Stunden nicht mehr.</p>
        </div>
      )}

      {step.k === 'locating' && (
        <div className="ask" aria-live="polite">
          <div className="pulse" aria-hidden="true">
            <Icon name="pin" size={48} />
          </div>
          <h2 className="t-title-2">Wo bist du gerade?</h2>
          <p className="t-subhead muted">Wir lösen deinen Standort in Stadt, Region und Land auf. Die genaue Position speichern wir nicht.</p>
          <button className="btn btn-secondary" onClick={close}>
            Abbrechen
          </button>
        </div>
      )}

      {step.k === 'error' && (
        <div className="ask">
          <h2 className="t-title-2">Kein Plopp</h2>
          <p className="t-body">{step.msg}</p>
          <div className="stack-3">
            <button className="btn btn-primary" onClick={run}>
              Noch mal versuchen
            </button>
            {demo && <DemoPlacePicker onPick={(p) => finish(previewCheckIn({ place: p, accuracy: 15 }), false)} />}
            {inline && (
              <button className="btn btn-quiet" onClick={close}>
                Abbrechen
              </button>
            )}
          </div>
        </div>
      )}

      {step.k === 'late' && <LatePicker sessions={sessions} onPick={(place, at, photo) => {
        const r = checkIn({ place, at, late: true });
        finish(r);
        if (r.ok && photo) setDetails({ ...r.session.details, photos: [photo] });
      }} />}

      {step.k === 'done' && details && (
        <DoneStep
          result={step.result}
          now={now}
          details={details}
          setDetails={setDetails}
          friends={friends}
          badges={step.result.badges}
          committed={step.committed}
          practice={mode === 'practice'}
          tried={tried}
          onDiscard={discard}
          onUndo={() => {
            if (undoCheckIn(step.result.session.id)) {
              onToast('Plopp zurückgenommen');
              close();
            }
          }}
          onSave={save}
        />
      )}
    </>
  );

  if (inline)
    return (
      <section className="card inline-card" aria-label={title}>
        <div className="inline-bar">
          <button className="icon-btn icon-btn-ring" onClick={step.k === 'done' ? discard : close} aria-label="Plopp abbrechen, nichts wird gespeichert">
            <Icon name="close" size={22} />
          </button>
        </div>
        {body}
      </section>
    );
  return (
    <Sheet open onClose={step.k === 'done' ? save : close} title={title} dismissable={step.k !== 'locating'}>
      {body}
    </Sheet>
  );
}

function DoneStep({ result, now, details, setDetails, friends, badges, committed, practice, tried, onDiscard, onUndo, onSave }: {
  result: Extract<CheckInResult, { ok: true }>;
  now: number;
  details: SessionDetails;
  setDetails: (d: SessionDetails) => void;
  friends: Profile[];
  badges: BadgeDef[];
  committed: boolean;
  practice: boolean;
  tried: boolean;
  onDiscard: () => void;
  onUndo: () => void;
  onSave: () => void;
}) {
  const s = result.session;
  const undoable = committed && canUndo(s, now);
  const undoLeft = s.createdAt + RULES.undoMin * 60_000 - now;
  return (
    <div className="stack-6">
      <div className="done-head">
        <div className="pop-burst" aria-hidden="true">
          <Icon name="check-in" size={56} selected />
          <span className="kernel k1" />
          <span className="kernel k2" />
          <span className="kernel k3" />
        </div>
        <h2 className="t-title-2">{practice ? 'Probe-Plopp' : headline(result)}</h2>
        <p className="t-subhead muted">
          {practice ? (
            'Nur zum Üben: Nichts wird gespeichert.'
          ) : (
            <>
              {s.place.city}, {s.place.region !== s.place.city ? `${s.place.region}, ` : ''}
              {s.place.country}
              {s.late && ' · Nachtrag'}
            </>
          )}
        </p>
        {badges.length > 0 && (
          <ul className="badge-pop" aria-label="Neu erreichte Badges">
            {badges.map((b) => (
              <li key={b.id} className="pill pill-ultra">
                <Icon name="badge" size={18} /> {b.name}
              </li>
            ))}
          </ul>
        )}
      </div>
      <DetailsForm value={details} onChange={setDetails} currency={currencyOf(s.place.countryCode)} friends={friends} required={practice ? 'show' : committed ? undefined : 'enforce'} showErrors={tried} />
      <div className="sheet-actions">
        <button className="btn btn-primary btn-lg" data-tour="done" onClick={onSave}>
          Fertig
        </button>
        {undoable && (
          <button className="btn btn-quiet" onClick={onUndo}>
            Fehlklick? Zurücknehmen ({formatCountdown(undoLeft)})
          </button>
        )}
        {!committed && (
          <button className="btn btn-quiet" onClick={onDiscard}>
            Abbrechen, nichts speichern
          </button>
        )}
      </div>
    </div>
  );
}

function DemoPlacePicker({ onPick }: { onPick: (p: Place) => void }) {
  return (
    <details className="demo-box">
      <summary className="t-subhead">Demo: Ort simulieren</summary>
      <p className="t-footnote muted">Nur im Demo-Modus. In der echten App gibt es ohne Standort keinen Plopp.</p>
      <div className="chips">
        {DEMO_PLACES.map((p) => (
          <button key={p.city} className="chip" onClick={() => onPick(p)}>
            {p.city}
          </button>
        ))}
      </div>
    </details>
  );
}

function toLocalInput(ms: number) {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

function LatePicker({ sessions, onPick }: { sessions: Session[]; onPick: (p: Place, at: number, photo?: Photo) => void }) {
  const places = useMemo(() => cities(sessions), [sessions]);
  const [key, setKey] = useState(places[0]?.key ?? '');
  const now = Date.now();
  const [when, setWhen] = useState(toLocalInput(now - 60 * 60_000));
  const at = new Date(when).getTime();
  const valid = Number.isFinite(at) && at <= now && now - at <= RULES.lateMaxH * 3_600_000;
  const chosen = places.find((p) => p.key === key);
  const [photo, setPhoto] = useState<Photo | undefined>();
  const [photoNote, setPhotoNote] = useState('');
  const takePhoto = async (f: File | undefined) => {
    if (!f) return;
    setPhotoNote('');
    const t = await photoTakenAt(f);
    let dataUrl: string | undefined;
    try { dataUrl = await shrinkImage(f); } catch { /* Foto nicht lesbar */ }
    if (dataUrl) setPhoto({ id: uid(), dataUrl });
    if (!t) return setPhotoNote('Bitte stell die Zeit selbst ein.');
    const n = Date.now();
    if (t.at > n || n - t.at > RULES.lateMaxH * 3_600_000) return setPhotoNote(`Das Foto ist älter als ${RULES.lateMaxH} Stunden.`);
    setWhen(toLocalInput(t.at));
    if (t.source === 'file') setPhotoNote('Bitte prüf kurz die Zeit.');
  };

  if (!places.length)
    return (
      <div className="ask">
        <h2 className="t-title-2">Noch nichts zum Nachtragen</h2>
        <p className="t-body">Nachtragen geht mit einem Ort aus deiner Sammlung. Check zuerst einmal live ein.</p>
      </div>
    );

  return (
    <div className="stack-6">
      <h2 className="t-title-2">Popcorn nachtragen</h2>
      <p className="t-subhead muted">
        Bis {RULES.lateMaxH} Stunden später. Ohne GPS, mit einem Ort aus deiner Sammlung. Neue Länder zählen dabei nicht für Badges.
      </p>
      <label className="field">
        <span className="t-headline">Wo?</span>
        <select className="input" value={key} onChange={(e) => setKey(e.target.value)}>
          {places.map((p) => (
            <option key={p.key} value={p.key}>
              {p.city}, {p.country}
            </option>
          ))}
        </select>
      </label>
      <div className="field">
        <span className="t-headline">Foto zum Nachtragen (optional)</span>
        <label className="btn btn-secondary">
          <Icon name="album" size={22} /> {photo ? 'Anderes Foto wählen' : 'Foto wählen'}
          <input type="file" accept="image/*" hidden onChange={(e) => { takePhoto(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {photo && <img className="late-thumb" src={photo.dataUrl} alt="Gewähltes Foto" />}
        {photoNote && <span className="t-footnote muted" role="status">{photoNote}</span>}
      </div>
      <label className="field">
        <span className="t-headline">Wann?</span>
        <input
          className="input"
          type="datetime-local"
          value={when}
          min={toLocalInput(now - RULES.lateMaxH * 3_600_000)}
          max={toLocalInput(now)}
          onChange={(e) => setWhen(e.target.value)}
        />
        {!valid && <span className="t-footnote danger">Wähle einen Zeitpunkt in den letzten {RULES.lateMaxH} Stunden.</span>}
      </label>
      <button
        className="btn btn-primary btn-lg"
        disabled={!valid || !chosen}
        onClick={() => chosen && onPick({ countryCode: chosen.countryCode, country: chosen.country, region: chosen.region, city: chosen.city, lat: chosen.lat, lon: chosen.lon }, at, photo)}
      >
        Nachtragen
      </button>
    </div>
  );
}
