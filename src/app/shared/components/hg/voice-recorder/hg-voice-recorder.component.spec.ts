import {TestBed} from '@angular/core/testing';
import {jest} from '@jest/globals';
import {provideTranslateService} from '@ngx-translate/core';
import {HgVoiceRecorderComponent} from './hg-voice-recorder.component';

class FakeRecorder {
  static last: FakeRecorder;
  state: 'inactive' | 'recording' = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((event: {data: Blob}) => void) | null = null;
  onstop: (() => void) | null = null;

  constructor() {
    FakeRecorder.last = this;
  }

  start(): void {
    this.state = 'recording';
  }

  stop(): void {
    this.state = 'inactive';
    this.ondataavailable?.({data: new Blob(['x'])});
    this.onstop?.();
  }
}

describe('HgVoiceRecorderComponent', () => {
  const stopTrack = jest.fn();
  const getUserMedia = jest.fn<() => Promise<unknown>>();
  const event = {stopPropagation: jest.fn()} as unknown as Event;

  beforeEach(() => {
    getUserMedia.mockReset().mockResolvedValue({getTracks: () => [{stop: stopTrack}]});
    Object.assign(globalThis, {MediaRecorder: FakeRecorder});
    Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: {getUserMedia}});
    Object.assign(URL, {createObjectURL: jest.fn(() => 'blob:clip'), revokeObjectURL: jest.fn()});
    TestBed.configureTestingModule({providers: [provideTranslateService({lang: 'ru', fallbackLang: 'ru'})]});
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'MediaRecorder');
    Reflect.deleteProperty(navigator, 'mediaDevices');
    TestBed.resetTestingModule();
  });

  function create(text = '안녕') {
    const fixture = TestBed.createComponent(HgVoiceRecorderComponent);
    fixture.componentRef.setInput('text', text);
    fixture.detectChanges();
    return fixture;
  }

  it('records, keeps the clip and releases the microphone', async () => {
    const {componentInstance: recorder} = create();

    recorder.toggle(event);
    await Promise.resolve();
    expect(recorder.recording()).toBe(true);

    recorder.toggle(event);
    expect(recorder.recording()).toBe(false);
    expect(recorder.clipUrl()).toBe('blob:clip');
    expect(stopTrack).toHaveBeenCalled();
    expect(event.stopPropagation).toHaveBeenCalled();
  });

  it('drops the clip when the word changes', async () => {
    const fixture = create();
    fixture.componentInstance.toggle(event);
    await Promise.resolve();
    fixture.componentInstance.toggle(event);

    fixture.componentRef.setInput('text', '감사합니다');
    fixture.detectChanges();

    expect(fixture.componentInstance.clipUrl()).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:clip');
  });

  it('explains a refused microphone instead of failing silently', async () => {
    getUserMedia.mockRejectedValue(new Error('NotAllowedError'));
    const {componentInstance: recorder} = create();

    recorder.toggle(event);
    await Promise.resolve();
    await Promise.resolve();

    expect(recorder.denied()).toBe(true);
    expect(recorder.recording()).toBe(false);
  });

  it('renders nothing where the browser cannot record', () => {
    Reflect.deleteProperty(globalThis, 'MediaRecorder');
    const fixture = create();
    expect(fixture.componentInstance.supported).toBe(false);
    expect(fixture.nativeElement.querySelector('.voice')).toBeNull();
  });
});
