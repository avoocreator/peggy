import { useEffect, useState } from 'react';
import { useData, useApp } from '../../store/store';
import { mmss, dateKey } from '../../lib/date';
import { T } from '../../lib/strings';
import { Icon, LcdDigits } from '../common';
import { toggleTimer, resetTimer, setMode, cycleAmbient } from './focus';
import type { TimerMode } from '../../store/schema';

const AMB_LABEL: Record<string, string> = { rain: '☂ hujan', cafe: '☕ kafe', brown: '≋ brown', off: '· hening' };

function useRemaining(): number {
  const timer = useData((d) => d.focus.timer);
  const visible = useApp((s) => s.ui.visible);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!timer.running || !visible) return;
    const id = window.setInterval(() => tick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [timer.running, visible]);
  return timer.running && timer.endAt ? Math.max(0, timer.endAt - Date.now()) : timer.remainingMs;
}

export function FocusFM() {
  const timer = useData((d) => d.focus.timer);
  const ambient = useData((d) => d.focus.settings.ambient);
  const sessionsToday = useData((d) => d.focus.sessions.filter((s) => s.completed && dateKey(new Date(s.startedAt)) === dateKey()).length);
  const cycleLen = useData((d) => d.focus.settings.cyclesBeforeLong);
  const rem = useRemaining();
  const [knobRot, setKnobRot] = useState(0);
  const label = T.modeLabel[timer.mode];
  const modes: TimerMode[] = ['focus', 'break', 'long'];
  const ambLabel = AMB_LABEL[ambient] ?? '♪ lokal';
  const done = timer.cycle % cycleLen;
  return (
    <div className={`radio ${timer.running ? 'playing' : ''}`}>
      <i className="antenna" />
      <div className="radio-top">
        <div className="display">{T.focusFm}</div>
        <button className="knob" aria-label={`ambient: ${ambient}. klik untuk ganti`} title={`ambient: ${ambLabel}`} style={{ transform: `rotate(${knobRot}deg)` }} onClick={() => { cycleAmbient(); setKnobRot((r) => r + 72); }} />
      </div>
      <div className={`lcd ${timer.running ? 'run' : ''}`} aria-live="off">
        <div className="lab">{label}</div>
        <LcdDigits text={mmss(rem)} />
      </div>
      <div className="modes" role="group" aria-label="mode">
        {modes.map((m) => <button key={m} className={timer.mode === m ? 'on' : ''} onClick={() => setMode(m)}>{T.modes[m]}</button>)}
      </div>
      <div className="radio-mid">
        <div className="speaker"><div className="eq">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} />)}</div></div>
        <div className="ctrls">
          <button className="ctrl play" onClick={toggleTimer} aria-label={timer.running ? 'jeda' : 'mulai'}>{timer.running ? Icon.pause : Icon.play}</button>
          <button className="ctrl" onClick={resetTimer} aria-label="reset">{Icon.reset}</button>
        </div>
      </div>
      <div className="radio-foot">
        <span>{T.sessionsToday(sessionsToday)}</span>
        <span className="ambient-chip">{ambLabel}</span>
        <span className="cycle" aria-label={`siklus ${done} dari ${cycleLen}`}>{Array.from({ length: cycleLen }, (_, i) => <i key={i} className={i < done ? 'on' : ''} />)}</span>
      </div>
    </div>
  );
}
