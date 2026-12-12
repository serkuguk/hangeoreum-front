import {ButtonComponent, DialogComponent, TextareaComponent} from 'springest';
import {FormField, form} from '@angular/forms/signals';
import {finalize} from 'rxjs';
import {ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal} from '@angular/core';
import {Router} from '@angular/router';
import {HgSessionResultCardComponent, HgSessionStat} from '@shared/components/hg';
import {LessonFacade} from '@features/learning/application/facades/lesson.facade';
import {
  ChoicePayload,
  FillBlankPayload,
  LessonExerciseKind,
  ListenChoicePayload,
  MatchPairsPayload,
  TypeWordPayload,
  WORD_HEADER_EXERCISE_KINDS,
  WordOrderPayload,
} from '@features/learning/domain/entities/exercise.entity';
import {ExerciseChoiceComponent} from '@features/learning/presentation/components/exercises/exercise-choice.component';
import {ExerciseListenComponent} from '@features/learning/presentation/components/exercises/exercise-listen.component';
import {ExerciseWordOrderComponent} from '@features/learning/presentation/components/exercises/exercise-word-order.component';
import {ExerciseFillBlankComponent} from '@features/learning/presentation/components/exercises/exercise-fill-blank.component';
import {ExerciseMatchComponent} from '@features/learning/presentation/components/exercises/exercise-match.component';
import {ExerciseTypeComponent} from '@features/learning/presentation/components/exercises/exercise-type.component';
import {CompleteResult} from '@features/learning/domain/repositories/learning.repository';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {Mascot3dComponent, MascotAnimation} from '@shared/components/hg/mascot3d/mascot3d.component';

@Component({
  selector: 'hg-lesson-page',
  imports: [
    DialogComponent,
    TextareaComponent,
    FormField,
    ExerciseChoiceComponent,
    ExerciseListenComponent,
    ExerciseWordOrderComponent,
    ExerciseFillBlankComponent,
    ExerciseMatchComponent,
    ExerciseTypeComponent,
    ButtonComponent,
    HgSessionResultCardComponent,
    TranslatePipe,
    Mascot3dComponent,
  ],
  templateUrl: './lesson-page.component.html',
  styleUrl: './lesson-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LessonPageComponent implements OnInit {
  readonly id = input.required<string>();
  protected readonly exerciseKind = LessonExerciseKind;

  readonly facade = inject(LessonFacade);
  private router = inject(Router);
  private translate = inject(TranslateService);

  readonly feedbackView = computed(() => {
    const feedback = this.facade.feedback();
    if (!feedback) return null;
    return {
      correct: feedback.correct,
      icon: feedback.correct ? 'pi pi-check-circle' : 'pi pi-times-circle',
      titleKey: feedback.correct ? 'learning.lesson.correct' : 'learning.lesson.incorrect',
      buttonClass: feedback.correct ? 'hg-button hg-button--primary' : 'hg-button hg-button--danger',
      expected: feedback.expected,
    };
  });

  protected readonly progressItems = computed(() => {
    const solved = this.facade.solved();
    return this.facade.progressSegments().map((done, index) => ({done, current: !done && index === solved}));
  });

  readonly saveErrorView = computed(() => {
    if (!this.facade.saveError()) return null;
    return this.facade.restartRequired()
      ? {messageKey: 'learning.lesson.answersUnavailable', actionKey: 'learning.lesson.restart'}
      : {messageKey: 'learning.lesson.saveError', actionKey: 'common.retry'};
  });

  /** Тот же порядок веток, что и в шаблоне: loading → error → result → упражнение. */
  readonly inExercise = computed(() =>
    !this.facade.loading() && !this.facade.error() && !this.facade.result() && !!this.facade.current());

  /** Server refused the lesson start for a paywall reason → explain why instead of the exercise. */
  readonly paywallMessageKey = computed(() => {
    const reason = this.facade.blockedBy();
    return reason ? `learning.lesson.paywallBlocked.${reason}` : null;
  });

  /** Для выбора перевода справа от заголовка есть свободное место под маскота. */
  readonly loopyBesideHeader = computed(() => {
    const kind = this.facade.current()?.kind;
    return !!kind && WORD_HEADER_EXERCISE_KINDS.has(kind);
  });

  /** Короткая реакция на пару в «сопоставь пары» — итог там приходит только в конце. */
  private readonly pairReaction = signal<MascotAnimation | null>(null);
  private pairReactionTimer?: ReturnType<typeof setTimeout>;

  reactToPair(matched: boolean): void {
    this.pairReaction.set(matched ? 'happy' : 'sad');
    clearTimeout(this.pairReactionTimer);
    this.pairReactionTimer = setTimeout(() => this.pairReaction.set(null), 1200);
  }

  /** Тигрёнок реагирует на состояние урока: здоровается, болеет за ответ, празднует финал. */
  readonly loopyAnimation = computed<MascotAnimation>(() => {
    const facade = this.facade;
    if (facade.loading()) return 'wave';
    if (facade.error()) return 'sad';
    if (facade.result()) return 'celebrate';
    if (this.inExercise()) {
      const feedback = facade.feedback();
      // Думает, пока пользователь не ответил; радуется верному, грустит от ошибки.
      if (!feedback) return this.pairReaction()
        ?? (facade.current()?.kind === LessonExerciseKind.ListenChoice ? 'listen' : 'think');
      return feedback.correct ? 'happy' : 'sad';
    }
    if (facade.saveError()) return 'sad';
    return facade.finishing() ? 'walk' : 'idle';
  });

  readonly resultSubtitle = computed(() => `«${this.facade.lesson()?.title}»`);

  ngOnInit(): void {
    this.facade.start(this.id());
  }

  readonly exitConfirmOpen = signal(false);

  exit(): void {
    if (this.facade.inProgress) {
      this.exitConfirmOpen.set(true);
      return;
    }
    this.router.navigate(['/learn']);
  }

  confirmExit(): void {
    this.exitConfirmOpen.set(false);
    this.router.navigate(['/learn']);
  }

  readonly reportOpen = signal(false);
  readonly reportText = signal('');
  readonly reportField = form(this.reportText);
  readonly reportSending = signal(false);
  readonly reportSent = signal(false);
  readonly reportError = signal(false);
  readonly canSendReport = computed(() => !this.reportSending() && !!this.reportText().trim());

  openReport(): void {
    this.reportText.set('');
    this.reportSent.set(false);
    this.reportError.set(false);
    this.reportOpen.set(true);
  }

  closeReport(): void {
    if (!this.reportSending()) this.reportOpen.set(false);
  }

  sendReport(): void {
    if (!this.canSendReport()) return;
    this.reportSending.set(true);
    this.reportError.set(false);
    this.facade.reportProblem(this.reportText().trim()).pipe(finalize(() => this.reportSending.set(false))).subscribe({
      next: () => this.reportSent.set(true),
      error: () => this.reportError.set(true),
    });
  }

  // помощники типизации payload для шаблона
  asChoice = (p: unknown) => p as ChoicePayload;
  asListen = (p: unknown) => p as ListenChoicePayload;
  asWordOrder = (p: unknown) => p as WordOrderPayload;
  asFillBlank = (p: unknown) => p as FillBlankPayload;
  asMatch = (p: unknown) => p as MatchPairsPayload;
  asType = (p: unknown) => p as TypeWordPayload;

  resultStats(result: CompleteResult): readonly HgSessionStat[] {
    return [
      {label: this.translate.instant('learning.lesson.xp'), value: `+${result.xp}`, tone: 'reward'},
      {label: this.translate.instant('learning.lesson.newWords'), value: `+${result.newWords.length}`, tone: 'info'},
      {label: this.translate.instant('learning.lesson.streakDays'), value: `${result.streak}`, tone: 'danger'},
      {label: this.translate.instant('learning.lesson.dailyGoal'), value: result.goalReached ? '✓' : '…', tone: 'success'},
    ];
  }
}
