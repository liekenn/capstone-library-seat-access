import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Route-specific photo backdrop without replacing the existing screens. */
const SCENES = Object.freeze({
  home: 'individual.webp',
  find: 'shelves.webp',
  seat: 'individual.webp',
  rules: 'books-lights.webp',
  'how-it-works': 'red-tables.webp',
  'my-booking': 'group.webp',
  'my-session': 'shelves.webp',
  'check-in': 'reference.webp',
  c: 'reference.webp',
  h: 'shelves.webp',
  report: 'reference.webp',
  help: 'reference.webp',
  about: 'books-lights.webp',
  'sign-in': 'red-tables.webp',
  demo: 'shelves.webp',
});

export function VisualRouteTheme() {
  const { pathname } = useLocation();

  useEffect(() => {
    const page = pathname.split('/').filter(Boolean)[0] ?? 'home';
    const photo = SCENES[page] ?? 'shelves.webp';
    const root = document.documentElement;
    root.dataset.libraryRoute = page;
    root.style.setProperty('--library-scene-photo', `url("${import.meta.env.BASE_URL}images/visuals/${photo}")`);
    return () => {
      root.removeAttribute('data-library-route');
      root.style.removeProperty('--library-scene-photo');
    };
  }, [pathname]);

  return null;
}
