import type { ReactElement } from 'react';
import { useData } from '../../store/store';
import { useEffectiveTheme } from '../../lib/hooks';
import { T } from '../../lib/strings';
import { sfx } from '../../audio/engine';
import { ClipDeco } from '../common';

const L = 'var(--line)';
const ART: Record<string, ReactElement> = {
  sunny: (<svg viewBox="0 0 140 140">{[0, 72, 144, 216, 288].map((a) => (<g key={a} transform={`rotate(${a} 70 70)`}><g className="petal"><ellipse cx="70" cy="30" rx="18" ry="26" fill="#f08bb4" stroke={L} strokeWidth="3.500" /></g></g>))}<circle cx="70" cy="70" r="20" fill="#f5b81c" stroke={L} strokeWidth="3.500" /><circle cx="64" cy="64" r="5" fill="#fff" opacity=".5" /></svg>),
  midnight: (<svg viewBox="0 0 140 140"><path d="M96 20a52 52 0 1 0 28 76A44 44 0 0 1 96 20z" fill="#ffd98a" stroke={L} strokeWidth="3.500" strokeLinejoin="round" /><g className="star"><path d="M104 40l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fff4c4" stroke={L} strokeWidth="2" /></g><circle cx="46" cy="96" r="5" fill="#fff4c4" className="star" /></svg>),
  matcha: (<svg viewBox="0 0 140 140"><path d="M70 126V60" stroke={L} strokeWidth="5" strokeLinecap="round" />{[[-1, 40], [1, 62], [-1, 84]].map(([s, y], i) => (<path key={i} className="petal" d={`M70 ${y + 22}c${s * 44} -4 ${s * 50} -34 ${s * 46} -48c${-s * 30} 6 ${-s * 46} 20 ${-s * 46} 48z`} fill={i === 1 ? '#6ea143' : '#8dbb5c'} stroke={L} strokeWidth="3.500" strokeLinejoin="round" />))}<path d="M70 40c-18 -6 -16 -26 0 -34c16 8 18 28 0 34z" fill="#8dbb5c" stroke={L} strokeWidth="3.500" /></svg>),
  y2k: (<svg viewBox="0 0 140 140"><rect x="14" y="22" width="112" height="96" fill="#fff" stroke={L} strokeWidth="3.500" /><rect x="14" y="22" width="112" height="22" fill="#9ed4ff" stroke={L} strokeWidth="3.500" /><rect x="22" y="29" width="8" height="8" fill="#ff6fb1" stroke={L} strokeWidth="2" /><path d="M70 62l7 15 16 2-12 11 4 16-15-9-15 9 4-16-12-11 16-2z" fill="#ffd84a" stroke={L} strokeWidth="3" strokeLinejoin="round" className="petal" /></svg>),
  stationery: (<svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="46" fill="#c8372d" stroke={L} strokeWidth="3.500" /><path d="M48 52h44M70 52v46M52 74h36M52 96h36" stroke="#fff8f0" strokeWidth="8" strokeLinecap="round" /><rect x="14" y="108" width="112" height="14" rx="3" fill="#f6ccd0" stroke={L} strokeWidth="3" transform="rotate(-4 70 115)" opacity=".9" /></svg>),
  library: (<svg viewBox="0 0 140 140"><path d="M20 38c22-8 38-4 50 6 12-10 28-14 50-6v78c-22-8-38-4-50 6-12-10-28-14-50-6z" fill="#f3e7cf" stroke={L} strokeWidth="3.500" strokeLinejoin="round" /><path d="M70 44v78" stroke={L} strokeWidth="3.500" /><path d="M32 56c10-3 20-1 30 5M32 72c10-3 20-1 30 5M78 61c10-6 20-8 30-5M78 77c10-6 20-8 30-5" stroke="#b8893a" strokeWidth="3" fill="none" strokeLinecap="round" /><path d="M96 20l6 8-6 8-6-8z" fill="#b8893a" stroke={L} strokeWidth="2.500" className="star" /></svg>),
  blueprint: (<svg viewBox="0 0 140 140"><circle cx="70" cy="76" r="44" fill="none" stroke={L} strokeWidth="3.500" strokeDasharray="6 5" /><path d="M70 14l-26 98M70 14l26 98" stroke={L} strokeWidth="5" strokeLinecap="round" /><circle cx="70" cy="14" r="8" fill="#ffe14d" stroke={L} strokeWidth="3.500" /><path d="M44 112h52" stroke={L} strokeWidth="3.500" /><path d="M52 90h36" stroke={L} strokeWidth="3" /></svg>),
  crt: (<svg viewBox="0 0 140 140"><rect x="20" y="24" width="100" height="78" rx="12" fill="#06100a" stroke={L} strokeWidth="3.500" /><path d="M42 58l12 8-12 8M64 76h22" stroke="#7dff9b" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" className="star" /><rect x="52" y="108" width="36" height="10" fill="#16241a" stroke={L} strokeWidth="3" /><path d="M20 40h100M20 56h100M20 72h100M20 88h100" stroke="#7dff9b" opacity=".08" strokeWidth="2" /></svg>),
};

export function Brand() {
  const theme = useEffectiveTheme();
  const clip = useData((d) => d.settings.clipStyle);
  return (
    <div className="card brand" onClick={() => sfx('pop', { rate: 1.2 })}>
      <ClipDeco style={clip === 'tape' ? 'tape' : 'pin'} />
      {ART[theme] ?? ART.sunny}
      <div className="name display">{T.appName}</div>
      <div className="tag">{T.tagline}</div>
    </div>
  );
}
