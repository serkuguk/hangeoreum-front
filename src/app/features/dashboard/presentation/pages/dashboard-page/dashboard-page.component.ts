import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {DecimalPipe} from '@angular/common';
import {Router, RouterLink} from '@angular/router';
import {HgAudioButtonComponent, HgProgressRingComponent, MascotComponent} from '@shared/components/hg';
import {ButtonComponent} from 'springest';
import {CoursePathComponent, CourseNodeState, lessonRoute, toCoursePath} from '@features/learning/course-path';
import {DashboardFacade} from '@features/dashboard/application/dashboard.facade';
import {DASHBOARD_REPOSITORY} from '@features/dashboard/application/dashboard-repository.token';
import {DashboardHttpRepository} from '@features/dashboard/infrastructure/dashboard.http-repository';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';

const WEEKDAY_KEYS = ['dashboard.weekdays.mon', 'dashboard.weekdays.tue', 'dashboard.weekdays.wed', 'dashboard.weekdays.thu', 'dashboard.weekdays.fri', 'dashboard.weekdays.sat', 'dashboard.weekdays.sun'];

/** Сколько узлов курса показываем на дашборде — дальше пользователь идёт на карту курса. */
const PATH_WINDOW = 6;

@Component({
  selector: 'hg-dashboard-page',
  imports: [
    RouterLink,
    HgAudioButtonComponent,
    HgProgressRingComponent,
    ButtonComponent,
    MascotComponent,
    CoursePathComponent,
    TranslatePipe,
    DecimalPipe,
  ],
  providers: [
    {provide: DASHBOARD_REPOSITORY, useClass: DashboardHttpRepository},
    DashboardFacade,
  ],
  templateUrl: './dashboard-page.component.html',
  styleUrl: './dashboard-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPageComponent {
  readonly facade = inject(DashboardFacade);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);

  readonly today = new Intl.DateTimeFormat('ru-RU', {weekday: 'long', day: 'numeric', month: 'long'})
    .format(new Date());

  readonly goalPercent = computed(() => {
    const goal = this.facade.data()?.goal;
    if (!goal || goal.goalXp <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round(goal.earnedXp / goal.goalXp * 100)));
  });

  readonly xpLeft = computed(() => {
    const goal = this.facade.data()?.goal;
    return goal ? Math.max(goal.goalXp - goal.earnedXp, 0) : 0;
  });

  readonly hasStreak = computed(() => (this.facade.data()?.streak ?? 0) > 0);
  readonly hasDueWords = computed(() => (this.facade.data()?.dueWords ?? 0) > 0);
  readonly hasGoal = computed(() => (this.facade.data()?.goal.goalXp ?? 0) > 0);
  readonly goalReached = computed(() => this.hasGoal() && this.xpLeft() === 0);
  readonly hasWeekActivity = computed(() => (this.facade.data()?.weekXp ?? []).some(xp => xp > 0));
  readonly translationVisible = signal(true);
  readonly exampleVisible = signal(false);
  private readonly plurals = new Intl.PluralRules('ru');
  readonly lessonsCompletedKey = computed(() => `dashboard.lessonsCompletedForms.${this.plurals.select(this.facade.data()?.lessonsCompleted ?? 0)}`);
  readonly streakKey = computed(() => `dashboard.streakForms.${this.plurals.select(this.facade.data()?.streak ?? 0)}`);
  readonly wordsDueKey = computed(() => `dashboard.wordsDueForms.${this.plurals.select(this.facade.data()?.dueWords ?? 0)}`);
  readonly courseTitle = computed(() => this.facade.courseMap()?.title || null);

  readonly path = computed(() => toCoursePath(
    this.facade.courseMap(), (key, params) => this.translate.instant(key, params), PATH_WINDOW));

  /** Узел, на который ведёт главный CTA героя. */
  readonly currentNode = computed(() => this.path().nodes.find(node => node.state === CourseNodeState.CURRENT)
    ?? this.path().nodes.find(node => node.state === CourseNodeState.PRO));

  private readonly lessons = computed(() =>
    new Map((this.facade.courseMap()?.units ?? []).flatMap(unit => unit.lessons).map(l => [l.id, l])));
  readonly nextLesson = computed(() => {
    const node = this.currentNode();
    return node ? this.lessons().get(node.id) : undefined;
  });
  readonly lessonActionKey = computed(() => {
    if (this.courseCompleted()) return 'dashboard.courseCompleted';
    if (this.nextLesson() && !this.nextLesson()?.hasAccess) return 'dashboard.unlockPro';
    return (this.facade.data()?.lessonsCompleted ?? 0) > 0 ? 'dashboard.continueLearning' : 'dashboard.startLesson';
  });
  readonly courseCompleted = computed(() => {
    const lessons = [...this.lessons().values()];
    return lessons.length > 0 && lessons.every(lesson => lesson.status === 'COMPLETED');
  });
  readonly showCourseLink = computed(() => !this.facade.courseLoading() && !this.facade.courseError()
    && this.facade.courseMap() !== null && !this.currentNode());

  /** Бары графика XP: высота в % от максимума недели, подписи Пн–Вс от сегодняшнего дня. */
  readonly weekBars = computed(() => {
    const week = this.facade.data()?.weekXp ?? [];
    const max = Math.max(1, ...week);
    const todayIdx = (new Date().getDay() + 6) % 7; // 0 = Пн
    return week.map((xp, i) => ({
      xp,
      isEmpty: xp === 0,
      height: Math.max(4, Math.round(xp / max * 100)),
      label: this.translate.instant(WEEKDAY_KEYS[(todayIdx - (week.length - 1 - i) + 14) % 7]),
      isToday: i === week.length - 1,
    }));
  });

  constructor() {
    this.facade.load();
    this.facade.loadCourseMap();
  }

  openLesson(node: {id: string}): void {
    const lesson = this.lessons().get(node.id);
    if (!lesson || lesson.status === 'LOCKED') return;
    void this.router.navigate(lessonRoute(lesson));
  }

  openNextLesson(): void {
    const node = this.currentNode();
    if (node && !this.facade.courseLoading() && !this.facade.courseError()) this.openLesson(node);
  }

  retry(): void {
    this.facade.load();
  }
}
