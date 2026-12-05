import { useEffect } from 'react';
import { setState, useApp } from '../store/store';
import { loadData } from '../store/persistence';
import { applyTheme, effectiveTheme } from '../themes/themes';
import { installSprings } from '../lib/spring';
import { installAudioUnlock } from '../audio/engine';
import { setMotionPreference } from '../lib/motion';
import { onEvent } from '../lib/tauri';
import { AppDock } from '../widgets/appdock/AppDock';
import type { CustomColorScheme, DockApp as DockAppItem, ThemeId } from '../store/schema';
import './app.css';

/** Entry window khusus Peg-Dock Bar (jendela transparan always-on-top terpisah di tepi bawah layar). */
export function DockApp() {
  const hydrated = useApp((s) => s.hydrated);

  useEffect(() => {
    document.documentElement.classList.add('dockwin');
    installSprings();
    installAudioUnlock();

    let dead = false;
    const cleanups: (() => void)[] = [];

    (async () => {
      const { data } = await loadData();
      if (dead) return;
      setState((s) => ({ ...s, data, hydrated: true }));
      setMotionPreference(data.settings.reduceMotion);
      applyTheme(effectiveTheme(data.settings, new Date().getHours()), false, data.settings.customScheme);

      cleanups.push(onEvent<{ theme: ThemeId; customScheme: CustomColorScheme | null; dockScale?: number; hiddenApps?: string[] }>('theme:sync', ({ theme, customScheme, dockScale, hiddenApps }) => {
        applyTheme(theme, false, customScheme);
        if (typeof dockScale === 'number' || Array.isArray(hiddenApps)) {
          setState((s) => ({
            ...s,
            data: {
              ...s.data,
              settings: {
                ...s.data.settings,
                ...(typeof dockScale === 'number' ? { dockScale } : {}),
                ...(Array.isArray(hiddenApps) ? { hiddenApps } : {}),
              },
            },
          }));
        }
      }));
      cleanups.push(onEvent<DockAppItem[]>('dock:apps-sync', (apps) => {
        setState((s) => ({ ...s, data: { ...s.data, dock: { apps } } }));
      }));
    })();

    return () => {
      dead = true;
      cleanups.forEach((f) => f());
    };
  }, []);

  if (!hydrated) return null;
  return <AppDock standalone />;
}
