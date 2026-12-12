import {signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {jest} from '@jest/globals';
import {Subject} from 'rxjs';
import {AuthService} from '@core/auth/auth.service';
import {DASHBOARD_REPOSITORY} from './dashboard-repository.token';
import {DashboardFacade} from './dashboard.facade';
import {Dashboard, DashboardCourseMap} from '../domain/dashboard.model';

describe('DashboardFacade independent requests', () => {
  it('starts both requests, ignores repeated clicks, and retries only a failed map', () => {
    const dashboard = new Subject<Dashboard>();
    const map = new Subject<DashboardCourseMap>();
    const retryMap = new Subject<DashboardCourseMap>();
    const repository = {load: jest.fn(() => dashboard), courseMap: jest.fn(() => map)};
    TestBed.configureTestingModule({providers: [DashboardFacade,
      {provide: AuthService, useValue: {currentUser: signal(null)}},
      {provide: DASHBOARD_REPOSITORY, useValue: repository},
    ]});
    const facade = TestBed.inject(DashboardFacade);
    facade.load();
    facade.loadCourseMap();
    facade.load();
    facade.loadCourseMap(true);
    expect(repository.load).toHaveBeenCalledTimes(1);
    expect(repository.courseMap).toHaveBeenCalledTimes(1);
    map.error(new Error('offline'));
    expect(facade.courseError()).toBeTruthy();
    expect(facade.loading()).toBe(true);
    const data = {dueWords: 5} as Dashboard;
    dashboard.next(data);
    expect(facade.data()).toBe(data);
    expect(facade.loading()).toBe(false);
    repository.courseMap.mockReturnValue(retryMap);
    facade.loadCourseMap(true);
    facade.loadCourseMap(true);
    expect(facade.courseError()).toBeNull();
    retryMap.next({title: null, units: []});
    facade.loadCourseMap();
    expect(repository.courseMap).toHaveBeenCalledTimes(2);
    expect(repository.load).toHaveBeenCalledTimes(1);
    expect(facade.courseLoading()).toBe(false);
  });

  it('keeps a successful map when dashboard fails and can retry dashboard alone', () => {
    const dashboard = new Subject<Dashboard>();
    const retryDashboard = new Subject<Dashboard>();
    const map = new Subject<DashboardCourseMap>();
    const repository = {load: jest.fn(() => dashboard), courseMap: jest.fn(() => map)};
    TestBed.configureTestingModule({providers: [DashboardFacade,
      {provide: AuthService, useValue: {currentUser: signal(null)}},
      {provide: DASHBOARD_REPOSITORY, useValue: repository},
    ]});
    const facade = TestBed.inject(DashboardFacade);
    facade.load();
    facade.loadCourseMap();
    map.next({title: 'Course', units: []});
    dashboard.error(new Error('offline'));
    expect(facade.error()).toBeTruthy();
    expect(facade.courseMap()?.title).toBe('Course');
    repository.load.mockReturnValue(retryDashboard);
    facade.load();
    retryDashboard.next({dueWords: 0} as Dashboard);
    expect(facade.error()).toBeNull();
    expect(facade.loading()).toBe(false);
    expect(repository.courseMap).toHaveBeenCalledTimes(1);
  });
});
