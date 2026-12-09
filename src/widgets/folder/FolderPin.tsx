import { useEffect, useRef, useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { useWData } from '../../store/wdata';
import { pickPath } from '../../lib/files';
import { openFolder } from '../../lib/system';
import { toast } from '../../store/actions';
import { isTauri } from '../../lib/tauri';
import { sfx } from '../../audio/engine';

export type FolderStyle = 'manila' | 'cobalt' | 'coral' | 'mint' | 'frosted' | 'dark';

interface FolderState {
  path: string | null;
  name: string;
  style: FolderStyle;
}

const STYLES: { id: FolderStyle; name: string; swatch: string }[] = [
  { id: 'manila', name: 'Manila', swatch: '#f3c15b' },
  { id: 'cobalt', name: 'Biru Arsip', swatch: '#3d74d6' },
  { id: 'coral', name: 'Pastel Pink', swatch: '#f29cb0' },
  { id: 'mint', name: 'Mint Segar', swatch: '#7cc99c' },
  { id: 'frosted', name: 'Kaca Bening', swatch: '#dbe6f6' },
  { id: 'dark', name: 'Gelap Navy', swatch: '#24304a' },
];

const folderBaseName = (p: string) => {
  const clean = p.replace(/[\\/]+$/, '');
  return clean.split(/[\\/]/).pop() || clean;
};

function FolderGraphic({ style, bound }: { style: FolderStyle; bound: boolean }) {
  return (
    <div className={`fp-ico st-${style} ${bound ? 'bound' : 'empty'}`} aria-hidden="true">
      <svg viewBox="0 0 110 86" className="fp-svg">
        {/* Back plate & tab */}
        <path
          className="fp-back"
          d="M10 18 C10 12 14 9 20 9 L42 9 C46 9 48 11 51 15 L55 20 L92 20 C98 20 101 24 101 29 L101 72 C101 77 97 80 92 80 L18 80 C13 80 10 77 10 72 Z"
        />
        {/* Paper sheets peeking out inside */}
        <rect className="fp-sheet s2" x="20" y="19" width="70" height="24" rx="4" />
        <rect className="fp-sheet s1" x="16" y="24" width="78" height="26" rx="4" />
        {/* Front flap */}
        <path
          className="fp-front"
          d="M8 32 C8 28 11 25 16 25 L94 25 C99 25 102 28 102 32 L98 73 C97.5 77.5 94.5 80 90 80 L20 80 C15.5 80 12.5 77.5 12 73 Z"
        />
        {/* Decorative detail per style */}
        {style === 'cobalt' && <rect className="fp-label-strip" x="26" y="45" width="58" height="14" rx="4" />}
        {style === 'coral' && <circle className="fp-dot-accent" cx="84" cy="40" r="5" />}
        {style === 'mint' && <rect className="fp-tab-mark" x="72" y="25" width="16" height="10" rx="2" />}
        {style === 'dark' && <rect className="fp-tab-mark" x="20" y="13" width="22" height="5" rx="2.5" />}
        {!bound && (
          <g className="fp-plus-mark">
            <line x1="55" y1="43" x2="55" y2="63" />
            <line x1="45" y1="53" x2="65" y2="53" />
          </g>
        )}
      </svg>
    </div>
  );
}

export function FolderPin({ inst }: { inst: WidgetInst }) {
  const [data, setData] = useWData<FolderState>(inst.id, { path: null, name: 'Pilih folder…', style: 'manila' });
  const [pickingStyle, setPickingStyle] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [pop, setPop] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickingStyle) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setPickingStyle(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickingStyle(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [pickingStyle]);

  const style: FolderStyle = data.style ?? 'manila';

  const triggerPop = () => {
    setPop(true);
    window.setTimeout(() => setPop(false), 320);
  };

  const chooseFolder = async () => {
    sfx('click');
    if (!isTauri) {
      const demo = 'C:\\Users\\Demo\\Dokumen';
      setData({ ...data, path: demo, name: 'Dokumen' });
      sfx('paper-stick');
      triggerPop();
      return;
    }
    const p = await pickPath(true);
    if (!p) return;
    setData({ ...data, path: p, name: folderBaseName(p) });
    sfx('paper-stick');
    triggerPop();
  };

  const handleMainClick = async () => {
    if (renaming) return;
    setPickingStyle(false);
    if (!data.path) {
      await chooseFolder();
      return;
    }
    sfx('pop');
    triggerPop();
    try {
      await openFolder(data.path);
    } catch {
      toast('Folder tidak ditemukan — klik ikon ganti untuk memilih ulang.');
    }
  };

  return (
    <div
      ref={rootRef}
      className={`fpin ${pop ? 'pop' : ''} ${pickingStyle ? 'menu-open' : ''}`}
    >
      <div className="fp-tools" onPointerDown={(e) => e.stopPropagation()}>
        <button
          className={`fp-tbtn ${pickingStyle ? 'on' : ''}`}
          title="Ganti model folder"
          aria-label="ganti model folder"
          onClick={(e) => {
            e.stopPropagation();
            sfx('click');
            setPickingStyle((v) => !v);
          }}
        >
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><circle cx="9" cy="10" r="1.4" fill="currentColor" /><circle cx="15" cy="10" r="1.4" fill="currentColor" /><circle cx="12" cy="15" r="1.4" fill="currentColor" /></svg>
        </button>
        {data.path && (
          <button
            className="fp-tbtn"
            title="Ganti folder tujuan"
            aria-label="ganti folder tujuan"
            onClick={(e) => {
              e.stopPropagation();
              void chooseFolder();
            }}
          >
            <svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
          </button>
        )}
      </div>

      {pickingStyle && (
        <div className="fp-popover" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
          <div className="fp-pop-title">Model folder</div>
          <div className="fp-swatches">
            {STYLES.map((s) => (
              <button
                key={s.id}
                className={`fp-sw ${style === s.id ? 'on' : ''}`}
                title={s.name}
                onClick={() => {
                  setData({ ...data, style: s.id });
                  sfx('tick', { gain: 0.9 });
                  setPickingStyle(false);
                }}
              >
                <i style={{ background: s.swatch }} />
                <span>{s.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        className="fp-hit"
        onClick={() => void handleMainClick()}
        title={data.path ? `Buka folder: ${data.path}` : 'Klik untuk memilih folder yang mau di-pin'}
      >
        <FolderGraphic style={style} bound={Boolean(data.path)} />
        <div
          className={`fp-name ${!data.path ? 'muted' : ''}`}
          onDoubleClick={(e) => {
            if (!data.path) return;
            e.stopPropagation();
            setRenaming(true);
          }}
          title={data.path ? 'Klik dua kali untuk ganti nama label' : undefined}
        >
          {renaming ? (
            <input
              autoFocus
              maxLength={28}
              defaultValue={data.name}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onBlur={(e) => {
                setRenaming(false);
                const val = e.target.value.trim();
                if (val) setData({ ...data, name: val });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur();
              }}
            />
          ) : (
            <span>{data.name}</span>
          )}
        </div>
      </div>
    </div>
  );
}
