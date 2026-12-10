import {TestBed} from '@angular/core/testing';
import {jest} from '@jest/globals';
import {of, throwError} from 'rxjs';
import {AdminApi, AdminReport} from '@features/admin/infrastructure/admin.api';
import {AdminReportsPageComponent} from './admin-reports-page.component';

const report: AdminReport = {
  id: 'r1', lessonId: 'l1', lessonTitle: 'L', exerciseId: null, exercisePosition: null, exerciseKind: null,
  userEmail: 'a@b.c', message: 'broken', status: 'OPEN', createdAt: '2026-12-10T10:00:00Z', resolvedAt: null,
};

describe('AdminReportsPageComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('resolves open reports, reopens resolved ones and reports save errors', () => {
    const api = {
      reports: jest.fn().mockReturnValue(of({content: [report], totalElements: 1, page: 0})),
      setReportStatus: jest.fn().mockReturnValue(of(undefined)),
    };
    TestBed.configureTestingModule({providers: [{provide: AdminApi, useValue: api}]});
    const component = TestBed.runInInjectionContext(() => new AdminReportsPageComponent());
    expect(api.reports).toHaveBeenLastCalledWith('OPEN', 0);

    component.toggle(report);
    expect(api.setReportStatus).toHaveBeenLastCalledWith('r1', 'RESOLVED');
    expect(api.reports).toHaveBeenCalledTimes(2);

    component.showStatus('RESOLVED');
    expect(api.reports).toHaveBeenLastCalledWith('RESOLVED', 0);
    api.setReportStatus.mockReturnValueOnce(throwError(() => new Error('500')));
    component.toggle(report);
    expect(api.setReportStatus).toHaveBeenLastCalledWith('r1', 'OPEN');
    expect(component.error()).toBeTruthy();
    expect(component.busyId()).toBeNull();
  });
});
