/**
 * One-to-one visual mapping; no seat counts or booking rules live here.
 * Each name has three files: <name>.webp (2560x1440 backdrop), <name>-banner.webp (2880x1152,
 * composed at 5:2 so the whole scene is visible) and <name>-card.webp (1200 wide, for the small cards).
 */
export const SEAT_PHOTOS = Object.freeze({
  'ML-IND': 'individual',
  'ML-CUB': 'cubicle',
  'ML-PC': 'computer',
  'ML-G6': 'group',
});

/** Vertical focus where a photo has to sit in a shallower strip than its own shape. */
const PHOTO_FOCUS = Object.freeze({
  'ML-IND': 'center 46%',
  'ML-CUB': 'center 72%',
  'ML-PC': 'center 78%',
  'ML-G6': 'center 42%',
});

export function seatPhotoUrl(areaId, variant = '') {
  return `${import.meta.env.BASE_URL}images/hd/${SEAT_PHOTOS[areaId] ?? SEAT_PHOTOS['ML-IND']}${variant}.webp`;
}

export function seatPhotoStyle(areaId) {
  return {
    '--seat-card': `url("${seatPhotoUrl(areaId, '-card')}")`,
    '--seat-banner': `url("${seatPhotoUrl(areaId, '-banner')}")`,
    '--seat-photo-focus': PHOTO_FOCUS[areaId] ?? 'center',
  };
}
