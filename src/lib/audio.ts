// Synthesized Web Audio sound effects & real microphone level monitor

class ChimeAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delay = 0,
    endFreq?: number,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playJoin() {
    this.playTone(440, 0.14, 'triangle', 0.07, 0);
    this.playTone(587.33, 0.22, 'triangle', 0.07, 0.07);
  }

  public playSeatPop() {
    this.playTone(330, 0.11, 'sine', 0.08, 0, 520);
  }

  public playMicToggle(unmuted: boolean) {
    if (unmuted) {
      this.playTone(420, 0.09, 'sine', 0.06, 0, 660);
    } else {
      this.playTone(500, 0.09, 'sine', 0.05, 0, 310);
    }
  }

  public playReaction() {
    this.playTone(620 + Math.random() * 140, 0.08, 'sine', 0.04, 0, 780);
  }

  public playGift(tier: 'classic' | 'premium' | 'signature') {
    const notes =
      tier === 'signature'
        ? [523.25, 659.25, 783.99, 1046.5]
        : tier === 'premium'
          ? [523.25, 659.25, 783.99]
          : [523.25, 659.25];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.26, 'triangle', 0.08, idx * 0.08);
    });
  }

  public playCorrect() {
    this.playTone(587.33, 0.12, 'triangle', 0.08, 0);
    this.playTone(880, 0.24, 'triangle', 0.08, 0.09);
  }

  public playDiceRoll() {
    for (let i = 0; i < 4; i++) {
      this.playTone(220 + i * 65, 0.05, 'square', 0.03, i * 0.055);
    }
    this.playTone(523.25, 0.16, 'triangle', 0.06, 0.24);
  }

  public playApplause() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Soft percussive burst texture
    for (let i = 0; i < 7; i++) {
      const delay = i * 0.06 + Math.random() * 0.025;
      const bufSize = Math.floor(ctx.sampleRate * 0.04);
      const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let j = 0; j < bufSize; j++) {
        data[j] = (Math.random() * 2 - 1) * (1 - j / bufSize);
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100 + Math.random() * 500;
      const gain = ctx.createGain();
      gain.gain.value = 0.05;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start(ctx.currentTime + delay);
    }
  }
}

export const chimeAudio = new ChimeAudio();

export interface MicMonitor {
  stop: () => void;
  setEnabled: (enabled: boolean) => void;
}

export function createMicMonitor(
  stream: MediaStream,
  onLevel: (level: number, speaking: boolean) => void,
): MicMonitor {
  let active = true;
  let rafId = 0;
  let ctx: AudioContext | null = null;
  let lastEmit = 0;

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AudioCtx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.55;
    source.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (!active) return;
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        sum += data[i];
      }
      const avg = sum / data.length / 255;
      const normalized = Math.min(1, avg * 2.8);
      const speaking = normalized > 0.09;
      const now = performance.now();
      if (now - lastEmit > 85) {
        lastEmit = now;
        onLevel(normalized, speaking);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  } catch {
    onLevel(0, false);
  }

  return {
    setEnabled(enabled: boolean) {
      for (const track of stream.getAudioTracks()) {
        track.enabled = enabled;
      }
      if (!enabled) onLevel(0, false);
    },
    stop() {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (ctx) {
        void ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}
