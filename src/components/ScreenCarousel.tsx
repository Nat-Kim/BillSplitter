import { useEffect, useRef, useState } from 'react';

// Screenshots of the real app, one per step (regenerate with scripts/capture-screens.mjs).
// <picture> picks the desktop or phone shot at the app's own breakpoint, so each device
// downloads only its own set and sees the layout it will get.
const SLIDES = [
  {
    file: '1-bill',
    title: 'Scan or type the bill',
    alt: 'Step 1: the bill, with five items, their prices and the tax entered.',
  },
  {
    file: '2-people',
    title: 'Tap who had what',
    alt: 'Step 2: three people added, and each item marked with who had it.',
  },
  {
    file: '3-split',
    title: 'Pick a tip, see everyone’s total',
    alt: 'Step 3: an 18% tip and each person’s total, adding up exactly to the $99.56 bill.',
  },
];

const INTERVAL_MS = 5000;
const WIDE = '(min-width: 960px)';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ScreenCarousel() {
  const track = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(0);
  // Playing: off for good once someone swipes or picks a slide. Also held while hovered, focused, off screen or in a hidden tab.
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);

  const goTo = (i: number) => {
    const el = track.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  // Follow the scroll position, whether it came from a swipe, a dot or the timer.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => setIndex(Math.round(el.scrollLeft / el.clientWidth));
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(!!entry?.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    const onVis = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const running = playing && visible && pageVisible && !hovered && !focused;
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => goTo((index + 1) % SLIDES.length), INTERVAL_MS);
    return () => window.clearTimeout(t);
  }, [running, index]);

  // Someone swiping or picking a slide wants to look: stop advancing.
  const takeOver = () => setPlaying(false);

  return (
    <section
      ref={root}
      className="shots"
      aria-roledescription="carousel"
      aria-label="What DivvyIt looks like"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <div className="shots__track" ref={track} onPointerDown={takeOver} onWheel={(e) => e.deltaX !== 0 && takeOver()}>
        {SLIDES.map((s, i) => (
          <figure
            className="shots__slide"
            key={s.file}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${SLIDES.length}`}
          >
            <div className="shots__frame">
              <span className="shots__chrome" aria-hidden="true">
                <i />
                <i />
                <i />
                <span className="shots__url">divvyit.ca</span>
              </span>
              <picture>
                <source media={WIDE} srcSet={`/screens/desktop-${s.file}.webp`} width={1920} height={1200} />
                <img
                  src={`/screens/mobile-${s.file}.webp`}
                  width={780}
                  height={1688}
                  alt={s.alt}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                />
              </picture>
            </div>
            <figcaption className="shots__caption">
              <span className="shots__num" aria-hidden="true">
                {i + 1}
              </span>
              {s.title}
            </figcaption>
          </figure>
        ))}
      </div>

      <div className="shots__controls">
        <div className="shots__dots">
          {SLIDES.map((s, i) => (
            <button
              type="button"
              key={s.file}
              className="shots__dot"
              aria-label={`Show step ${i + 1}: ${s.title}`}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => {
                takeOver();
                goTo(i);
              }}
            >
              <span />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
