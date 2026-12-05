import { useEffect, useState } from 'react';
import { useApp, setState, setUi, subscribeData, getState } from '../store/store';
import { loadData, startAutosave } from '../store/persistence';
import { runCarryOver, toast, addSticky, addTodo, appendToJournalDraft, updateSettings, undoBoard, redoBoard, nextBoard, addDockApp, removeDockApp } from '../store/actions';
import { applyTheme, effectiveTheme } from '../themes/themes';
import { installSprings } from '../lib/spring';
import { setMotionPreference } from '../lib/motion';
import { audio, installAudioUnlock, sfx } from '../audio/engine';
import { startFocusController, setFocusSettings } from '../widgets/focusfm/focus';
import { startCalendarSync } from '../widgets/calendar/calendar';
import { startWeather, refreshWeather } from '../widgets/window-room/weather';
import { installDragDrop } from '../lib/files';
import { setTaskbarHidden } from '../lib/system';
import { registerShortcuts } from '../lib/shortcuts';
import { onEvent, emit, isTauri } from '../lib/tauri';
import { msToMidnight } from '../lib/date';
import { T } from '../lib/strings';
import { Board } from './Board';
import { Settings } from '../features/settings/Settings';
import { Drawer } from '../features/drawer/Drawer';
import { Wardrobe } from '../features/wardrobe/Wardrobe';
import { JournalModal } from '../widgets/journal/Journal';
import { Onboarding } from '../features/onboarding/Onboarding';
import { Toasts } from '../features/onboarding/Toasts';
import { QuickCapture } from '../features/quick-capture/QuickCapture';
import './app.css';

export function App() {
  const hydrated = useApp((s) => s.hydrated);
  const panel = useApp((s) => s.ui.panel);
  const onboarded = useApp((s) => s.data.settings.onboarded);
  const [qc, setQc] = useState(false);

  useEffect(() => {
    const cleanups: (() => void)[] = [];
    let dead = false;
    (async () => {
      installSprings(); installAudioUnlock();
      const { data, recovered } = await loadData();
      if (dead) return;
      setState((s) => ({ ...s, data, hydrated: true }));
      setMotionPreference(data.settings.reduceMotion);
      const initTheme = effectiveTheme(data.settings, new Date().getHours());
      applyTheme(initTheme, false, data.settings.customScheme);
      if (isTauri) {
        emit('theme:sync', { theme: initTheme, customScheme: data.settings.customScheme, dockScale: data.settings.dockScale ?? 1, hiddenApps: data.settings.hiddenApps ?? [] });
        emit('dock:apps-sync', data.dock.apps);
      }
      audio.setVolumes(data.settings.sfxVol, data.settings.ambVol, data.settings.muted);
      audio.onAmbientError = () => { toast(T.audioMissing); setFocusSettings({ ambient: 'rain' }); };
      runCarryOver();
      if (recovered) toast(T.recovered, undefined, 8000);

      cleanups.push(startAutosave(), startFocusController(), startCalendarSync(), startWeather());
      installDragDrop().then((u) => cleanups.push(u));

      setTaskbarHidden(data.settings.hideTaskbar);
      // reaksi terhadap pengaturan & sinkronisasi dengan jendela dock
      let prev = getState().data.settings;
      let prevApps = getState().data.dock.apps;
      cleanups.push(subscribeData((d) => {
        if (d.dock.apps !== prevApps) {
          prevApps = d.dock.apps;
          if (isTauri) emit('dock:apps-sync', d.dock.apps);
        }
        const s = d.settings; if (s === prev) return;
        if (s.sfxVol !== prev.sfxVol || s.ambVol !== prev.ambVol || s.muted !== prev.muted) audio.setVolumes(s.sfxVol, s.ambVol, s.muted);
        if (s.reduceMotion !== prev.reduceMotion) setMotionPreference(s.reduceMotion);
        const eff = effectiveTheme(s, new Date().getHours());
        if (s.theme !== prev.theme || s.autoDark !== prev.autoDark || s.customScheme !== prev.customScheme || s.dockScale !== prev.dockScale || s.hiddenApps !== prev.hiddenApps) {
          applyTheme(eff, s.theme !== prev.theme, s.customScheme);
          if (isTauri) {
            emit('theme:changed', eff);
            emit('theme:sync', { theme: eff, customScheme: s.customScheme, dockScale: s.dockScale ?? 1, hiddenApps: s.hiddenApps ?? [] });
          }
        }
        if (s.location !== prev.location) refreshWeather();
        prev = s;
      }));
      const minute = window.setInterval(() => {
        const s = getState().data.settings;
        const eff = effectiveTheme(s, new Date().getHours());
        applyTheme(eff, true, s.customScheme);
        if (isTauri) emit('theme:sync', { theme: eff, customScheme: s.customScheme, dockScale: s.dockScale ?? 1, hiddenApps: s.hiddenApps ?? [] });
      }, 60_000);
      cleanups.push(() => window.clearInterval(minute));

      // tengah malam: carry-over
      let mid = window.setTimeout(function tick() { runCarryOver(); mid = window.setTimeout(tick, msToMidnight() + 1000); }, msToMidnight() + 1000);
      cleanups.push(() => window.clearTimeout(mid));

      // shortcut global
      const r = await registerShortcuts(data.settings.shortcuts);
      if (r.board) toast(T.shortcutFail(data.settings.shortcuts.board), undefined, 9000);
      if (r.capture) toast(T.shortcutFail(data.settings.shortcuts.capture), undefined, 9000);

      // event dari Rust / jendela lain (termasuk jendela dock)
      cleanups.push(onEvent<boolean>('board:visible', (v) => setUi({ visible: v })));
      cleanups.push(onEvent<boolean>('board:front', (v) => { setUi({ front: v }); if (v) sfx('whoosh-open', { gain: .5 }); }));
      cleanups.push(onEvent('board:toggle', () => setUi({ front: !getState().ui.front })));
      cleanups.push(onEvent('capture:open', () => { if (!isTauri) setQc(true); }));
      cleanups.push(onEvent<{ path: string; label: string }>('dock:pin-req', ({ path, label }) => addDockApp(path, label)));
      cleanups.push(onEvent<{ id: string }>('dock:unpin-req', ({ id }) => removeDockApp(id)));
      cleanups.push(onEvent<{ exeKey: string }>('dock:hide-app-req', ({ exeKey }) => {
        const cur = getState().data.settings.hiddenApps ?? [];
        if (!cur.includes(exeKey)) updateSettings({ hiddenApps: [...cur, exeKey] });
      }));
      cleanups.push(onEvent<{ text: string; dest: 'sticky' | 'todo' | 'journal' }>('capture:submit', ({ text, dest }) => {
        if (dest === 'sticky') addSticky(text); else if (dest === 'todo') addTodo(text); else appendToJournalDraft(text);
        updateSettings({ captureDest: dest });
        toast(`Tersimpan ke ${dest === 'sticky' ? 'sticky' : dest === 'todo' ? 'to-do' : 'jurnal'} ✓`, undefined, 2500);
      }));
      const vis = () => setUi({ visible: document.visibilityState === 'visible' });
      document.addEventListener('visibilitychange', vis); cleanups.push(() => document.removeEventListener('visibilitychange', vis));
      const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && getState().ui.panel && getState().ui.panel !== 'journal') setUi({ panel: null }); };
      window.addEventListener('keydown', esc); cleanups.push(() => window.removeEventListener('keydown', esc));
      // undo/redo susunan widget + pindah papan (tidak aktif saat mengetik)
      const keys = (e: KeyboardEvent) => {
        const el = e.target as HTMLElement | null;
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
        const k = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && !e.altKey && k === 'z') { e.preventDefault(); e.shiftKey ? redoBoard() : undoBoard(); }
        else if ((e.ctrlKey || e.metaKey) && !e.altKey && k === 'y') { e.preventDefault(); redoBoard(); }
        else if (e.ctrlKey && e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); nextBoard(e.key === 'ArrowRight' ? 1 : -1); }
      };
      window.addEventListener('keydown', keys); cleanups.push(() => window.removeEventListener('keydown', keys));
    })();
    return () => { dead = true; cleanups.forEach((f) => f()); };
  }, []);

  // jeda animasi saat tidak terlihat (atau papan di belakang pada mode hemat)
  const visible = useApp((s) => s.ui.visible);
  const front = useApp((s) => s.ui.front);
  const lowPower = useApp((s) => s.data.settings.lowPower);
  useEffect(() => { document.documentElement.classList.toggle('paused', !visible || (lowPower && !front && isTauri)); }, [visible, front, lowPower]);

  if (!hydrated) return null;
  return (
    <>
      <Board />
      {panel === 'settings' && <Settings />}
      {panel === 'wardrobe' && <Wardrobe />}
      {panel === 'drawer' && <Drawer />}
      {panel === 'journal' && <JournalModal />}
      {!onboarded && panel === null && <Onboarding />}
      {qc && <div className="scrim" style={{ alignItems: 'start', paddingTop: '22vh' }} onPointerDown={(e) => e.target === e.currentTarget && setQc(false)}><div style={{ width: 520 }}><QuickCapture onDone={() => setQc(false)} /></div></div>}
      <Toasts />
    </>
  );
}
