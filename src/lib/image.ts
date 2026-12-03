/** Höchstgröße einer Foto-Datei (der Bucket erlaubt 2 MB). */
const MAX_BYTES = 1_800_000;

/**
 * Foto verkleinern und als JPEG neu kodieren: entfernt dabei den Aufnahmeort (EXIF). Lange Seite höchstens 1280 px,
 * Qualität 0,82: das sieht beim Ansehen gut aus und bleibt meist unter 300 KB. Ist die Datei trotzdem zu groß,
 * wird erst die Qualität, dann die Größe schrittweise verringert. (JPEG ist schon komprimiert, ein ZIP würde nichts sparen.)
 */
export async function shrinkImage(file: File, max = 1280, quality = 0.82): Promise<string> {
  const bmp = await createImageBitmap(file);
  let side = max;
  let q = quality;
  for (let i = 0; i < 8; i++) {
    const scale = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q);
    if (url.length * 0.75 <= MAX_BYTES) return url;
    if (q > 0.65) q -= 0.1;
    else side = Math.round(side * 0.8);
  }
  throw new Error('image_too_large');
}

/** Quadratischer Ausschnitt aus der Bildmitte, für Profilbilder. */
export async function squareAvatar(file: File, size = 256): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.8);
}

/** Kleines Vorschaubild für Feed und Listen (lange Seite 720 px, meist 30 bis 60 KB). */
export async function makeThumb(dataUrl: string, max = 720, quality = 0.7): Promise<Blob> {
  const bmp = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('thumb'))), 'image/jpeg', quality));
}
