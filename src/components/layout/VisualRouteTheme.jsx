import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { PHASE1_AREAS } from '../../data/areas.js';
import { SEAT_PHOTOS, seatPhotoUrl } from '../../visuals/seatPhotos.js';

/**
 * Photo pair per route: [page-heading photo, full-page backdrop].
 * A null backdrop means "follow the selected seat area".
 */
const SCENES = Object.freeze({
  home: ['slide-red-tables.webp', 'sofa.webp'],
  find: ['shelves.webp', null],
  seat: ['individual.webp', null],
  rules: ['sofa.webp', 'shelves-full.webp'],
  'how-it-works': ['red-tables.webp', 'group.webp'],
  'my-booking': ['group.webp', 'sofa.webp'],
  'my-session': ['individual.webp', 'red-tables.webp'],
  'check-in': ['reference.webp', 'shelves-full.webp'],
  c: ['reference.webp', 'shelves-full.webp'],
  h: ['shelves.webp', 'sofa.webp'],
  report: ['reference.webp', 'red-tables.webp'],
  help: ['reference.webp', 'sofa.webp'],
  about: ['sofa.webp', 'red-tables.webp'],
  'sign-in': ['red-tables.webp', 'shelves-full.webp'],
  demo: ['shelves.webp', 'group.webp'],
});
const DEFAULT_SCENE = ['sofa.webp', 'shelves-full.webp'];

const visualUrl = (file) => `${import.meta.env.BASE_URL}images/hd/${file}`;

/** Same selection rule as the Find a Seat page (?type= and ?area=), or the area of /seat/:seatId. */
function selectedAreaId(page, detail, search) {
  if (page === 'seat') return Object.keys(SEAT_PHOTOS).find((id) => detail?.startsWith(`${id}-`));
  const params = new URLSearchParams(search);
  const type = params.get('type') ?? 'ALL';
  const visible = PHASE1_AREAS.filter((a) => type === 'ALL' || a.seatType === type);
  return (visible.find((a) => a.id === params.get('area')) ?? visible[0])?.id;
}

/** Route-specific photo backdrop without replacing the existing screens. */
export function VisualRouteTheme() {
  const { pathname, search } = useLocation();

  useEffect(() => {
    const [page = 'home', detail] = pathname.split('/').filter(Boolean);
    const [heading, backdrop] = SCENES[page] ?? DEFAULT_SCENE;
    const root = document.documentElement;
    root.dataset.libraryRoute = page;
    root.style.setProperty('--library-scene-photo', `url("${visualUrl(heading)}")`);
    root.style.setProperty('--library-backdrop-photo', `url("${backdrop ? visualUrl(backdrop) : seatPhotoUrl(selectedAreaId(page, detail, search))}")`);
    return () => {
      root.removeAttribute('data-library-route');
      root.style.removeProperty('--library-scene-photo');
      root.style.removeProperty('--library-backdrop-photo');
    };
  }, [pathname, search]);

  return null;
}
