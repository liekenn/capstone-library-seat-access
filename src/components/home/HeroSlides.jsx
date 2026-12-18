import { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';

const img = (f) => `${import.meta.env.BASE_URL}images/hd/${f}`;

/** Time each homepage photo stays before the next one slides in. */
export const SLIDE_MS = 3000;

/** Homepage photos, in display order. `focus` keeps the main subject inside the wide frame. */
const SLIDES = [
  {
    id: 'red-tables', src: 'hero.jpg', mobile: 'hero-mobile.webp', focus: 'center 42%',
    srcSet: [['hero-1200.webp', 1200], ['hero-2560.webp', 2560]],
    alt: 'Red individual study chairs and reading desks at Adam Kurniawan Library',
  },
  { id: 'portrait', src: 'hero-portrait.webp', mobile: 'hero-portrait-mobile.webp', focus: 'center 12%', alt: 'Framed portrait above the study desks at Adam Kurniawan Library' },
  { id: 'group', src: 'group-banner.webp', mobile: 'hero-group-mobile.webp', focus: 'center 45%', alt: 'Group tables with turquoise chairs in the general study room' },
  { id: 'sofa', src: 'hero-sofa.webp', mobile: 'hero-sofa-mobile.webp', focus: 'center 48%', alt: 'Reading sofa in front of the magazine shelves' },
  { id: 'shelves', src: 'hero-shelves.webp', mobile: 'hero-shelves-mobile.webp', focus: 'center 12%', alt: 'Book shelves under the woven ceiling lamps' },
];

function slideState(i, { current, previous }) {
  if (i === current) return 'current';
  return i === previous ? 'previous' : 'waiting';
}

/** Self-advancing photo strip behind the fixed homepage headline. */
export function HeroSlides() {
  const [position, setPosition] = useState({ current: 0, previous: null });
  const [loaded, setLoaded] = useState(() => new Set());
  const [playing, setPlaying] = useState(true);

  const show = (i) => setPosition((p) => (p.current === i ? p : { current: i, previous: p.current }));
  const next = (position.current + 1) % SLIDES.length;
  const nextReady = loaded.has(next);

  // Restarts after every change, so a photo picked by hand also stays the full time.
  // A photo still downloading is waited for instead of sliding in blank.
  useEffect(() => {
    if (!playing || !nextReady) return undefined;
    const timer = setTimeout(() => setPosition({ current: next, previous: position.current }), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [playing, nextReady, next, position]);

  const markLoaded = (i) => setLoaded((s) => (s.has(i) ? s : new Set(s).add(i)));

  return (
    <>
      <div className="hero-slides">
        {SLIDES.map((s, i) => (i === 0 || loaded.has(0)) && (
          <picture key={s.id} className="hero-slide" data-state={slideState(i, position)} aria-hidden={i !== position.current}>
            <source media="(max-width: 900px)" srcSet={img(s.mobile)} type="image/webp" />
            {s.srcSet && <source srcSet={s.srcSet.map(([f, w]) => `${img(f)} ${w}w`).join(', ')} sizes="100vw" type="image/webp" />}
            <img src={img(s.src)} alt={s.alt} style={{ objectPosition: s.focus }} fetchPriority={i === 0 ? 'high' : 'low'}
              onLoad={() => markLoaded(i)} ref={(el) => { if (el?.complete && el.naturalWidth) markLoaded(i); }} />
          </picture>
        ))}
      </div>
      <div className="hero-dots" role="group" aria-label="Homepage photos">
        {SLIDES.map((s, i) => (
          <button key={s.id} type="button" aria-label={`Show photo ${i + 1} of ${SLIDES.length}`} aria-current={i === position.current || undefined}
            disabled={i !== 0 && !loaded.has(i)} onClick={() => show(i)} />
        ))}
        <button type="button" className="hero-pause" aria-label={playing ? 'Pause photos' : 'Play photos'} onClick={() => setPlaying((p) => !p)}>
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </button>
      </div>
    </>
  );
}
