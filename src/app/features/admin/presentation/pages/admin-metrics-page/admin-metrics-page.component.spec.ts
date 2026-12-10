import {TestBed} from '@angular/core/testing';
import {jest} from '@jest/globals';
import {of} from 'rxjs';
import {AdminApi, AdminOverview} from '@features/admin/infrastructure/admin.api';
import {AdminMetricsPageComponent, share} from './admin-metrics-page.component';

const overview: AdminOverview = {
  days: [{date: '2026-12-09', activeUsers: 2, registrations: 1, lessonsCompleted: 3}],
  retention: {d1Cohort: 4, d1Returned: 1, d7Cohort: 0, d7Returned: 0},
  funnel: {registered: 10, startedLesson: 5, completedLesson: 2, pro: 1},
};

describe('AdminMetricsPageComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('divides safely', () => {
    expect(share(1, 4)).toBe(0.25);
    expect(share(3, 0)).toBeNull();
  });

  it('derives charts, retention without a cohort and funnel shares of registered users', () => {
    const api = {
      metrics: jest.fn().mockReturnValue(of({totalUsers: 10, dau: 2, lessonsCompletedToday: 3, activeSubscriptions: 1, conversion: .1})),
      overview: jest.fn().mockReturnValue(of(overview)),
      problems: jest.fn().mockReturnValue(of({
        lessons: [{lessonId: 'l', title: 'L', startedUsers: 4, completedUsers: 1, answers: 0, wrongAnswers: 0}],
        exercises: [],
      })),
    };
    TestBed.configureTestingModule({providers: [{provide: AdminApi, useValue: api}]});
    const component = TestBed.runInInjectionContext(() => new AdminMetricsPageComponent());

    expect(component.charts().map(chart => chart.points[0].value)).toEqual([2, 1, 3]);
    expect(component.retention().map(item => item.rate)).toEqual([0.25, null]);
    expect(component.funnel().map(step => step.rate)).toEqual([1, 0.5, 0.2, 0.1]);
    expect(component.problemLessons()[0]).toMatchObject({completionRate: 0.25, errorRate: null});
  });
});
