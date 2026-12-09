// Small motion helpers (DESIGN.md: animations ≤ 200ms, none when the user asks for reduced motion).
// They use the Web Animations API on individual `scale` / `translate` properties, so they
// combine with any `transform` an element already has (e.g. a stamp's tilt).
import { useCallback, useEffect, useRef } from 'react';

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function play(el: Element, keyframes: Keyframe[], ms: number) {
  if (prefersReducedMotion() || typeof el.animate !== 'function') return;
  el.animate(keyframes, { duration: ms, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' });
}

/** Keyframes for things that appear: a row sliding in, a stamp landing. */
export const SLIDE_IN: Keyframe[] = [
  { opacity: 0, translate: '0 -6px' },
  { opacity: 1, translate: '0 0' },
];
export const STAMP_IN: Keyframe[] = [
  { opacity: 0, scale: '1.6' },
  { opacity: 1, scale: '0.94', offset: 0.7 },
  { opacity: 1, scale: '1' },
];

/**
 * A ref callback that animates an element when it's added — but not the ones that are there
 * when the screen first renders, so opening a screen doesn't set everything in motion.
 * Share one per list: `<li ref={enter}>`.
 */
export function useEnterAnimation(keyframes: Keyframe[] = SLIDE_IN, ms = 180) {
  const ready = useRef(false);
  useEffect(() => {
    // One frame later, so StrictMode's dev-only remount of the first render doesn't count as "added".
    const id = requestAnimationFrame(() => {
      ready.current = true;
    });
    return () => cancelAnimationFrame(id);
  }, []);
  return useCallback(
    (el: Element | null) => {
      if (el && ready.current) play(el, keyframes, ms);
    },
    [], // stable on purpose: React then calls it only when an element is added or removed
  );
}

/** A ref for an element that pulses whenever `value` changes (not on first render). */
export function usePulse<T extends Element>(value: unknown) {
  const ref = useRef<T>(null);
  const previous = useRef(value);
  useEffect(() => {
    if (Object.is(previous.current, value)) return; // first render (and StrictMode's re-run)
    previous.current = value;
    if (ref.current) play(ref.current, [{ scale: '1.08' }, { scale: '1' }], 180);
  }, [value]);
  return ref;
}

/** A short vibration on phones that support it (Android; iPhone browsers don't). */
export function haptic() {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(10);
}
