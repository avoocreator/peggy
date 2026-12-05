import { useEffect, useState } from 'react';
import { useApp } from '../store/store';

export function useNow(ms = 1000): Date {
  const visible = useApp((s) => s.ui.visible);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    setNow(new Date());
    if (!visible) return;
    const id = window.setInterval(() => setNow(new Date()), ms);
    return () => window.clearInterval(id);
  }, [ms, visible]);
  return now;
}

export let stageScale = 1;
export function setStageScale(s: number) { stageScale = s; }

import { effectiveTheme } from '../themes/themes';
import type { ThemeId } from '../store/schema';
import { useData } from '../store/store';
export function useEffectiveTheme(): ThemeId {
  const settings = useData((d) => d.settings);
  const now = useNow(60_000);
  return effectiveTheme(settings, now.getHours());
}
