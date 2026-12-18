import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';

const img = (f) => `${import.meta.env.BASE_URL}images/hd/${f}`;

/** Time each homepage photo stays before the next one slides in. */
export const SLIDE_MS = 3000;

/**
 * Homepage photos, in display order. Each has slide-<id>.webp (2880x1152) and slide-<id>-mobile.webp (1600x1200),
 * the same shapes as the homepage frame, so no photo is cut off.
 */
const SLIDES = [
  { id: 'red-tables', alt: 'Red individual study chairs and reading desks at Adam Kurniawan Library' },
  { id: 'portrait', alt: 'Framed portrait above the Reference sign, between the book shelves' },
  { id: 'group', alt: 'Group tables with turquoise chairs in the general study room' },
  { id: 'reference', alt: 'Reference desk with two computers' },
  { id: 'shelves', alt: 'Book shelves under the woven ceiling lamps' },
];
const COUNT = SLIDES.length;
const SWIPE_PX = 40;

function slideState(i, { current, previous }) {
  if (i === current) return 'current';
  return i === previous ? 'previous' : 'waiting';
}

/** Self-advancing photo strip behind the fixed homepage headline. */
export function HeroSlides() {
  const [position, setPosition] = useState({ current: 0, previous: null, back: false });
  const [loaded, setLoaded] = useState(() => new Set());
  const [playing, setPlaying] = useState(true);
  const touchX = useRef(null);

  const show = (i, back) => setPosition((p) => (p.current === i ? p : { current: i, previous: p.current, back }));
  const next = (position.current + 1) % COUNT;
  const before = (position.current + COUNT - 1) % COUNT;
  const goNext = () => { if (loaded.has(next)) show(next, false); };
  const goBack = () => { if (loaded.has(before)) show(before, true); };
  const nextReady = loaded.has(next);

  // Restarts after every change, so a photo picked by hand also stays the full time.
  // A photo still downloading is waited for instead of sliding in blank.
  useEffect(() => {
    if (!playing || !nextReady) return undefined;
    const timer = setTimeout(() => setPosition({ current: next, previous: position.current, back: false }), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [playing, nextReady, next, position]);

  const endSwipe = (e) => {
    if (touchX.current == null) return;
    const moved = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (moved <= -SWIPE_PX) goNext();
    if (moved >= SWIPE_PX) goBack();
  };

  const markLoaded = (i) => setLoaded((s) => (s.has(i) ? s : new Set(s).add(i)));

  return (
    <>
      <div className="hero-slides" data-direction={position.back ? 'back' : 'next'}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }} onTouchEnd={endSwipe}>
        {SLIDES.map((s, i) => (i === 0 || loaded.has(0)) && (
          <picture key={s.id} className="hero-slide" data-state={slideState(i, position)} aria-hidden={i !== position.current}>
            <source media="(max-width: 900px)" srcSet={img(`slide-${s.id}-mobile.webp`)} type="image/webp" />
            <img src={img(`slide-${s.id}.webp`)} alt={s.alt} fetchPriority={i === 0 ? 'high' : 'low'}
              onLoad={() => markLoaded(i)} ref={(el) => { if (el?.complete && el.naturalWidth) markLoaded(i); }} />
          </picture>
        ))}
      </div>
      <button type="button" className="hero-arrow hero-arrow-back" aria-label="Previous photo" onClick={goBack}><ChevronLeft aria-hidden="true" /></button>
      <button type="button" className="hero-arrow hero-arrow-next" aria-label="Next photo" onClick={goNext}><ChevronRight aria-hidden="true" /></button>
      <div className="hero-dots" role="group" aria-label="Homepage photos">
        {SLIDES.map((s, i) => (
          <button key={s.id} type="button" aria-label={`Show photo ${i + 1} of ${COUNT}`} aria-current={i === position.current || undefined}
            disabled={i !== 0 && !loaded.has(i)} onClick={() => show(i, i < position.current)} />
        ))}
        <button type="button" className="hero-pause" aria-label={playing ? 'Pause photos' : 'Play photos'} onClick={() => setPlaying((p) => !p)}>
          {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </button>
      </div>
    </>
  );
}
