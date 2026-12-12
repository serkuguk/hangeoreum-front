import {ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {FormField, form, required, minLength, maxLength} from '@angular/forms/signals';
import {
  ReplaySubject,
  Subject,
  catchError,
  debounce,
  finalize,
  firstValueFrom,
  map,
  of,
  switchMap,
  timer,
} from 'rxjs';
import {
  ColorMode,
  DEFAULT_THEME,
  THEME_ACCENTS,
  THEME_FONT_SCALES,
  THEME_RADII,
  ThemeChoice,
  ThemeService,
} from '@core/services/theme.service';
import {KoreanTtsService} from '@core/services/korean-tts.service';
import {LearnerPrefsService} from '@core/services/learner-prefs.service';
import {ButtonComponent, BasicInputComponent, PasswordInputComponent, SegmentedControlComponent, ToggleComponent, ControlItemInterface, Value} from 'springest';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {AuthFacade} from '@features/identity/application/facades/auth.facade';
import {ME_REPOSITORY} from '@features/identity/application/me-repository.token';
import {DAILY_GOAL_XP, REMINDER_TIMES, UserSettings} from '@features/identity/domain/user.entity';

interface SettingsSaveRequest {
  settings: UserSettings;
  immediate: boolean;
  completion?: ReplaySubject<boolean>;
}

@Component({
  selector: 'hg-settings-page',
  imports: [FormField, ButtonComponent, BasicInputComponent, PasswordInputComponent, ToggleComponent, SegmentedControlComponent, TranslatePipe],
  templateUrl: './settings-page.component.html',
  styleUrl: './settings-page.component.scss',
  host: {'(window:beforeunload)': 'warnBeforeUnload($event)'},
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPageComponent {
  readonly auth = inject(AuthFacade);
  private meRepository = inject(ME_REPOSITORY);
  private themeService = inject(ThemeService);
  private tts = inject(KoreanTtsService);
  private learnerPrefs = inject(LearnerPrefsService);
  private destroyRef = inject(DestroyRef);
  private translate = inject(TranslateService);

  readonly settings = signal<UserSettings | null>(null);
  readonly saved = signal(false);
  readonly saving = signal(false);
  readonly dirty = signal(false);
  readonly error = signal<string | null>(null);
  readonly reminderTimeValue = computed(() => this.settings()?.reminderTime?.slice(0, 5) ?? null);

  // тема
  readonly accents = THEME_ACCENTS;
  readonly fontScales = THEME_FONT_SCALES;
  readonly radii = THEME_RADII;
  readonly theme = signal<ThemeChoice>(this.themeService.stored());
  readonly mode = signal<ColorMode>(this.themeService.storedMode());

  // смена имени/пароля
  readonly nameDraft = signal('');
  readonly nameForm = form(this.nameDraft, path => {required(path); maxLength(path, 100);});
  readonly showPassword = signal(false);
  readonly passwordModel = signal({current: '', next: ''});
  readonly passwordForm = form(this.passwordModel, path => {
    required(path.current); required(path.next); minLength(path.next, 8);
  });
  readonly passwordSaving = signal(false);
  readonly passwordError = signal<string | null>(null);

  readonly goals = Object.values(DAILY_GOAL_XP);
  readonly speeds = [0.75, 1.0, 1.25];
  readonly times = REMINDER_TIMES;
  readonly goalOptions: ControlItemInterface[] = this.goals.map(goal =>
    ({value: goal, label: `${goal} XP`}));
  readonly speedOptions: ControlItemInterface[] = this.speeds.map(speed =>
    ({value: speed, label: `${speed}×`}));
  readonly timeOptions: ControlItemInterface[] = this.times.map(time =>
    ({value: time, label: time}));
  readonly modeOptions: (ControlItemInterface & {value: ColorMode})[] = [
    {value: 'light', label: this.translate.instant('identity.settings.modes.light')},
    {value: 'dark', label: this.translate.instant('identity.settings.modes.dark')},
    {value: 'system', label: this.translate.instant('identity.settings.modes.system')},
  ];
  readonly accentOptions: ControlItemInterface[] = this.accents.map(accent =>
    ({value: accent.value, label: this.translate.instant(accent.name)}));
  readonly fontScaleOptions: ControlItemInterface[] = this.fontScales.map(scale =>
    ({value: scale.value, label: this.translate.instant(scale.name)}));
  readonly radiusOptions: ControlItemInterface[] = this.radii.map(radius =>
    ({value: radius.value, label: this.translate.instant(radius.name)}));

  private readonly saveRequests$ = new Subject<SettingsSaveRequest>();
  private readonly pendingCompletions = new Set<ReplaySubject<boolean>>();
  private savedTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.saveRequests$.pipe(
      debounce(request => request.immediate ? of(0) : timer(600)),
      switchMap(request => {
        this.saving.set(true);
        return this.meRepository.updateSettings(request.settings).pipe(
          map(() => ({request, success: true})),
          catchError(() => of({request, success: false})),
          finalize(() => {
            if (request.completion && !request.completion.closed) {
              this.resolveCompletion(request.completion, false);
            }
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({request, success}) => {
      this.saving.set(false);
      const savedLatestValue = success && sameSettings(this.settings(), request.settings);
      if (savedLatestValue) this.dirty.set(false);
      this.error.set(success ? null : this.translate.instant('identity.settings.errors.save'));
      if (success) this.showSaved();
      if (request.completion) this.resolveCompletion(request.completion, savedLatestValue);
    });

    this.destroyRef.onDestroy(() => {
      if (this.savedTimer) clearTimeout(this.savedTimer);
      this.pendingCompletions.forEach(completion => this.resolveCompletion(completion, false));
    });

    this.nameDraft.set(this.auth.user()?.name ?? '');
    this.meRepository.settings().subscribe({
      next: settings => {
        this.settings.set(settings);
        this.learnerPrefs.sync(settings);
        // тема с сервера главнее локальной (синк между устройствами)
        const serverTheme = settings.theme as (Partial<ThemeChoice> & {mode?: ColorMode}) | null;
        if (serverTheme && typeof serverTheme === 'object') {
          const merged = {...DEFAULT_THEME, ...serverTheme};
          this.theme.set(merged);
          this.themeService.apply(merged);
          if (serverTheme.mode) {
            this.mode.set(serverTheme.mode);
            this.themeService.setMode(serverTheme.mode);
          }
        }
        this.tts.setRate(settings.playbackSpeed);
        this.dirty.set(false);
      },
      error: () => this.error.set(this.translate.instant('identity.settings.errors.load')),
    });
  }

  patch(patch: Partial<UserSettings>): void {
    const current = this.settings();
    if (!current) return;
    const next = {...current, ...patch};
    this.settings.set(next);
    this.learnerPrefs.sync(next);
    this.dirty.set(true);
    this.error.set(null);
    if (patch.playbackSpeed) this.tts.setRate(patch.playbackSpeed);
    this.saveRequests$.next({settings: next, immediate: false});
  }

  setTheme(patch: Partial<ThemeChoice>): void {
    const next = {...this.theme(), ...patch};
    this.theme.set(next);
    this.themeService.apply(next);
    this.patch({theme: {...next, mode: this.mode()}});
  }

  setMode(mode: ColorMode): void {
    this.mode.set(mode);
    this.themeService.setMode(mode);
    this.patch({theme: {...this.theme(), mode}});
  }

  updateGoal(goal: Value | null): void {
    if (typeof goal === 'number') this.patch({dailyGoalXp: goal});
  }

  updateReminderTime(time: Value | null): void {
    if (typeof time === 'string') this.patch({reminderTime: time});
  }

  updatePlaybackSpeed(speed: Value | null): void {
    if (typeof speed === 'number') this.patch({playbackSpeed: speed});
  }

  updateMode(mode: Value | null): void {
    const option = this.modeOptions.find(option => option.value === mode);
    if (option) this.setMode(option.value);
  }

  updateAccent(accent: Value | null): void {
    if (typeof accent === 'string') this.setTheme({accent});
  }

  updateFontScale(fontScale: Value | null): void {
    if (typeof fontScale === 'number') this.setTheme({fontScale});
  }

  updateRadius(radius: Value | null): void {
    if (typeof radius === 'string') this.setTheme({radius});
  }

  canDeactivate(): boolean | Promise<boolean> {
    if (!this.dirty()) return true;
    if (!confirm(this.translate.instant('identity.settings.confirm.unsaved'))) return false;
    return this.saveLatestSettings();
  }

  warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.dirty()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  saveName(): void {
    if (this.nameForm().invalid()) return;
    const name = this.nameDraft().trim();
    const user = this.auth.user();
    if (!name || !user || name === user.name) return;
    this.meRepository.update({name}).subscribe({
      next: updated => this.auth.syncUser(updated),
      error: () => this.error.set(this.translate.instant('identity.settings.errors.name')),
    });
  }

  changePassword(): void {
    if (this.passwordSaving()) return;
    this.passwordForm.current().markAsTouched();
    this.passwordForm.next().markAsTouched();
    this.passwordError.set(null);
    if (this.passwordForm().invalid()) {
      this.passwordError.set(this.translate.instant(this.passwordForm.current().invalid()
        ? 'identity.settings.errors.currentPasswordRequired'
        : 'identity.settings.errors.newPasswordMin'));
      return;
    }
    this.passwordSaving.set(true);
    this.meRepository.changePassword(this.passwordModel().current, this.passwordModel().next).pipe(finalize(() => this.passwordSaving.set(false))).subscribe({
      next: () => {
        this.showPassword.set(false);
        this.passwordForm().reset({current: '', next: ''});
        this.showSaved();
      },
      error: () => this.passwordError.set(this.translate.instant('identity.settings.errors.changePassword')),
    });
  }

  deleteAccount(): void {
    if (!confirm(this.translate.instant('identity.settings.confirm.deleteAccount'))) return;
    this.meRepository.deleteAccount().subscribe({
      next: () => this.auth.logout(),
      error: () => this.error.set(this.translate.instant('identity.settings.errors.deleteAccount')),
    });
  }

  logout(): void {
    this.auth.logout();
  }

  private saveLatestSettings(): Promise<boolean> {
    const settings = this.settings();
    if (!settings) return Promise.resolve(!this.dirty());

    const completion = new ReplaySubject<boolean>(1);
    this.pendingCompletions.add(completion);
    const result = firstValueFrom(completion);
    this.saveRequests$.next({settings, immediate: true, completion});
    return result.finally(() => this.pendingCompletions.delete(completion));
  }

  private resolveCompletion(completion: ReplaySubject<boolean>, result: boolean): void {
    if (completion.closed) return;
    completion.next(result);
    completion.complete();
    this.pendingCompletions.delete(completion);
  }

  private showSaved(): void {
    this.saved.set(true);
    if (this.savedTimer) clearTimeout(this.savedTimer);
    this.savedTimer = setTimeout(() => this.saved.set(false), 1600);
  }
}

function sameSettings(current: UserSettings | null, saved: UserSettings): boolean {
  return current !== null && JSON.stringify(current) === JSON.stringify(saved);
}
