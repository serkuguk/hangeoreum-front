import {Injectable, signal} from '@angular/core';

/** Учебные настройки, которые читают экраны вне страницы настроек. */
export interface LearnerPrefs {
  showRomanization: boolean;
  soundEnabled: boolean;
  autoplayAudio: boolean;
}

// До первой загрузки настроек с сервера ведём себя как раньше: романизация видна, аудирование звучит само.
export const DEFAULT_LEARNER_PREFS: LearnerPrefs = {showRomanization: true, soundEnabled: false, autoplayAudio: true};

const PREFS_KEY = 'hg_learner_prefs';

/**
 * Кэш учебных настроек (как ThemeService для темы): сервер — источник правды,
 * страница настроек вызывает sync() после загрузки и каждого изменения.
 */
@Injectable({providedIn: 'root'})
export class LearnerPrefsService {
  private readonly prefs = signal<LearnerPrefs>(readStored());

  readonly showRomanization = () => this.prefs().showRomanization;
  readonly soundEnabled = () => this.prefs().soundEnabled;
  readonly autoplayAudio = () => this.prefs().autoplayAudio;

  sync(settings: LearnerPrefs): void {
    const next: LearnerPrefs = {
      showRomanization: settings.showRomanization,
      soundEnabled: settings.soundEnabled,
      autoplayAudio: settings.autoplayAudio,
    };
    this.prefs.set(next);
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  }
}

function readStored(): LearnerPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? {...DEFAULT_LEARNER_PREFS, ...JSON.parse(raw)} : DEFAULT_LEARNER_PREFS;
  } catch {
    return DEFAULT_LEARNER_PREFS;
  }
}
