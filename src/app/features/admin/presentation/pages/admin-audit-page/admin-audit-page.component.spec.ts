import {TestBed} from '@angular/core/testing';
import {jest} from '@jest/globals';
import {of} from 'rxjs';
import {AdminApi} from '@features/admin/infrastructure/admin.api';
import {AdminAuditPageComponent} from './admin-audit-page.component';

describe('AdminAuditPageComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('shortens admin API paths and flags failed requests', () => {
    const api = {audit: jest.fn().mockReturnValue(of({content: [
      {id: 2, actorId: 'a', actorEmail: 'a@b.c', method: 'DELETE', path: '/api/v1/admin/words/w1', status: 409, createdAt: '2026-12-10T10:00:00Z'},
      {id: 1, actorId: null, actorEmail: null, method: 'PATCH', path: '/other', status: 204, createdAt: '2026-12-10T09:00:00Z'},
    ], totalElements: 2, page: 0}))};
    TestBed.configureTestingModule({providers: [{provide: AdminApi, useValue: api}]});
    const component = TestBed.runInInjectionContext(() => new AdminAuditPageComponent());
    expect(component.entries().map(entry => [entry.target, entry.failed])).toEqual([['/words/w1', true], ['/other', false]]);
  });
});
