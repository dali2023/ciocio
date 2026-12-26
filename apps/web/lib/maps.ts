import type { Restaurant } from './types';
type Place = Pick<Restaurant, 'address' | 'city' | 'lat' | 'lng' | 'mapEmbed'>;

/** Google identifie un lieu par deux entiers de 64 bits ; son « place_id » en est l'encodage en base64. */
export function placeId(embed?: string | null) {
  const m = embed && decodeURIComponent(embed).match(/!1s0x([0-9a-f]{1,16}):0x([0-9a-f]{1,16})/i); if (!m) return null;
  const le = (h: string) => h.padStart(16, '0').match(/../g)!.reverse().map((b) => parseInt(b, 16));
  return btoa(String.fromCharCode(0x0a, 0x12, 0x09, ...le(m[1]), 0x11, ...le(m[2]))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const query = (r: Place) => (r.lat != null && r.lng != null ? `${r.lat},${r.lng}` : `Ciao Ciao, ${r.address}, ${r.city}, Tunisie`);
export const embedUrl = (r: Place) => r.mapEmbed || `https://www.google.com/maps?q=${encodeURIComponent(query(r))}&output=embed`;
export const directionsUrl = (r: Place) => { const id = placeId(r.mapEmbed); return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query(r))}${id ? `&destination_place_id=${id}` : ''}`; };
export const placeUrl = (r: Place) => { const id = placeId(r.mapEmbed); return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query(r))}${id ? `&query_place_id=${id}` : ''}`; };
