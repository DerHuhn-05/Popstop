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

/** Aufnahmezeit eines gewählten Fotos: erst aus den Bilddaten (EXIF, nur JPEG), sonst Änderungsdatum der Datei. Nur im Browser gelesen, nichts davon wird gespeichert. */
export async function photoTakenAt(file: File): Promise<{ at: number; source: 'exif' | 'file' } | undefined> {
  try {
    const buf = await file.slice(0, 131072).arrayBuffer();
    const v = new DataView(buf);
    if (v.getUint16(0) === 0xffd8) {
      let p = 2;
      while (p + 4 < v.byteLength) {
        const marker = v.getUint16(p);
        const len = v.getUint16(p + 2);
        if (marker === 0xffe1 && v.getUint32(p + 4) === 0x45786966) {
          const t = p + 10; // Start des TIFF-Teils
          const le = v.getUint16(t) === 0x4949;
          const u16 = (o: number) => v.getUint16(t + o, le);
          const u32 = (o: number) => v.getUint32(t + o, le);
          const find = (ifd: number, tag: number): number | undefined => {
            const n = u16(ifd);
            for (let i = 0; i < n; i++) {
              const e = ifd + 2 + i * 12;
              if (u16(e) === tag) return e;
            }
          };
          const text = (e: number) => {
            const cnt = u32(e + 4);
            const off = cnt > 4 ? u32(e + 8) : e + 8;
            let s = '';
            for (let i = 0; i < cnt - 1; i++) s += String.fromCharCode(v.getUint8(t + off + i));
            return s;
          };
          const ifd0 = u32(4);
          const exifPtr = find(ifd0, 0x8769);
          const sub = exifPtr !== undefined ? u32(exifPtr + 8) : undefined;
          const e = (sub !== undefined ? find(sub, 0x9003) : undefined) ?? find(ifd0, 0x0132);
          if (e !== undefined) {
            const m = text(e).match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
            if (m) {
              const at = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
              if (Number.isFinite(at)) return { at, source: 'exif' };
            }
          }
          break;
        }
        if ((marker & 0xff00) !== 0xff00) break;
        p += 2 + len;
      }
    }
  } catch {
    /* kein lesbarer Zeitstempel */
  }
  return file.lastModified ? { at: file.lastModified, source: 'file' } : undefined;
}
