/**
 * Lightweight Web Audio API ambient sound engine (no external MP3 dependencies).
 * Synthesizes soft ocean waves (filtered pink-ish noise with slow LFO)
 * and a warm ethereal pad chord (Fmaj9 / Cmaj9 voicings).
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private isPlaying = false;
  private nodes: AudioNode[] = [];
  private lfoTimer: number | null = null;

  public toggle(): boolean {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  public start(): void {
    if (this.isPlaying) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const ctx = this.ctx;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 2.0);
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. Soft ocean surf noise
    const bufferSize = ctx.sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.8;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 320;
    oceanFilter.Q.value = 0.7;

    const oceanGain = ctx.createGain();
    oceanGain.gain.value = 0.25;

    const waveLfo = ctx.createOscillator();
    waveLfo.type = 'sine';
    waveLfo.frequency.value = 0.11; // ~9 sec per wave
    const waveLfoGain = ctx.createGain();
    waveLfoGain.gain.value = 180;
    waveLfo.connect(waveLfoGain);
    waveLfoGain.connect(oceanFilter.frequency);

    noise.connect(oceanFilter);
    oceanFilter.connect(oceanGain);
    oceanGain.connect(master);

    noise.start();
    waveLfo.start();
    this.nodes.push(noise, waveLfo, oceanFilter, oceanGain, waveLfoGain);

    // 2. Warm ethereal ambient pad (C4, E4, G4, B4, D5)
    const freqs = [261.63, 329.63, 392.0, 493.88];
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 900;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.09;
    padFilter.connect(padGain);
    padGain.connect(master);
    this.nodes.push(padFilter, padGain);

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (idx - 1.5) * 4;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.25;
      osc.connect(oscGain);
      oscGain.connect(padFilter);
      osc.start();
      this.nodes.push(osc, oscGain);
    });

    this.isPlaying = true;
  }

  public stop(): void {
    if (!this.isPlaying || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const master = this.masterGain;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.8);

    const nodesToStop = [...this.nodes];
    this.nodes = [];
    this.isPlaying = false;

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
    }, 850);
  }

  public playChime(pitch = 660): void {
    if (!this.isPlaying || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.5, ctx.currentTime + 0.45);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
  }
}

export const soundEngine = new SoundEngine();
