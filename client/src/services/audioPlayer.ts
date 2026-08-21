/**
 * Sequential audio playback queue. Ensures AI speech clips never overlap.
 */
export class AudioPlayer {
  private queue: string[] = [];
  private playing = false;
  private currentAudio: HTMLAudioElement | null = null;
  private onStart?: () => void;
  private onEnd?: () => void;

  constructor(callbacks?: { onStart?: () => void; onEnd?: () => void }) {
    this.onStart = callbacks?.onStart;
    this.onEnd = callbacks?.onEnd;
  }

  enqueue(base64Audio: string, mimeType: string) {
    const src = `data:${mimeType};base64,${base64Audio}`;
    this.queue.push(src);
    if (!this.playing) {
      this.playNext();
    }
  }

  private playNext() {
    const next = this.queue.shift();
    if (!next) {
      this.playing = false;
      this.onEnd?.();
      return;
    }
    this.playing = true;
    this.onStart?.();
    const audio = new Audio(next);
    this.currentAudio = audio;
    audio.onended = () => this.playNext();
    audio.onerror = () => this.playNext();
    audio.play().catch(() => this.playNext());
  }

  stop() {
    this.queue = [];
    this.currentAudio?.pause();
    this.currentAudio = null;
    this.playing = false;
  }
}
