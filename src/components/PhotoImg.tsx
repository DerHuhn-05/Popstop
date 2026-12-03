// Foto anzeigen: neu aufgenommene Fotos direkt vom Gerät, gespeicherte über eine zeitlich begrenzte Adresse vom Server.
import { useEffect, useState } from 'react';
import type { Photo } from '../domain/types';

export function PhotoImg({ photo, className, alt }: { photo: Photo; className?: string; alt?: string }) {
  const [url, setUrl] = useState<string | undefined>(photo.dataUrl);
  useEffect(() => {
    if (photo.dataUrl) return setUrl(photo.dataUrl);
    let stale = false;
    if (photo.path) {
      import('../lib/sync').then((m) => m.photoUrl(photo.path!)).then((u) => !stale && setUrl(u));
    }
    return () => {
      stale = true;
    };
  }, [photo.dataUrl, photo.path]);
  if (!url) return <div className={`${className ?? ''} photo-loading`} role="img" aria-label={alt ?? photo.alt ?? 'Foto wird geladen'} />;
  return <img className={className} src={url} alt={alt ?? photo.alt ?? ''} loading="lazy" />;
}
