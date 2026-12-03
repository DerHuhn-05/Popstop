// Foto anzeigen: neu aufgenommene Fotos direkt vom Gerät, gespeicherte über eine zeitlich begrenzte Adresse vom Server.
// In Listen kommt das kleine Vorschaubild (spart Datenverkehr); ein Tipp öffnet das große Foto. Fehlt die Vorschau (ältere Fotos), nimmt die App das große.
import { useEffect, useState } from 'react';
import type { Photo } from '../domain/types';

export function PhotoImg({ photo, className, alt, zoom = true }: { photo: Photo; className?: string; alt?: string; zoom?: boolean }) {
  const [url, setUrl] = useState<string | undefined>(photo.dataUrl);
  const [big, setBig] = useState<string | undefined>();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (photo.dataUrl) return setUrl(photo.dataUrl);
    let stale = false;
    if (photo.path) {
      import('../lib/sync').then(async (m) => {
        const t = await m.photoUrl(m.thumbPath(photo.path!));
        if (!stale && t) setUrl(t);
        else if (!stale) setUrl(await m.photoUrl(photo.path!));
      });
    }
    return () => {
      stale = true;
    };
  }, [photo.dataUrl, photo.path]);

  const label = alt ?? photo.alt ?? '';
  const show = async () => {
    setOpen(true);
    if (photo.dataUrl) return setBig(photo.dataUrl);
    if (photo.path) setBig(await (await import('../lib/sync')).photoUrl(photo.path));
  };
  const fallback = async () => {
    // Vorschau fehlt auf dem Server: das große Foto nehmen
    if (photo.path && url !== big) setUrl(await (await import('../lib/sync')).photoUrl(photo.path));
  };

  if (!url) return <div className={`${className ?? ''} photo-loading`} role="img" aria-label={label || 'Foto wird geladen'} />;
  const img = <img className={className} src={url} alt={label} loading="lazy" decoding="async" onError={fallback} />;
  if (!zoom) return img;
  return (
    <>
      <button type="button" className="photo-open" onClick={show} aria-label={`Foto groß ansehen${label ? ': ' + label : ''}`}>
        {img}
      </button>
      {open && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="Foto" onClick={() => setOpen(false)}>
          {big ? <img src={big} alt={label} /> : <div className="photo-loading lightbox-wait" />}
          <button type="button" className="btn btn-secondary btn-sm lightbox-close">Schließen</button>
        </div>
      )}
    </>
  );
}
