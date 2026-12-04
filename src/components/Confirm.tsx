import { useEffect, useRef, useState } from 'react';

type Ask = { message: string; title?: string; ok: string; cancel: string; danger: boolean; resolve: (v: boolean) => void };
let push: ((a: Ask) => void) | null = null;

/** Ersatz für window.confirm im App-Design. */
export function askConfirm(message: string, opts: { title?: string; ok?: string; cancel?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    const a: Ask = { message, title: opts.title, ok: opts.ok ?? 'OK', cancel: opts.cancel ?? 'Abbrechen', danger: opts.danger ?? false, resolve };
    if (push) push(a);
    else resolve(window.confirm(message));
  });
}

export function ConfirmHost() {
  const [ask, setAsk] = useState<Ask | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    push = (a) => setAsk(a);
    return () => { push = null; };
  }, []);
  useEffect(() => {
    const d = ref.current;
    if (ask && d && !d.open) d.showModal?.();
  }, [ask]);
  const done = (v: boolean) => {
    ask?.resolve(v);
    ref.current?.close();
    setAsk(null);
  };
  if (!ask) return null;
  return (
    <dialog ref={ref} className="confirm" aria-label={ask.title ?? ask.message} onCancel={(e) => { e.preventDefault(); done(false); }} onClick={(e) => { if (e.target === ref.current) done(false); }}>
      <div className="confirm-card">
        {ask.title && <h2 className="t-title-3">{ask.title}</h2>}
        <p className="t-body">{ask.message}</p>
        <div className="confirm-actions">
          <button className={`btn btn-lg ${ask.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => done(true)}>{ask.ok}</button>
          <button className="btn btn-quiet" onClick={() => done(false)} autoFocus>{ask.cancel}</button>
        </div>
      </div>
    </dialog>
  );
}
