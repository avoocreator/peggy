import { ReactNode } from 'react';

export const Icon = {
  gear: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>,
  palette: <svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a4 4 0 0 0 4-4C21 6.8 17 3 12 3z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7.5" r="1" /><circle cx="14.5" cy="7.5" r="1" /></svg>,
  sound: <svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></svg>,
  mute: <svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" /><path d="M16 9.5l5 5M21 9.5l-5 5" /></svg>,
  hanger: <svg viewBox="0 0 24 24"><path d="M12 8V6.5a2 2 0 1 1 2 2" /><path d="M12 8L3 15a1.3 1.3 0 0 0 .8 2.3h16.4A1.3 1.3 0 0 0 21 15z" /></svg>,
  layout: <svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="9" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="5" rx="1.5" /><rect x="13.5" y="11.5" width="7" height="9" rx="1.5" /><rect x="3.5" y="15.5" width="7" height="5" rx="1.5" /></svg>,
  check: <svg viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5" /></svg>,
  fire: <svg viewBox="0 0 24 24"><path d="M12 3c1 3.5 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z" /></svg>,
  clock: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" /></svg>,
  play: <svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z" /></svg>,
  pause: <svg viewBox="0 0 24 24"><rect x="6" y="4.5" width="4.2" height="15" rx="1" /><rect x="13.8" y="4.5" width="4.2" height="15" rx="1" /></svg>,
  reset: <svg viewBox="0 0 24 24" style={{ fill: 'none' }}><path d="M5 12a7 7 0 1 0 2.2-5.1" strokeWidth="2.4" strokeLinecap="round" /><path d="M4.5 4.5v4h4" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>,
};

export function ClipDeco({ style = 'tape' }: { style?: string }): ReactNode {
  switch (style) {
    case 'heart': return <svg className="clipx" width="30" height="28" viewBox="0 0 30 28"><path d="M15 25C4 17 3 10 8 6.5c3-2 6 0 7 3 1-3 4-5 7-3 5 3.500 4 10.500-7 18.500z" fill="#e8497a" stroke="var(--line)" strokeWidth="2.2" strokeLinejoin="round" /><path d="M9 9c1-1.500 3-1.500 4 0" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity=".7" /></svg>;
    case 'pin': return <svg className="clipx" width="30" height="30" viewBox="0 0 30 30"><circle cx="15" cy="13" r="9" fill="#d2452b" stroke="var(--line)" strokeWidth="2.2" /><circle cx="12" cy="10" r="2.500" fill="#fff" opacity=".6" /><path d="M15 21v6" stroke="var(--line)" strokeWidth="2.400" strokeLinecap="round" /></svg>;
    case 'bulldog': return <svg className="clipx" width="40" height="30" style={{ marginLeft: -20 }} viewBox="0 0 40 30"><path d="M4 4h32v13H4z" fill="#26231f" stroke="var(--line)" strokeWidth="2" /><path d="M8 17v8M32 17v8" stroke="#9aa0a6" strokeWidth="3.500" strokeLinecap="round" /><rect x="10" y="7" width="20" height="3" rx="1.500" fill="#fff" opacity=".25" /></svg>;
    case 'star': return <svg className="clipx" width="32" height="32" viewBox="0 0 32 32"><path d="M16 3l3.800 8.200 8.800 1-6.500 6.100 1.800 8.800L16 22.600 8.100 27.100l1.800-8.800L3.400 12.200l8.800-1z" fill="#f7c948" stroke="var(--line)" strokeWidth="2.200" strokeLinejoin="round" /></svg>;
    default: return <i className="tape" />;
  }
}

const SEG: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };
const SEG_PATH: Record<string, string> = {
  a: 'M5 2h14l-3 3H8z', b: 'M20 3l-1 15-3-3V6z', c: 'M20 22l-1 15-3 -3V25z', d: 'M5 38h14l-3-3H8z',
  e: 'M4 22l3 3v9l-3 3z', f: 'M4 3l3 3v9l-3 3z', g: 'M5 20l3-3h8l3 3-3 3H8z',
};
export function LcdDigits({ text }: { text: string }) {
  const W = 24, GAP = 4;
  let x = 0;
  const parts: ReactNode[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ':') {
      parts.push(<g key={i} className="colon-seg" transform={`translate(${x})`}><rect x="3" y="12" width="5" height="5" className="seg-on" /><rect x="3" y="25" width="5" height="5" className="seg-on" /></g>);
      x += 12;
    } else {
      const on = SEG[ch] ?? '';
      parts.push(
        <g key={i} transform={`translate(${x})`}>
          {Object.keys(SEG_PATH).map((s) => <path key={s} d={SEG_PATH[s]} className={on.includes(s) ? 'seg-on' : 'seg-off'} />)}
        </g>,
      );
      x += W + GAP;
    }
  }
  return <svg viewBox={`0 0 ${x} 40`} aria-label={text}>{parts}</svg>;
}
