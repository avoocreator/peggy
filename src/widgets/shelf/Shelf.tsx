import { useState, type ReactElement } from 'react';
import { useData } from '../../store/store';
import { sfx } from '../../audio/engine';

const Plant = () => (
  <svg width="62" height="82" viewBox="0 0 62 82">
    <g style={{ transformOrigin: '31px 54px' }}>
      <g className="leaf"><path d="M31 54C20 44 14 30 18 14c10 6 15 22 13 40z" fill="#4f9a55" stroke="var(--line)" strokeWidth="2.200" strokeLinejoin="round" /></g>
      <g className="leaf"><path d="M31 54C42 44 48 30 44 14c-10 6-15 22-13 40z" fill="#5fb066" stroke="var(--line)" strokeWidth="2.200" strokeLinejoin="round" /></g>
      <g className="leaf"><path d="M31 54C27 38 29 22 31 6c4 16 5 32 0 48z" fill="#3d8a47" stroke="var(--line)" strokeWidth="2.200" strokeLinejoin="round" /></g>
    </g>
    <path d="M12 54h38l-4 24H16z" fill="#e8795a" stroke="var(--line)" strokeWidth="2.400" strokeLinejoin="round" />
    <rect x="10" y="50" width="42" height="9" rx="2" fill="#f08a6a" stroke="var(--line)" strokeWidth="2.400" />
    <path d="M18 66h26" stroke="#fff" opacity=".35" strokeWidth="2" />
  </svg>
);
const Mug = () => (
  <svg width="54" height="52" viewBox="0 0 54 52">
    <path className="steam" d="M17 12c-3-3 3-5 0-9" stroke="var(--line)" strokeWidth="2" fill="none" strokeLinecap="round" />
    <path className="steam" d="M26 12c-3-3 3-5 0-9" stroke="var(--line)" strokeWidth="2" fill="none" strokeLinecap="round" />
    <path d="M42 22h4a5 5 0 0 1 0 12h-5" fill="none" stroke="var(--line)" strokeWidth="3" />
    <rect x="6" y="14" width="38" height="34" rx="6" fill="#f7d65a" stroke="var(--line)" strokeWidth="2.600" />
    <circle cx="19" cy="29" r="2.200" fill="var(--line)" /><circle cx="32" cy="29" r="2.200" fill="var(--line)" /><path d="M18 36q7 6 15 0" stroke="var(--line)" strokeWidth="2.400" fill="none" strokeLinecap="round" />
  </svg>
);
const Camera = () => (
  <svg width="64" height="50" viewBox="0 0 64 50">
    <rect x="3" y="12" width="58" height="34" rx="6" fill="#4a90d9" stroke="var(--line)" strokeWidth="2.600" />
    <rect x="3" y="12" width="58" height="9" fill="#f5f1e6" stroke="var(--line)" strokeWidth="2.600" /><rect x="40" y="5" width="14" height="8" rx="2" fill="#f5f1e6" stroke="var(--line)" strokeWidth="2.400" />
    <circle cx="30" cy="31" r="11" fill="#f5f1e6" stroke="var(--line)" strokeWidth="2.600" /><circle cx="30" cy="31" r="6" fill="#2b3a67" stroke="var(--line)" strokeWidth="2" /><circle cx="28" cy="29" r="1.800" fill="#fff" />
  </svg>
);
const Books = () => (
  <svg width="74" height="62" viewBox="0 0 74 62">
    <rect x="4" y="38" width="62" height="16" rx="2" fill="#4c8a6a" stroke="var(--line)" strokeWidth="2.600" /><rect x="8" y="22" width="58" height="16" rx="2" fill="#d65a57" stroke="var(--line)" strokeWidth="2.600" /><rect x="2" y="6" width="56" height="16" rx="2" fill="#6a8fd0" stroke="var(--line)" strokeWidth="2.600" />
    <path d="M12 46h40M16 30h36M10 14h34" stroke="#fff" opacity=".4" strokeWidth="2" /><g className="leaf"><path d="M64 20V8M64 20c-5-3-5-10-2-12M64 20c5-3 5-10 2-12" stroke="var(--line)" strokeWidth="2.200" fill="#6cc070" /></g>
  </svg>
);
const Cactus = () => (<svg width="44" height="62" viewBox="0 0 44 62"><path d="M22 10c5 0 7 3 7 7v26H15V17c0-4 2-7 7-7z" fill="#5fae6a" stroke="var(--line)" strokeWidth="2.400" /><path d="M15 28H9a4 4 0 0 1-4-4v-6M29 34h6a4 4 0 0 0 4-4v-8" fill="none" stroke="var(--line)" strokeWidth="6" strokeLinecap="round" /><path d="M15 28H9a4 4 0 0 1-4-4v-6M29 34h6a4 4 0 0 0 4-4v-8" fill="none" stroke="#5fae6a" strokeWidth="2.200" strokeLinecap="round" /><path d="M22 18v18" stroke="#fff" opacity=".3" strokeWidth="2" /><path d="M10 42h24l-3 16H13z" fill="#b8825a" stroke="var(--line)" strokeWidth="2.400" strokeLinejoin="round" /></svg>);
const Lamp = () => (<svg width="58" height="78" viewBox="0 0 58 78"><ellipse className="lamp-glow" cx="29" cy="30" rx="30" ry="26" fill="#ffd36a" opacity=".35" /><path d="M29 22l-14 16h28z" fill="#ffd36a" stroke="var(--line)" strokeWidth="2.400" strokeLinejoin="round" /><path d="M29 38v32" stroke="var(--line)" strokeWidth="4" /><ellipse cx="29" cy="72" rx="16" ry="5" fill="#8a6a4a" stroke="var(--line)" strokeWidth="2.400" /></svg>);
const Frame = () => (<svg width="52" height="62" viewBox="0 0 52 62"><path d="M14 58l20-14" stroke="var(--line)" strokeWidth="3" strokeLinecap="round" /><rect x="4" y="6" width="42" height="42" rx="3" fill="#b8825a" stroke="var(--line)" strokeWidth="2.600" /><rect x="10" y="12" width="30" height="30" fill="#bfe3ff" stroke="var(--line)" strokeWidth="2" /><circle cx="30" cy="22" r="4" fill="#ffd36a" /><path d="M10 42l10-10 8 6 6-6 6 8v2z" fill="#6cc070" /></svg>);
const Teapot = () => (<svg width="64" height="52" viewBox="0 0 64 52"><path d="M50 18h4a5 5 0 0 1 0 12h-5" fill="none" stroke="var(--line)" strokeWidth="3" /><path d="M8 12l8 4M10 14l-3 12" stroke="var(--line)" strokeWidth="5" strokeLinecap="round" /><ellipse cx="29" cy="30" rx="20" ry="17" fill="#6ec1c9" stroke="var(--line)" strokeWidth="2.600" /><rect x="15" y="10" width="28" height="7" rx="3" fill="#59a8b0" stroke="var(--line)" strokeWidth="2.400" /><path d="M16 32q13 8 26 0" stroke="#fff" opacity=".4" strokeWidth="2.400" fill="none" /></svg>);
const Trophy = () => (<svg width="48" height="62" viewBox="0 0 48 62"><path d="M10 6h28v14a14 14 0 0 1-28 0z" fill="#f7c948" stroke="var(--line)" strokeWidth="2.600" /><path d="M10 10H3c0 8 3 12 8 12M38 10h7c0 8-3 12-8 12" fill="none" stroke="var(--line)" strokeWidth="2.600" /><path d="M24 34v10M14 54h20l-2-10H16z" fill="#f7c948" stroke="var(--line)" strokeWidth="2.600" strokeLinejoin="round" /><path d="M16 12v8" stroke="#fff" opacity=".6" strokeWidth="3" strokeLinecap="round" /></svg>);

const EXTRAS: Record<string, ReactElement> = { 'shelf:cactus': <Cactus />, 'shelf:lamp': <Lamp />, 'shelf:frame': <Frame />, 'shelf:teapot': <Teapot />, 'shelf:trophy': <Trophy /> };

export function Shelf() {
  const extras = useData((d) => d.economy.shelf);
  const [wob, setWob] = useState('');
  const poke = (k: string) => { sfx('pop', { rate: 0.8 + Math.random() * 0.6 }); setWob(k); };
  const items: [string, number, ReactElement][] = [['plant', 6, <Plant />], ['mug', 78, <Mug />], ['camera', 130, <Camera />], ['books', 198, <Books />]];
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {items.map(([k, x, el]) => (
        <div key={k} className="shelf-item" style={{ left: x, transform: wob === k ? 'rotate(-5deg) translateY(-6px)' : undefined }} onClick={() => poke(k)} onMouseLeave={() => setWob('')}>{el}</div>
      ))}
      {extras.map((id, i) => (
        <div key={id} className="shelf-item" style={{ left: 282 + i * 46 - (id === 'shelf:teapot' ? 8 : 0) }} onClick={() => poke(id)}>{EXTRAS[id]}</div>
      ))}
      <div className="shelf-plank" />
    </div>
  );
}
