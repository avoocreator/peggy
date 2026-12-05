import { useEffect, useState } from 'react';
import { WidgetInst } from '../../store/schema';
import { getMedia, mediaCmd, MediaInfo } from '../../lib/system';
import { isPreview } from '../../store/wdata';
import { sfx } from '../../audio/engine';

export function NowPlaying({ inst }: { inst: WidgetInst }) {
  const [m, setM] = useState<MediaInfo | null>(isPreview(inst) ? { title: 'Lagu contoh', artist: 'Penyanyi', app: 'Spotify', playing: true } : null);
  useEffect(() => {
    if (isPreview(inst)) return;
    let dead = false;
    const tick = () => getMedia().then((x) => { if (!dead) setM(x); });
    tick(); const t = window.setInterval(tick, 2000);
    return () => { dead = true; window.clearInterval(t); };
  }, [inst]);
  const act = (c: 'play_pause' | 'next' | 'prev') => { sfx(c === 'play_pause' ? 'click' : 'tick'); mediaCmd(c); if (c === 'play_pause') setM((x) => (x ? { ...x, playing: !x.playing } : x)); window.setTimeout(() => getMedia().then(setM), 600); };
  const playing = !!m?.playing;
  return (
    <div className={`wcard nowplaying ${playing ? 'on' : ''}`}>
      <div className="np-tape">
        <div className="np-reel l"><i /></div>
        <div className="np-label"><b className={m && m.title.length > 18 ? 'mq' : ''}><span>{m ? m.title : 'tidak ada musik'}</span></b><small>{m ? `${m.artist}${m.app ? ' · ' + m.app : ''}` : 'putar sesuatu di Spotify / browser'}</small></div>
        <div className="np-reel r"><i /></div>
      </div>
      <div className="np-btns">
        <button aria-label="sebelumnya" onClick={() => act('prev')}>⏮</button>
        <button className="main" aria-label={playing ? 'jeda' : 'putar'} onClick={() => act('play_pause')}>{playing ? '⏸' : '▶'}</button>
        <button aria-label="berikutnya" onClick={() => act('next')}>⏭</button>
      </div>
    </div>
  );
}
