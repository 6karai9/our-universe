/**
 * macOS-inspired UI Sound Effects (Big Sur / Sonoma / Sequoia acoustic palette).
 * Synthesizes ultra-short organic wood/glass/droplet micro-transients via Web Audio API.
 */
export type SfxType =
  | 'click'
  | 'hover'
  | 'open'
  | 'close'
  | 'stepNext'
  | 'stepPrev'
  | 'enter'
  | 'toggleOn'
  | 'toggleOff';

class MacSfxPlayer {
  private impulseBuffer: AudioBuffer | null = null;
  private lastHoverAt = 0;

  private getImpulseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.impulseBuffer && this.impulseBuffer.sampleRate === ctx.sampleRate) {
      return this.impulseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.03);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      const env = Math.exp(-i / (ctx.sampleRate * 0.0035));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    this.impulseBuffer = buf;
    return buf;
  }

  private playMicroTransient(ctx: AudioContext, time: number, freq: number, q: number, peak: number): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getImpulseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, time);
    filter.Q.setValueAtTime(q, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.018);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(time);
  }

  public play(ctx: AudioContext, type: SfxType): void {
    const now = ctx.currentTime;

    if (type === 'hover') {
      const perfNow = performance.now();
      if (perfNow - this.lastHoverAt < 75) return;
      this.lastHoverAt = perfNow;

      // Delicate macOS focus micro-tick
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1820, now);
      osc.frequency.exponentialRampToValueAtTime(1540, now + 0.024);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.03, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.032);
      return;
    }

    if (type === 'click') {
      // macOS "Tock / Tink" tactile tap
      this.playMicroTransient(ctx, now, 2450, 2.4, 0.08);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1220, now);
      osc.frequency.exponentialRampToValueAtTime(670, now + 0.02);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.0015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.03);
      return;
    }

    if (type === 'stepNext' || type === 'stepPrev') {
      // Directional macOS gallery step tap
      const startF = type === 'stepNext' ? 920 : 1080;
      const endF = type === 'stepNext' ? 1190 : 810;
      this.playMicroTransient(ctx, now, 2200, 2.2, 0.06);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startF, now);
      osc.frequency.exponentialRampToValueAtTime(endF, now + 0.024);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.068, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.034);
      return;
    }

    if (type === 'open') {
      // macOS Quick Look / Pop upward warm droplet
      this.playMicroTransient(ctx, now, 1150, 1.6, 0.045);
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      sub.type = 'triangle';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(790, now + 0.052);
      sub.frequency.setValueAtTime(720, now);
      sub.frequency.exponentialRampToValueAtTime(1580, now + 0.048);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.18, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.095, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

      osc.connect(gain);
      sub.connect(subGain);
      subGain.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      sub.start(now);
      osc.stop(now + 0.09);
      sub.stop(now + 0.09);
      return;
    }

    if (type === 'close') {
      // macOS Quick Look / Sheet soft downward tuck
      this.playMicroTransient(ctx, now, 950, 1.5, 0.035);
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(610, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.046);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1350, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.07, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);
      return;
    }

    if (type === 'toggleOn' || type === 'toggleOff') {
      // macOS volume key feedback pip
      const pitch = type === 'toggleOn' ? 1046.5 : 698.46;
      this.playMicroTransient(ctx, now, 2600, 2.5, 0.055);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.046);
      return;
    }

    if (type === 'enter') {
      // macOS "Glass" crystalline struck-glass bell
      this.playMicroTransient(ctx, now, 3100, 2.0, 0.05);
      const partials: Array<[number, number, number]> = [
        [1046.5, 0.085, 0.56],
        [1567.98, 0.032, 0.34],
        [2888.0, 0.014, 0.09],
      ];
      partials.forEach(([freq, peak, dur]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(peak, now + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      });
    }
  }
}

export const macSfx = new MacSfxPlayer();
