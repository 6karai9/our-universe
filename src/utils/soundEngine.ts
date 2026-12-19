import { musicFiles } from 'virtual:music-manifest';
import { macSfx, type SfxType } from './sfx';

const TARGET_MUSIC_VOLUME = 0.42;

function resolveMusicUrl(filename: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}music/${encodeURIComponent(filename)}`;
}

/**
 * Coordinates background music (from `public/music/` if uploaded, or soft ocean ambient fallback)
 * alongside macOS-inspired UI sound effects.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private nodes: AudioNode[] = [];
  private lfoTimer: number | null = null;

  private audioEl: HTMLAudioElement | null = null;
  private trackIndex = 0;
  private fadeRaf: number | null = null;
  private isPlaying = false;

  private ensureContext(): AudioContext | null {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public hasCustomMusic(): boolean {
    return musicFiles.length > 0;
  }

  public toggle(): boolean {
    const ctx = this.ensureContext();
    if (this.isPlaying) {
      if (ctx) macSfx.play(ctx, 'toggleOff');
      this.stop();
      return false;
    }
    this.start();
    if (ctx) macSfx.play(ctx, 'toggleOn');
    return true;
  }

  public playSfx(type: SfxType): void {
    if (!this.isPlaying) return;
    const ctx = this.ensureContext();
    if (ctx) {
      macSfx.play(ctx, type);
    }
  }

  public start(): void {
    if (this.isPlaying) return;
    this.ensureContext();
    this.isPlaying = true;

    if (musicFiles.length > 0) {
      this.startCustomMusic();
    } else {
      this.startAmbientFallback();
    }
  }

  public stop(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;

    if (musicFiles.length > 0) {
      this.stopCustomMusic();
    } else {
      this.stopAmbientFallback();
    }
  }

  private startCustomMusic(): void {
    if (!this.audioEl) {
      const audio = new window.Audio(resolveMusicUrl(musicFiles[this.trackIndex]));
      audio.preload = 'auto';
      audio.loop = musicFiles.length === 1;
      audio.addEventListener('ended', () => {
        if (musicFiles.length > 1 && this.isPlaying) {
          this.trackIndex = (this.trackIndex + 1) % musicFiles.length;
          audio.src = resolveMusicUrl(musicFiles[this.trackIndex]);
          void audio.play().catch(() => {});
        }
      });
      this.audioEl = audio;
    }

    const audio = this.audioEl;
    this.fadeAudioVolume(audio, TARGET_MUSIC_VOLUME, 1400, true);
  }

  private stopCustomMusic(): void {
    if (!this.audioEl) return;
    const audio = this.audioEl;
    this.fadeAudioVolume(audio, 0, 420, false, () => {
      audio.pause();
    });
  }

  private fadeAudioVolume(
    audio: HTMLAudioElement,
    target: number,
    durationMs: number,
    playFirst: boolean,
    onDone?: () => void,
  ): void {
    if (this.fadeRaf !== null) {
      window.cancelAnimationFrame(this.fadeRaf);
      this.fadeRaf = null;
    }

    let startVol = target > 0 ? 0.01 : TARGET_MUSIC_VOLUME;
    try {
      if (playFirst && audio.paused) {
        audio.volume = 0.01;
      }
      startVol = audio.volume;
    } catch {
      // Read-only volume on iOS Safari
    }

    if (playFirst) {
      void audio.play().catch(() => {});
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 2);
      const nextVol = Math.max(0, Math.min(1, startVol + (target - startVol) * eased));
      try {
        audio.volume = nextVol;
      } catch {
        // Ignore on devices with fixed hardware volume
      }
      if (progress < 1) {
        this.fadeRaf = window.requestAnimationFrame(tick);
      } else {
        this.fadeRaf = null;
        onDone?.();
      }
    };
    this.fadeRaf = window.requestAnimationFrame(tick);
  }

  private startAmbientFallback(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 1.8);
    master.connect(ctx.destination);
    this.masterGain = master;

    const bufferSize = ctx.sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.6;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 310;
    oceanFilter.Q.value = 0.7;

    const oceanGain = ctx.createGain();
    oceanGain.gain.value = 0.24;

    const waveLfo = ctx.createOscillator();
    waveLfo.type = 'sine';
    waveLfo.frequency.value = 0.11;
    const waveLfoGain = ctx.createGain();
    waveLfoGain.gain.value = 170;
    waveLfo.connect(waveLfoGain);
    waveLfoGain.connect(oceanFilter.frequency);

    noise.connect(oceanFilter);
    oceanFilter.connect(oceanGain);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      const panLfo = ctx.createOscillator();
      panLfo.type = 'sine';
      panLfo.frequency.value = 0.055;
      const panDepth = ctx.createGain();
      panDepth.gain.value = 0.24;
      panLfo.connect(panDepth);
      panDepth.connect(panner.pan);
      oceanGain.connect(panner);
      panner.connect(master);
      panLfo.start();
      this.nodes.push(panner, panLfo, panDepth);
    } else {
      oceanGain.connect(master);
    }

    noise.start();
    waveLfo.start();
    this.nodes.push(noise, waveLfo, oceanFilter, oceanGain, waveLfoGain);

    // Warm, ultra-gentle harmonic ambient pad (Fmaj9)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 380;
    padFilter.Q.value = 0.5;

    const padGain = ctx.createGain();
    padGain.gain.value = 0.016;

    const padLfo = ctx.createOscillator();
    padLfo.type = 'sine';
    padLfo.frequency.value = 0.07;
    const padLfoGain = ctx.createGain();
    padLfoGain.gain.value = 0.006;
    padLfo.connect(padLfoGain);
    padLfoGain.connect(padGain.gain);

    padFilter.connect(padGain);
    padGain.connect(master);

    const chordFreqs = [174.61, 261.63, 329.63, 392.0];
    chordFreqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (idx - 1.5) * 4.5;
      osc.connect(padFilter);
      osc.start();
      this.nodes.push(osc);
    });

    padLfo.start();
    this.nodes.push(padFilter, padGain, padLfo, padLfoGain);
  }

  private stopAmbientFallback(): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const master = this.masterGain;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);

    const nodesToStop = [...this.nodes];
    this.nodes = [];

    if (this.lfoTimer) {
      window.clearTimeout(this.lfoTimer);
    }
    this.lfoTimer = window.setTimeout(() => {
      nodesToStop.forEach((node) => {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          try {
            (node as OscillatorNode).stop();
          } catch {
            // already stopped
          }
        }
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      });
    }, 650);
  }
}

export const soundEngine = new SoundEngine();
