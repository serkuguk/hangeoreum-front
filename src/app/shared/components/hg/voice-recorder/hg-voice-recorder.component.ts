import {ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonComponent} from 'springest';

/** Запись дольше этого обрывается сама: одно слово или короткая фраза. */
const MAX_RECORDING_MS = 5000;

/**
 * «Скажи сам»: записать своё произношение и сразу послушать рядом с эталоном (hg-audio-button).
 * Запись живёт только в памяти вкладки и никуда не отправляется.
 */
@Component({
  selector: 'hg-voice-recorder',
  imports: [ButtonComponent, TranslatePipe],
  templateUrl: './hg-voice-recorder.component.html',
  styleUrl: './hg-voice-recorder.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HgVoiceRecorderComponent {
  /** Что произносим; при смене слова прошлая запись сбрасывается. */
  readonly text = input.required<string>();

  readonly supported = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  readonly recording = signal(false);
  readonly clipUrl = signal<string | null>(null);
  readonly denied = signal(false);

  readonly recordLabelKey = computed(() => this.recording() ? 'voice.stop' : 'voice.record');
  readonly recordIcon = computed(() => this.recording() ? 'pi pi-stop-circle' : 'pi pi-microphone');
  readonly recordClass = computed(() => 'hg-native-button voice__btn' + (this.recording() ? ' is-recording' : ''));

  private recorder: MediaRecorder | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      this.text();
      untracked(() => this.reset());
    });
    inject(DestroyRef).onDestroy(() => this.reset());
  }

  toggle(event: Event): void {
    event.stopPropagation();
    if (this.recorder) {
      this.recorder.stop();
      return;
    }
    void this.start();
  }

  play(event: Event): void {
    event.stopPropagation();
    const url = this.clipUrl();
    if (url) void new Audio(url).play();
  }

  private async start(): Promise<void> {
    this.denied.set(false);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio: true});
    } catch {
      this.denied.set(true);
      return;
    }

    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream);
    recorder.ondataavailable = event => chunks.push(event.data);
    recorder.onstop = () => {
      stream.getTracks().forEach(track => track.stop());
      this.clearTimer();
      // reset() уже отвязал этот рекордер: запись к новому слову не относится
      if (this.recorder !== recorder) return;
      this.recorder = null;
      this.recording.set(false);
      this.setClip(URL.createObjectURL(new Blob(chunks, {type: recorder.mimeType})));
    };

    this.recorder = recorder;
    recorder.start();
    this.recording.set(true);
    this.stopTimer = setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop();
    }, MAX_RECORDING_MS);
  }

  private reset(): void {
    this.clearTimer();
    const recorder = this.recorder;
    this.recorder = null;
    if (recorder?.state === 'recording') recorder.stop();
    this.recording.set(false);
    this.denied.set(false);
    this.setClip(null);
  }

  private setClip(url: string | null): void {
    const previous = this.clipUrl();
    if (previous) URL.revokeObjectURL(previous);
    this.clipUrl.set(url);
  }

  private clearTimer(): void {
    if (this.stopTimer) clearTimeout(this.stopTimer);
    this.stopTimer = null;
  }
}
