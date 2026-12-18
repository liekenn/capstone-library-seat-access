/** One-to-one visual mapping; no seat counts or booking rules live here. */
export const SEAT_PHOTOS = Object.freeze({
  'ML-IND': 'individual.webp',
  'ML-CUB': 'cubicle.webp',
  'ML-PC': 'with-pc.webp',
  'ML-G6': 'group.webp',
});

export function seatPhotoUrl(areaId) {
  const filename = SEAT_PHOTOS[areaId] ?? 'shelves.webp';
  return `${import.meta.env.BASE_URL}images/visuals/${filename}`;
}

export function seatPhotoStyle(areaId) {
  return {
    '--seat-photo': `url("${seatPhotoUrl(areaId)}")`,
    '--seat-photo-fallback': `url("${import.meta.env.BASE_URL}images/visuals/${SEAT_PHOTOS[areaId] ?? 'shelves.webp'}")`,
  };
}
