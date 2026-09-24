// Foto de perfil: o navegador reduz a imagem antes de enviar (o Back guarda no próprio registro e
// a devolve inline no catálogo público, então precisa ser pequena). Limites espelham o Back
// (config/limits.py: PHOTO_DATA_URL_MAX) e o retrato da Loja (4:5, 480x600).
export const PHOTO_ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_MAX_SOURCE_BYTES = 10 * 1024 * 1024;
export const PHOTO_MAX_DATA_URL = 160_000;
const PHOTO_WIDTH = 480;
const PHOTO_HEIGHT = 600;
const QUALITIES = [0.82, 0.7, 0.55];

/** Motivo da recusa, em português, ou null se o arquivo pode ser processado. */
export function photoFileProblem(file: { type: string; size: number }): string | null {
  if (!PHOTO_ALLOWED_TYPES.includes(file.type)) return 'Use uma imagem JPEG, PNG ou WebP.';
  if (file.size > PHOTO_MAX_SOURCE_BYTES) return 'A imagem precisa ter até 10 MB.';
  return null;
}

/** Recorte central no formato 4:5 e tamanho final (sem ampliar imagens pequenas). */
export function photoCrop(width: number, height: number) {
  const ratio = PHOTO_WIDTH / PHOTO_HEIGHT;
  const sw = width / height > ratio ? Math.round(height * ratio) : width;
  const sh = width / height > ratio ? height : Math.round(width / ratio);
  const scale = Math.min(1, PHOTO_WIDTH / sw);
  return {
    sx: Math.round((width - sw) / 2),
    sy: Math.round((height - sh) / 2),
    sw,
    sh,
    w: Math.max(1, Math.round(sw * scale)),
    h: Math.max(1, Math.round(sh * scale)),
  };
}

/** Reduz e recomprime como JPEG até caber no limite do Back; lança Error se não couber. */
export async function photoToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const { sx, sy, sw, sh, w, h } = photoCrop(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas indisponível');
  context.fillStyle = '#fff'; // PNG com transparência vira JPEG sem fundo preto
  context.fillRect(0, 0, w, h);
  context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, h);
  bitmap.close();
  for (const quality of QUALITIES) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= PHOTO_MAX_DATA_URL) return dataUrl;
  }
  throw new Error('imagem grande demais');
}
