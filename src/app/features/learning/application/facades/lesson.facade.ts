import {HttpStatusCode} from '@angular/common/http';
import {DestroyRef, Injectable, computed, inject, signal} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {TranslateService} from '@ngx-translate/core';
import {EMPTY, Observable, Subject, Subscription, filter, map, exhaustMap, take, takeUntil, timer} from 'rxjs';
import {Exercise, Lesson, LessonExerciseKind, Tip} from '@features/learning/domain/entities/exercise.entity';
import {LessonSession} from '@features/learning/domain/services/lesson-session';
import {
  CompleteRequest,
  CompleteResult,
  LessonAnswer,
} from '@features/learning/domain/repositories/learning.repository';
import {LEARNING_REPOSITORY} from '../learning-repository.token';
import {LearnMapFacade} from './learn-map.facade';
import {LessonTracking} from '../lesson-tracking';
import {PaywallReason, paywallReasonOf} from '@core/services/paywall.service';
import {AuthService} from '@core/auth/auth.service';

import {Feedback} from '@features/learning/domain/services/exercise-grading';

export type LessonPhase = 'idle' | 'loading' | 'active' | 'saving' | 'save-error' | 'completed' | 'load-error';

interface PendingCompletion extends CompleteRequest {
  lessonId: string;
}

const PENDING_COMPLETION_KEY = 'hangeoreum.pending-lesson-completion';
const RESTART_REQUIRED_CODE = 'LESSON_RESTART_REQUIRED';

@Injectable()
export class LessonFacade {
  private readonly repository = inject(LEARNING_REPOSITORY);
  private readonly map = inject(LearnMapFacade);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly translate = inject(TranslateService);
  private pendingOwnerId: string | undefined;
  private readonly tracking = new LessonTracking(this.repository, error => this.onSessionRejected(error));
  private readonly resetRequests = new Subject<void>();
  private attemptId: string | null = null;
  private sequence = 0;
  private answers: LessonAnswer[] = [];
  private session: LessonSession | null = null;
  private pendingCompletion: PendingCompletion | null = null;
  private nextTimer: ReturnType<typeof setTimeout> | null = null;
  /** Упражнения, на которые с первой попытки ответили неверно: материал для «Повторить ошибки». */
  private missedIds = new Set<string>();
  private savedResult: CompleteResult | null = null;
  private completionPolling: Subscription | null = null;

  readonly lesson = signal<Lesson | null>(null);
  readonly tip = signal<Tip | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly phase = signal<LessonPhase>('idle');

  readonly current = signal<Exercise | null>(null);
  readonly solved = signal(0);
  readonly total = signal(0);
  readonly feedback = signal<Feedback | null>(null);
  readonly result = signal<CompleteResult | null>(null);
  readonly finishing = signal(false);
  readonly saveError = signal(false);
  readonly restartRequired = signal(false);
  /** Повтор ошибок после сохранённого урока: локально, без трекинга, XP и повторного сохранения. */
  readonly practicing = signal(false);
  readonly mistakesCount = signal(0);
  /** Server refused to start the lesson for a paywall reason (daily free limit / Pro only); the paywall dialog is already open. */
  readonly blockedBy = signal<PaywallReason | null>(null);

  readonly progressSegments = computed(() =>
    Array.from({length: this.total()}, (_, i) => i < this.solved()));

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.nextTimer) clearTimeout(this.nextTimer);
      this.cancelCompletionPolling();
      this.tracking.reset();
    });
  }

  /** Есть незавершённая сессия (для confirm при выходе). */
  get inProgress(): boolean {
    if (this.practicing()) return false;
    return this.result() === null && (!!this.pendingCompletion || (!!this.session && !this.session.done));
  }

  start(lessonId: string): void {
    this.resetForStart();
    this.pendingOwnerId = this.auth.currentUser()?.id;
    this.loading.set(true);
    this.phase.set('loading');
    this.repository.lesson(lessonId).pipe(take(1), takeUntil(this.resetRequests), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: lesson => this.beginLesson(lesson, lessonId),
      error: () => {
        this.error.set(this.translate.instant('learning.lesson.loadError'));
        this.loading.set(false);
        this.phase.set('load-error');
      },
    });
  }

  loadTip(lessonId: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.phase.set('loading');
    this.repository.tip(lessonId).pipe(takeUntil(this.resetRequests), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: tip => {
        this.tip.set(tip);
        this.loading.set(false);
        this.phase.set('idle');
      },
      error: () => {
        this.error.set(this.translate.instant('learning.lesson.tipUnavailable'));
        this.loading.set(false);
        this.phase.set('load-error');
      },
    });
  }

  /** Компонент упражнения сообщил результат — показываем фидбек, очередь двигается по next(). */
  answered(feedback: Feedback): void {
    const exercise = this.current();
    if (this.phase() !== 'active' || !exercise || this.feedback()) return;
    const first = {...feedback};
    this.feedback.set(first);
    if (this.practicing()) return;
    if (!first.correct) this.missedIds.add(exercise.id);
    this.answers.push({exerciseId: exercise.id, values: first.values});
    if (this.attemptId) this.tracking.record(this.lesson()!.id, this.attemptId, {
      sequence: ++this.sequence, exerciseId: exercise.id, correct: first.correct,
      ...(first.expected !== undefined ? {expected: first.expected} : {}),
      ...(exercise.kind === LessonExerciseKind.MatchPairs && first.mistakes !== undefined ? {mistakes: first.mistakes} : {}),
    });
  }

  next(): void {
    const session = this.session;
    const feedback = this.feedback();
    if (!session || !feedback || this.phase() !== 'active') return;

    session.submit(feedback.correct);
    this.solved.set(session.solvedCount);
    this.feedback.set(null);

    if (session.done) {
      if (this.practicing()) {
        this.endPractice();
        return;
      }
      this.finish();
      return;
    }

    // Null-кадр пересоздаёт dumb-компонент и очищает его локальное состояние.
    this.current.set(null);
    this.nextTimer = setTimeout(() => this.current.set(session.current));
  }

  /** Прогнать заново только ошибки урока; итог урока уже сохранён и не меняется. */
  practiceMistakes(): void {
    const lesson = this.lesson();
    const done = this.result();
    if (!lesson || !done || this.missedIds.size === 0) return;
    this.savedResult = done;
    this.session = new LessonSession(lesson.exercises.filter(exercise => this.missedIds.has(exercise.id)));
    this.practicing.set(true);
    this.result.set(null);
    this.feedback.set(null);
    this.total.set(this.session.total);
    this.solved.set(0);
    this.current.set(this.session.current);
    this.phase.set('active');
  }

  private endPractice(): void {
    this.session = null;
    this.practicing.set(false);
    this.current.set(null);
    this.result.set(this.savedResult);
    this.phase.set('completed');
  }

  retryFinish(): void {
    if (!this.pendingCompletion) return;
    if (this.restartRequired()) {
      this.clearPendingCompletion();
      this.start(this.pendingCompletion.lessonId);
      return;
    }
    this.complete(this.pendingCompletion);
  }

  private beginLesson(lesson: Lesson, lessonId: string): void {
    this.lesson.set(lesson);
    const pending = this.readPendingCompletion(lessonId);
    if (pending) {
      this.pendingCompletion = pending;
      this.total.set(lesson.exercises.length);
      this.loading.set(false);
      this.saveError.set(true);
      this.phase.set('save-error');
      return;
    }
    if (lesson.exercises.length === 0) {
      this.error.set(this.translate.instant('learning.lesson.empty'));
      this.loading.set(false);
      this.phase.set('load-error');
      return;
    }

    this.attemptId = crypto.randomUUID();
    this.session = new LessonSession(lesson.exercises);
    this.total.set(this.session.total);
    this.solved.set(0);
    this.current.set(this.session.current);
    this.loading.set(false);
    this.phase.set('active');
    // after 'active': a paywall refusal of the session must be able to stop the lesson it belongs to
    this.tracking.start(lesson.id, this.attemptId);
  }

  private finish(): void {
    const lesson = this.lesson();
    const session = this.session;
    if (!lesson || !session) return;
    this.current.set(null);
    this.pendingCompletion = {
      lessonId: lesson.id,
      attemptId: this.attemptId!,
      score: session.score,
      accuracy: session.accuracy,
      answers: this.answers,
    };
    this.complete(this.pendingCompletion);
  }

  private complete(pending: PendingCompletion): void {
    this.cancelCompletionPolling();
    this.finishing.set(true);
    this.saveError.set(false);
    this.phase.set('saving');
    this.repository.complete(pending.lessonId, pending).pipe(takeUntil(this.resetRequests), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: accepted => {
        this.persistPendingCompletion(pending);
        this.pollCompletion(accepted.attemptId);
      },
      error: (error) => {
        this.finishing.set(false);
        this.saveError.set(true);
        this.restartRequired.set(error?.error?.code === RESTART_REQUIRED_CODE || error?.status === HttpStatusCode.BadRequest);
        this.persistPendingCompletion(pending);
        this.phase.set('save-error');
      },
    });
  }

  private resetForStart(): void {
    this.resetRequests.next();
    this.tracking.reset();
    this.attemptId = null;
    this.sequence = 0;
    this.answers = [];
    this.missedIds = new Set();
    this.savedResult = null;
    this.practicing.set(false);
    this.mistakesCount.set(0);
    this.restartRequired.set(false);
    if (this.nextTimer) clearTimeout(this.nextTimer);
    this.cancelCompletionPolling();
    this.session = null;
    this.pendingCompletion = null;
    this.lesson.set(null);
    this.result.set(null);
    this.feedback.set(null);
    this.current.set(null);
    this.solved.set(0);
    this.total.set(0);
    this.error.set(null);
    this.saveError.set(false);
    this.finishing.set(false);
    this.blockedBy.set(null);
  }

  /** Stop before the learner does exercises that could never be saved; other tracking failures stay best-effort. */
  private onSessionRejected(error: unknown): void {
    const reason = paywallReasonOf(error);
    if (!reason || this.phase() !== 'active') return;
    this.session = null;
    this.current.set(null);
    this.feedback.set(null);
    this.blockedBy.set(reason);
    this.phase.set('load-error');
  }

  private pollCompletion(attemptId: string): void {
    this.completionPolling = timer(0, 500).pipe(
      exhaustMap(() => this.repository.getCompletionStatus(attemptId)),
      filter(response => response.status === 'COMPLETED'),
      take(1),
      map(response => response.result!),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: result => {
        this.result.set(result);
        this.mistakesCount.set(this.missedIds.size);
        this.finishing.set(false);
        this.session = null;
        this.pendingCompletion = null;
        this.clearPendingCompletion();
        this.map.invalidate();
        this.phase.set('completed');
      },
      error: () => {
        this.finishing.set(false);
        this.saveError.set(true);
        if (this.pendingCompletion) this.persistPendingCompletion(this.pendingCompletion);
        this.phase.set('save-error');
      },
    });
  }

  private cancelCompletionPolling(): void {
    this.completionPolling?.unsubscribe();
    this.completionPolling = null;
  }

  private readPendingCompletion(lessonId: string): PendingCompletion | null {
    try {
      const raw = sessionStorage.getItem(this.pendingStorageKey()) ?? sessionStorage.getItem(PENDING_COMPLETION_KEY);
      const pending = raw ? JSON.parse(raw) as PendingCompletion : null;
      return pending?.lessonId === lessonId ? pending : null;
    } catch {
      return null;
    }
  }

  private persistPendingCompletion(pending: PendingCompletion): void {
    try {
      sessionStorage.setItem(this.pendingStorageKey(), JSON.stringify(pending));
      sessionStorage.removeItem(PENDING_COMPLETION_KEY);
    } catch {
      // Хранилище может быть выключено: retry в живой сессии всё равно использует тот же UUID.
    }
  }

  private clearPendingCompletion(): void {
    try {
      sessionStorage.removeItem(PENDING_COMPLETION_KEY);
      sessionStorage.removeItem(this.pendingStorageKey());
    } catch {
      // Нет хранилища — нечего очищать.
    }
  }

  private pendingStorageKey(): string {
    return `${PENDING_COMPLETION_KEY}.${this.pendingOwnerId}`;
  }

  /** Learner flags broken content; the current exercise (if any) is attached so editors can find it. */
  reportProblem(message: string): Observable<void> {
    const lesson = this.lesson();
    if (!lesson) return EMPTY;
    return this.repository.reportProblem(lesson.id, {exerciseId: this.current()?.id ?? null, message});
  }
}
