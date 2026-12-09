import { useEffect, useRef, useState } from 'react';
import { useData } from '../../store/store';
import { useWData } from '../../store/wdata';
import { importPhoto, pickPath, usePhotoUrl } from '../../lib/files';
import { isTauri } from '../../lib/tauri';
import { T } from '../../lib/strings';
import { sfx } from '../../audio/engine';
import type { PhotoFrameStyle, WidgetInst } from '../../store/schema';

interface SinglePhotoState {
  file: string | null;
  caption: string;
  frame: PhotoFrameStyle;
}

const FRAME_STYLES: { id: PhotoFrameStyle; name: string; swatch: string }[] = [
  { id: 'polaroid', name: 'Polaroid', swatch: '#ffffff' },
  { id: 'none', name: 'Tanpa frame', swatch: '#cbd5e1' },
  { id: 'classic', name: 'Bingkai klasik', swatch: '#f5f0e4' },
  { id: 'washi', name: 'Washi tape', swatch: '#f7c6d4' },
  { id: 'pushpin', name: 'Paku payung', swatch: '#f5b81c' },
  { id: 'wood', name: 'Bingkai kayu', swatch: '#b97b42' },
  { id: 'film', name: 'Film strip', swatch: '#22262e' },
];

const Placeholder = () => (
  <svg viewBox="0 0 180 140" preserveAspectRatio="xMidYMid slice" className="pf-ph-svg">
    <rect width="180" height="82" fill="#f7c96d" />
    <rect y="82" width="180" height="58" fill="#5c9ce6" />
    <circle cx="132" cy="36" r="18" fill="#fff4c4" />
    <path d="M0 140 L52 78 L94 114 L126 86 L180 140 Z" fill="#3a6fa8" opacity="0.88" />
    <path d="M0 140 L36 102 L72 140 Z" fill="#274e7a" opacity="0.82" />
  </svg>
);

export function Polaroids({ inst }: { inst: WidgetInst }) {
  // Preserve legacy first polaroid photo if an existing board already had one
  const legacyFirst = useData((d) => d.polaroids?.[0]);
  const [photo, setPhoto] = useWData<SinglePhotoState>(inst.id, {
    file: legacyFirst?.file ?? null,
    caption: legacyFirst?.caption ?? '',
    frame: legacyFirst?.frame ?? 'polaroid',
  });

  const url = usePhotoUrl(photo.file);
  const [shot, setShot] = useState(false);
  const [editCap, setEditCap] = useState(false);
  const [pickingFrame, setPickingFrame] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pickingFrame) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setPickingFrame(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickingFrame(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [pickingFrame]);

  const frame: PhotoFrameStyle = photo.frame ?? 'polaroid';
  const curStyle = FRAME_STYLES.find((f) => f.id === frame) ?? FRAME_STYLES[0];
  const showCap = frame === 'polaroid' || frame === 'classic' || frame === 'film';

  const flash = () => {
    setShot(true);
    window.setTimeout(() => setShot(false), 500);
  };

  useEffect(() => {
    const onDropPhoto = (e: Event) => {
      const detail = (e as CustomEvent<{ id: string; file: string }>).detail;
      if (detail?.id === inst.id && detail.file) {
        setPhoto({ ...photo, file: detail.file });
        flash();
        sfx('shutter');
      }
    };
    window.addEventListener('pp:photo-drop', onDropPhoto);
    return () => window.removeEventListener('pp:photo-drop', onDropPhoto);
  }, [inst.id, photo, setPhoto]);

  const choose = async () => {
    setPickingFrame(false);
    if (isTauri) {
      const p = await pickPath(false, true);
      if (!p) return;
      const f = await importPhoto(p);
      if (f) {
        setPhoto({ ...photo, file: f });
        flash();
        sfx('shutter');
      }
    } else {
      fileRef.current?.click();
    }
  };

  return (
    <div
      ref={rootRef}
      className={`pframe f-${frame} ${shot ? 'shot' : ''} ${pickingFrame ? 'menu-open' : ''}`}
      data-photo-widget={inst.id}
    >
      {frame === 'washi' && (
        <>
          <i className="pf-washi-l" aria-hidden="true" />
          <i className="pf-washi-r" aria-hidden="true" />
        </>
      )}
      {frame === 'pushpin' && <i className="pf-pin" aria-hidden="true" />}

      <div className="pf-tools" onPointerDown={(e) => e.stopPropagation()}>
        <button
          className={`pf-tbtn ${pickingFrame ? 'on' : ''}`}
          title={`Bingkai: ${curStyle.name} — klik untuk pilih gaya`}
          aria-label="pilih gaya bingkai foto"
          onClick={(e) => {
            e.stopPropagation();
            sfx('click');
            setPickingFrame((v) => !v);
          }}
        >
          <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3" /><rect x="7" y="7" width="10" height="10" rx="1" /></svg>
        </button>
        <button
          className="pf-tbtn"
          title="Pilih / ganti foto"
          aria-label="pilih foto"
          onClick={(e) => {
            e.stopPropagation();
            void choose();
          }}
        >
          <svg viewBox="0 0 24 24"><path d="M4 8h3l2-2h6l2 2h3a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.5" r="3" /></svg>
        </button>
        {photo.file && (
          <button
            className="pf-tbtn danger"
            title="Kosongkan foto"
            aria-label="kosongkan foto"
            onClick={(e) => {
              e.stopPropagation();
              setPhoto({ ...photo, file: null });
              sfx('paper-peel');
            }}
          >
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        )}
      </div>

      {pickingFrame && (
        <div className="pf-popover" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
          <div className="pf-pop-title">Gaya bingkai</div>
          <div className="pf-swatches">
            {FRAME_STYLES.map((st) => (
              <button
                key={st.id}
                className={`pf-sw ${frame === st.id ? 'on' : ''}`}
                onClick={() => {
                  setPhoto({ ...photo, frame: st.id });
                  sfx('tick', { gain: 0.9 });
                  setPickingFrame(false);
                }}
              >
                <i style={{ background: st.swatch }} />
                <span>{st.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="pf-img" onClick={() => void choose()} title="Klik atau seret foto ke sini">
        {photo.file && url ? (
          <img src={url} alt={photo.caption || 'foto'} draggable={false} />
        ) : (
          <div className="pf-empty">
            <Placeholder />
            <span className="pf-hint">klik / seret foto</span>
          </div>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            const d = await importPhoto(f);
            if (d) {
              setPhoto({ ...photo, file: d });
              flash();
              sfx('shutter');
            }
          }
          e.target.value = '';
        }}
      />

      {showCap && (
        <div className="pf-cap" onClick={() => setEditCap(true)}>
          {editCap ? (
            <input
              autoFocus
              maxLength={28}
              defaultValue={photo.caption}
              onPointerDown={(e) => e.stopPropagation()}
              onBlur={(e) => {
                setEditCap(false);
                setPhoto({ ...photo, caption: e.target.value });
              }}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === 'Escape') && (e.target as HTMLInputElement).blur()}
            />
          ) : (
            photo.caption || <span className="p">{T.polaroidCaption}</span>
          )}
        </div>
      )}
    </div>
  );
}
