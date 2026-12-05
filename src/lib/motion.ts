import { useEffect, useState } from 'react';

let forced: 'system' | 'on' | 'off' = 'system';
const subs = new Set<() => void>();
const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

export function isReducedMotion(): boolean {
  if (forced === 'on') return true;
  if (forced === 'off') return false;
  return !!mq?.matches;
}
export function setMotionPreference(v: 'system' | 'on' | 'off'): void {
  forced = v;
  apply();
}
function apply() {
  document.documentElement.dataset.motion = isReducedMotion() ? 'reduced' : 'full';
  subs.forEach((f) => f());
}
mq?.addEventListener?.('change', apply);

export function useReducedMotion(): boolean {
  const [r, set] = useState(isReducedMotion());
  useEffect(() => {
    const f = () => set(isReducedMotion());
    subs.add(f);
    return () => { subs.delete(f); };
  }, []);
  return r;
}
