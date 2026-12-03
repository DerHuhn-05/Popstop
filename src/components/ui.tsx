import { useEffect, useRef, type ReactNode } from 'react';
import { Icon, Mark } from './Icon';

export function Chip({ selected, onClick, children, disabled }: { selected?: boolean; onClick?: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className={`chip${selected ? ' is-selected' : ''}`} aria-pressed={!!selected} onClick={onClick} disabled={disabled}>
      {selected && (
        <svg className="chip-check" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {children}
    </button>
  );
}

export function ChipGroup<T extends string>({
  label, options, value, onChange, max = 1,
}: { label: string; options: readonly T[]; value: T[]; onChange: (v: T[]) => void; max?: number }) {
  const toggle = (o: T) => {
    if (value.includes(o)) onChange(value.filter((x) => x !== o));
    else if (max === 1) onChange([o]);
    else if (value.length < max) onChange([...value, o]);
  };
  return (
    <fieldset className="field">
      <legend className="t-headline">
        {label}
        {max > 1 && <span className="t-footnote muted"> (bis zu {max})</span>}
      </legend>
      <div className="chips">
        {options.map((o) => (
          <Chip key={o} selected={value.includes(o)} onClick={() => toggle(o)} disabled={max > 1 && !value.includes(o) && value.length >= max}>
            {o}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

/** Note in Popcorn: 1 bis 5 aufgepoppte Körner. */
export function KernelRating({ label, value, onChange, size = 32 }: { label: string; value?: number; onChange?: (v: number | undefined) => void; size?: number }) {
  return (
    <div className="rating" role={onChange ? 'radiogroup' : 'img'} aria-label={onChange ? label : `${label}: ${value ?? 0} von 5`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} von 5`}
            className="rating-btn"
            onClick={() => onChange(value === n ? undefined : n)}
          >
            <Icon name="like" size={size} selected={(value ?? 0) >= n} />
          </button>
        ) : (
          <Icon key={n} name="like" size={size} selected={(value ?? 0) >= n} />
        ),
      )}
    </div>
  );
}

export function Sheet({ open, onClose, title, children, dismissable = true }: { open: boolean; onClose: () => void; title: string; children: ReactNode; dismissable?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissable) onClose();
      }}
      onClick={(e) => {
        if (dismissable && e.target === ref.current) onClose();
      }}
    >
      <div className="sheet-body">
        <div className="sheet-grip" aria-hidden="true" />
        {dismissable && (
          <button className="icon-btn sheet-close" onClick={onClose} aria-label="Schließen">
            <Icon name="close" />
          </button>
        )}
        {open && children}
      </div>
    </dialog>
  );
}

export function Toast({ children, onDone, ms = 6000 }: { children: ReactNode; onDone: () => void; ms?: number }) {
  useEffect(() => {
    const t = setTimeout(onDone, ms);
    return () => clearTimeout(t);
  }, [onDone, ms]);
  return (
    <div className="toast" role="status" onClick={onDone}>
      {children}
    </div>
  );
}

/** Leerer Zustand: ein einzelnes Korn mit zwei Augen, das sich umsieht. */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <svg viewBox="0 0 64 64" width="96" height="96" aria-hidden="true">
        <g fill="var(--butter)">
          <circle cx="24" cy="26" r="12" />
          <circle cx="40" cy="24" r="11" />
          <circle cx="32" cy="38" r="13" />
          <circle cx="19" cy="41" r="8" />
          <circle cx="45" cy="40" r="8" />
        </g>
        <g fill="var(--ink)" className="empty-eyes">
          <circle cx="28" cy="33" r="2.2" />
          <circle cx="37" cy="33" r="2.2" />
        </g>
      </svg>
      <p className="t-subhead muted">{children}</p>
    </div>
  );
}

export function Header({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className="screen-head">
      {onBack && (
        <button className="icon-btn" onClick={onBack} aria-label="Zurück">
          <Icon name="back" />
        </button>
      )}
      <h1 className="t-large-title">{title}</h1>
      <div className="head-right">{right}</div>
    </header>
  );
}

export function Wordmark() {
  return (
    <span className="wordmark">
      <Mark size={28} />
      <span>Popstop</span>
    </span>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="row toggle-row">
      <span>
        <span className="t-body">{label}</span>
        {hint && <span className="t-footnote muted block">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Avatar({ name, src, size = 'md' }: { name: string; src?: string; size?: 'md' | 'lg' | 'xl' | 'xxl' }) {
  return (
    <span className={`avatar${size === 'md' ? '' : ` avatar-${size}`}`} aria-hidden="true">
      {src ? <img src={src} alt="" /> : (name || '?')[0]?.toUpperCase()}
    </span>
  );
}
