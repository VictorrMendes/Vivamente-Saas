/**
 * A foto de perfil pode ser um endereço (http/https) ou uma imagem inline (data URL, enviada
 * pela Plataforma). Só o endereço serve para metadados de compartilhamento (Open Graph, JSON-LD):
 * scrapers não leem data URL e ela colocaria até 160 KB dentro do <head>.
 */
export function shareablePhotoUrl(photoUrl: string | null | undefined): string | undefined {
  return photoUrl && /^https?:\/\//i.test(photoUrl) ? photoUrl : undefined;
}
