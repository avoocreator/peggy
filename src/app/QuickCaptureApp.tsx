import { useEffect } from 'react';
import { QuickCapture } from '../features/quick-capture/QuickCapture';
import { installAudioUnlock } from '../audio/engine';
import { applyTheme } from '../themes/themes';
import { installSprings } from '../lib/spring';
import type { ThemeId } from '../store/schema';

/** Entry window overlay Quick Capture (jendela kecil terpisah, transparan). */
export function QuickCaptureApp() {
  useEffect(() => {
    document.documentElement.classList.add('capture');
    installSprings(); installAudioUnlock();
    const t = (new URLSearchParams(location.search).get('theme') as ThemeId) || (localStorage.getItem('pp-capture-theme') as ThemeId) || 'sunny';
    applyTheme(t, false);
    let un: (() => void) | undefined;
    import('../lib/tauri').then(async (m) => {
      un = await m.listen<string>('theme:changed', (th) => { localStorage.setItem('pp-capture-theme', th); applyTheme(th as ThemeId, false); });
    });
    return () => un?.();
  }, []);
  return <QuickCapture />;
}
