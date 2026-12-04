// Eigenen Plopp-Moment bearbeiten oder löschen (aus dem Feed und aus der Statistik).
import { useState } from 'react';
import { deleteSession, updateDetails, useStore } from '../data/store';
import { currencyOf } from '../domain/geo';
import type { Session, SessionDetails } from '../domain/types';
import { Sheet } from '../components/ui';
import { DetailsForm } from './DetailsForm';
import { askConfirm } from '../components/Confirm';

export function EditSession({ session, onClose, onToast }: { session: Session; onClose: () => void; onToast?: (t: string) => void }) {
  const friends = useStore((s) => s.friends);
  const [draft, setDraft] = useState<SessionDetails>(session.details);
  return (
    <Sheet open onClose={onClose} title="Plopp-Moment bearbeiten">
      <div className="stack-6">
        <h2 className="t-title-2">{session.place.city}</h2>
        <DetailsForm value={draft} onChange={setDraft} currency={currencyOf(session.place.countryCode)} friends={friends} />
        <div className="stack-3">
          <button
            className="btn btn-primary btn-lg"
            onClick={() => {
              updateDetails(session.id, draft);
              onToast?.('Gespeichert');
              onClose();
            }}
          >
            Speichern
          </button>
          <button
            className="btn btn-quiet danger"
            onClick={async () => {
              if (await askConfirm('Das lässt sich nicht rückgängig machen.', { title: 'Plopp-Moment löschen?', ok: 'Löschen', danger: true })) {
                deleteSession(session.id);
                onClose();
              }
            }}
          >
            Plopp-Moment löschen
          </button>
        </div>
      </div>
    </Sheet>
  );
}
