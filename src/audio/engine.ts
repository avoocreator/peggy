import { SFX_URLS, AMBIENT_URLS } from '../assets/manifest';
import { invoke, isTauri } from '../lib/tauri';
import { clamp } from '../lib/ids';

/**
 * Mesin audio (Web Audio API): dua bus terpisah, SFX dan Ambient, dengan
 * master mute. Buffer SFX di-preload sekali; ambient memakai loop mulus
 * dengan fade-in/out.
 */
type Amb = { name: string; src: AudioBufferSourceNode; gain: GainNode };

class Engine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private ambBus!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private ambBuffers = new Map<string, AudioBuffer>();
  private cur: Amb | null = null;
  private lastPlay = new Map<string, number>();
  private vols = { sfx: 0.8, amb: 0.5, muted: false };
  private want: string | null = null;
  onAmbientError: (name: string) => void = () => {};

  ensure(): AudioContext {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.ambBus = this.ctx.createGain();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.15;
      this.sfxBus.connect(this.master);
      this.ambBus.connect(this.master);
      this.master.connect(comp).connect(this.ctx.destination);
      this.applyVols(true);
      this.preload();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  /** Panggil dari gesture pengguna pertama. */
  unlock(): void { this.ensure(); }

  private async decode(url: string): Promise<AudioBuffer | null> {
    try {
      const r = await fetch(url);
      const ab = await r.arrayBuffer();
      return await this.ctx!.decodeAudioData(ab);
    } catch (e) { console.warn('audio decode', url, e); return null; }
  }

  async preload(): Promise<void> {
    await Promise.all(Object.entries(SFX_URLS).map(async ([n, u]) => {
      const b = await this.decode(u);
      if (b) this.buffers.set(n, b);
    }));
    if (this.want) this.startAmbient(this.want);
  }

  setVolumes(sfx: number, amb: number, muted: boolean): void {
    this.vols = { sfx, amb, muted };
    if (this.ctx) this.applyVols(false);
  }
  private applyVols(immediate: boolean): void {
    const t = this.ctx!.currentTime;
    const set = (g: GainNode, v: number) => immediate ? (g.gain.value = v) : g.gain.setTargetAtTime(v, t, 0.04);
    set(this.master, this.vols.muted ? 0 : 1);
    set(this.sfxBus, this.vols.sfx);
    set(this.ambBus, this.vols.amb);
  }

  play(name: string, o: { rate?: number; gain?: number; detune?: number; minGap?: number } = {}): void {
    if (this.vols.muted || this.vols.sfx <= 0) return;
    const ctx = this.ensure();
    const buf = this.buffers.get(name);
    if (!buf) return;
    const now = ctx.currentTime;
    const gap = o.minGap ?? 0.03;
    if (now - (this.lastPlay.get(name) ?? -1) < gap) return;
    this.lastPlay.set(name, now);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    // variasi halus agar tidak terdengar "mesin"
    src.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() - 0.5) * 0.07);
    const g = ctx.createGain();
    g.gain.value = o.gain ?? 1;
    src.connect(g).connect(this.sfxBus);
    src.start();
  }

  private async getAmbBuffer(name: string): Promise<AudioBuffer | null> {
    const hit = this.ambBuffers.get(name);
    if (hit) return hit;
    let buf: AudioBuffer | null = null;
    if (name.startsWith('local:')) {
      if (isTauri) {
        try {
          const bytes = await invoke<ArrayBuffer>('read_app_file', { sub: 'audio', name: name.slice(6) });
          buf = await this.ctx!.decodeAudioData(bytes);
        } catch { buf = null; }
      } else {
        const url = localObjectUrls.get(name);
        if (url) buf = await this.decode(url);
      }
    } else if (AMBIENT_URLS[name]) {
      buf = await this.decode(AMBIENT_URLS[name]);
    }
    if (buf) this.ambBuffers.set(name, buf);
    return buf;
  }

  /** Mulai ambient dengan fade-in. Mengganti ambient sebelumnya dengan crossfade. */
  async startAmbient(name: string, fade = 1.8): Promise<void> {
    this.want = name;
    if (!this.ctx) return;
    if (this.cur?.name === name) { this.fadeTo(this.cur, 1, fade); return; }
    const buf = await this.getAmbBuffer(name);
    if (this.want !== name) return;
    if (!buf) { this.onAmbientError(name); return; }
    const ctx = this.ensure();
    if (this.cur) this.stopCurrent(fade);
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(gain).connect(this.ambBus);
    src.start(0, Math.random() * Math.max(0, buf.duration - 1));
    const a: Amb = { name, src, gain };
    this.cur = a;
    this.fadeTo(a, 1, fade);
  }

  private fadeTo(a: Amb, v: number, sec: number): void {
    const t = this.ctx!.currentTime;
    a.gain.gain.cancelScheduledValues(t);
    a.gain.gain.setValueAtTime(a.gain.gain.value, t);
    a.gain.gain.linearRampToValueAtTime(clamp(v, 0, 1), t + Math.max(0.02, sec));
  }
  private stopCurrent(fade: number): void {
    const a = this.cur; if (!a) return;
    this.fadeTo(a, 0, fade);
    window.setTimeout(() => { try { a.src.stop(); } catch { /* sudah berhenti */ } a.src.disconnect(); a.gain.disconnect(); }, fade * 1000 + 100);
    if (this.cur === a) this.cur = null;
  }
  /** Fade-out dan berhenti. */
  stopAmbient(fade = 2.2): void { this.want = null; this.stopCurrent(fade); }
  /** Kecilkan pelan-pelan (jeda) tanpa menghentikan sumber. */
  duckAmbient(fade = 1.2): void { if (this.cur) this.fadeTo(this.cur, 0.0, fade); }
  resumeAmbient(fade = 1.2): void { if (this.cur) this.fadeTo(this.cur, 1, fade); }
  get ambientName(): string | null { return this.cur?.name ?? null; }
}

export const audio = new Engine();
export const localObjectUrls = new Map<string, string>();

// Pintasan bernama untuk aksi UI
export const sfx = (name: string, o?: Parameters<Engine['play']>[1]) => audio.play(name, o);

/** Pasang pembuka audio pada gesture pertama. */
export function installAudioUnlock(): void {
  const h = () => { audio.unlock(); };
  window.addEventListener('pointerdown', h, { once: true, capture: true });
  window.addEventListener('keydown', h, { once: true, capture: true });
}
