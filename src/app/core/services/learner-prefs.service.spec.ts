import {TestBed} from '@angular/core/testing';
import {DEFAULT_LEARNER_PREFS, LearnerPrefsService} from './learner-prefs.service';

describe('LearnerPrefsService', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  const fresh = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(LearnerPrefsService);
  };

  it('keeps the previous behaviour before settings were ever loaded', () => {
    const prefs = fresh();
    expect(prefs.showRomanization()).toBe(DEFAULT_LEARNER_PREFS.showRomanization);
    expect(prefs.soundEnabled()).toBe(false);
    expect(prefs.autoplayAudio()).toBe(true);
  });

  it('applies synced settings and restores them on the next start', () => {
    fresh().sync({showRomanization: false, soundEnabled: true, autoplayAudio: false});

    const restored = fresh();
    expect(restored.showRomanization()).toBe(false);
    expect(restored.soundEnabled()).toBe(true);
    expect(restored.autoplayAudio()).toBe(false);
  });

  it('falls back to defaults when the cache is corrupted', () => {
    localStorage.setItem('hg_learner_prefs', '{not json');
    expect(fresh().autoplayAudio()).toBe(true);
  });
});
