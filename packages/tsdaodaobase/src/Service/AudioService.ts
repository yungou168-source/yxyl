/**
 * AudioService — synthesizes call-related sounds using the Web Audio API.
 * No external audio files required; sounds are generated programmatically.
 *
 * Usage:
 *   AudioService.shared.playRingtone();      // Loop while waiting for answer
 *   AudioService.shared.stopRingtone();     // Stop when answered/cancelled
 *   AudioService.shared.playCallTone();      // Short tone when initiating call
 *   AudioService.shared.playHangupTone();   // Short tone when call ends
 *   AudioService.shared.playBusyTone();      // Busy signal when peer is unavailable
 *   AudioService.shared.playRingingTone();  // Ringing tone for incoming call notification
 */
export class AudioService {
  private constructor() {
    this.audioContext = null;
    this.ringToneInterval = null;
  }

  public static shared = new AudioService();

  private audioContext: AudioContext | null = null;
  private ringToneInterval: ReturnType<typeof setInterval> | null = null;
  private ringToneGainNode: GainNode | null = null;
  private ringToneOscillators: OscillatorNode[] = [];

  // ==================== Public API ====================

  /**
   * Play a synthesized call initiation tone (short beep).
   */
  public playCallTone(): void {
    this.playTone(440, 0.3, 0.3);
  }

  /**
   * Play a synthesized hangup tone (two short beeps).
   */
  public playHangupTone(): void {
    this.playTone(523, 0.15, 0.3);
    setTimeout(() => this.playTone(392, 0.15, 0.3), 200);
  }

  /**
   * Play a synthesized busy signal tone (three quick beeps).
   */
  public playBusyTone(): void {
    this.playTone(480, 0.1, 0.2);
    setTimeout(() => this.playTone(480, 0.1, 0.2), 150);
    setTimeout(() => this.playTone(480, 0.1, 0.2), 300);
  }

  /**
   * Start playing the incoming call ringtone (looping).
   * Uses two slightly detuned oscillators for a classic phone ring sound.
   */
  public playRingtone(): void {
    if (this.ringToneInterval !== null) {
      return; // Already playing
    }

    // Classic US ring: 440Hz + 480Hz, repeated every ~2 seconds
    const ring = () => {
      const ctx = this.getAudioContext();
      if (!ctx) return;

      const duration = 0.6;
      const gap = 1.4; // total cycle = 2 seconds
      const now = ctx.currentTime;

      // First tone burst
      this.playDualTone(ctx, now, duration, 0.08);

      // Second tone burst (after a short gap)
      this.playDualTone(ctx, now + 0.25, duration, 0.08);
    };

    ring();
    this.ringToneInterval = setInterval(ring, 2000);
  }

  /**
   * Stop the incoming call ringtone.
   */
  public stopRingtone(): void {
    if (this.ringToneInterval !== null) {
      clearInterval(this.ringToneInterval);
      this.ringToneInterval = null;
    }
    // Stop any active oscillators
    this.ringToneOscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch (_e) {
        // Ignore if already stopped
      }
    });
    this.ringToneOscillators = [];
    if (this.ringToneGainNode) {
      try {
        this.ringToneGainNode.disconnect();
      } catch (_e) {
        // Ignore
      }
      this.ringToneGainNode = null;
    }
  }

  /**
   * Play a single ringing tone (one burst, non-looping) — for the caller side
   * when they hear the remote end ringing back.
   */
  public playRingingTone(): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    // A440 + A480, one short burst
    this.playDualTone(ctx, ctx.currentTime, 0.5, 0.05);
  }

  // ==================== Private Helpers ====================

  private getAudioContext(): AudioContext | null {
    if (!this.audioContext) {
      try {
        this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      } catch (e) {
        console.warn("[AudioService] AudioContext not available:", e);
        return null;
      }
    }
    // Resume if suspended (autoplay policy)
    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().catch(() => {});
    }
    return this.audioContext;
  }

  /**
   * Play a single sine wave tone.
   */
  private playTone(
    frequency: number,
    duration: number,
    volume: number = 0.5,
    type: OscillatorType = "sine"
  ): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);

    gainNode.gain.setValueAtTime(volume, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(
      0.001,
      ctx.currentTime + duration
    );

    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + duration);

    oscillator.onended = () => {
      try {
        oscillator.disconnect();
        gainNode.disconnect();
      } catch (_e) {
        // Ignore
      }
    };
  }

  /**
   * Play two slightly detuned sine waves simultaneously (phone ring effect).
   */
  private playDualTone(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    volume: number
  ): void {
    const gainNode = ctx.createGain();
    gainNode.connect(ctx.destination);
    gainNode.gain.setValueAtTime(0, startTime);
    gainNode.gain.linearRampToValueAtTime(volume, startTime + 0.02);
    gainNode.gain.setValueAtTime(volume, startTime + duration - 0.05);
    gainNode.gain.linearRampToValueAtTime(0, startTime + duration);

    const frequencies = [440, 480];
    frequencies.forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, startTime);
      osc.connect(gainNode);
      osc.start(startTime);
      osc.stop(startTime + duration);
      osc.onended = () => {
        try {
          osc.disconnect();
        } catch (_e) {
          // Ignore
        }
      };
      this.ringToneOscillators.push(osc);
    });

    this.ringToneGainNode = gainNode;
  }
}
