import {PercentPipe} from '@angular/common';
import {RouterLink} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {forkJoin} from 'rxjs';
import {
  AdminApi, AdminMetrics, AdminOverview, AdminProblems,
} from '@features/admin/infrastructure/admin.api';
import {AdminBarChartComponent, BarPoint} from '../../components/admin-bar-chart/admin-bar-chart.component';

/** share = part / whole, or null when there is nothing to divide by */
export function share(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}

@Component({
  selector: 'hg-admin-metrics-page',
  imports: [TranslatePipe, PercentPipe, RouterLink, AdminBarChartComponent],
  templateUrl: './admin-metrics-page.component.html',
  styleUrls: ['../_admin.scss', './admin-metrics-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminMetricsPageComponent {
  private api = inject(AdminApi);

  readonly metrics = signal<AdminMetrics | null>(null);
  readonly overview = signal<AdminOverview | null>(null);
  readonly problems = signal<AdminProblems | null>(null);
  readonly error = signal(false);

  readonly charts = computed(() => {
    const days = this.overview()?.days ?? [];
    const series = (pick: (day: AdminOverview['days'][number]) => number): BarPoint[] =>
      days.map(day => ({date: day.date, value: pick(day)}));
    return [
      {titleKey: 'admin.metrics.charts.activeUsers', unitKey: 'admin.metrics.charts.usersUnit', points: series(day => day.activeUsers), additive: false},
      {titleKey: 'admin.metrics.charts.registrations', unitKey: 'admin.metrics.charts.usersUnit', points: series(day => day.registrations), additive: true},
      {titleKey: 'admin.metrics.charts.lessons', unitKey: 'admin.metrics.charts.lessonsUnit', points: series(day => day.lessonsCompleted), additive: true},
    ];
  });

  readonly retention = computed(() => {
    const retention = this.overview()?.retention;
    if (!retention) return [];
    return [
      {labelKey: 'admin.metrics.retention.d1', rate: share(retention.d1Returned, retention.d1Cohort), cohort: retention.d1Cohort},
      {labelKey: 'admin.metrics.retention.d7', rate: share(retention.d7Returned, retention.d7Cohort), cohort: retention.d7Cohort},
    ];
  });

  readonly funnel = computed(() => {
    const funnel = this.overview()?.funnel;
    if (!funnel) return [];
    return [
      {labelKey: 'admin.metrics.funnel.registered', count: funnel.registered},
      {labelKey: 'admin.metrics.funnel.started', count: funnel.startedLesson},
      {labelKey: 'admin.metrics.funnel.completed', count: funnel.completedLesson},
      {labelKey: 'admin.metrics.funnel.pro', count: funnel.pro},
    ].map(step => ({...step, rate: share(step.count, funnel.registered) ?? 0}));
  });

  readonly problemLessons = computed(() => (this.problems()?.lessons ?? []).map(lesson => ({
    ...lesson,
    completionRate: share(lesson.completedUsers, lesson.startedUsers),
    errorRate: share(lesson.wrongAnswers, lesson.answers),
  })));

  readonly problemExercises = computed(() => (this.problems()?.exercises ?? []).map(exercise => ({
    ...exercise,
    kindKey: `admin.builder.kinds.${exercise.kind}`,
    errorRate: share(exercise.wrongAnswers, exercise.answers),
  })));

  constructor() {
    forkJoin({metrics: this.api.metrics(), overview: this.api.overview(), problems: this.api.problems()}).subscribe({
      next: ({metrics, overview, problems}) => {
        this.metrics.set(metrics);
        this.overview.set(overview);
        this.problems.set(problems);
      },
      error: () => this.error.set(true),
    });
  }
}
