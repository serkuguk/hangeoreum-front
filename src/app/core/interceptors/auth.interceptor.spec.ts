import {TestBed} from '@angular/core/testing';
import {HttpClient, provideHttpClient, withInterceptors} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {Router} from '@angular/router';
import {jest} from '@jest/globals';
import {AuthService} from '@core/auth/auth.service';
import {AuthTokenStorageService} from '@core/services/auth-token-storage.service';
import {PaywallService} from '@core/services/paywall.service';
import {of, throwError} from 'rxjs';
import {authInterceptor} from './auth.interceptor';
import {ENV} from '@core/tokens/environment.token';

describe('authInterceptor retry errors', () => {
  const auth = {refreshAccessToken: jest.fn(), sessionVersion: jest.fn(() => 'session-1')};
  const router = {navigate: jest.fn()};
  let http: HttpTestingController;
  let client: HttpClient;
  let paywall: PaywallService;

  beforeEach(() => {
    auth.refreshAccessToken.mockReset().mockReturnValue(of({accessToken: 'fresh'}));
    auth.sessionVersion.mockReturnValue('session-1');
    router.navigate.mockReset();
    TestBed.configureTestingModule({providers: [
      provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
      {provide: AuthService, useValue: auth},
      {provide: AuthTokenStorageService, useValue: {getToken: () => 'old'}},
      {provide: Router, useValue: router},
      {provide: ENV, useValue: {server_url: '/api/v1/'}},
    ]});
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    paywall = TestBed.inject(PaywallService);
  });

  afterEach(() => http.verify());

  it.each([
    'https://external.example/api/v1/lesson',
    '//external.example/api/v1/lesson',
    '/assets/i18n/ru.json',
    '/api/v10/lesson',
    '/api/v1/../private',
    '/api/v1/auth/login',
    '/api/v1/auth',
  ])('does not attach credentials or refresh for %s', url => {
    client.get(url).subscribe({error: () => {}});
    const request = http.expectOne(url);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush(null, {status: 401, statusText: 'Unauthorized'});
    expect(auth.refreshAccessToken).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('authorizes absolute URLs within the configured normalized API path', () => {
    const url = new URL('/api/v1/lesson', document.baseURI).href;
    client.get(url).subscribe();
    const request = http.expectOne(url);
    expect(request.request.headers.get('Authorization')).toBe('Bearer old');
    request.flush({});
  });

  it('does not refresh a 401 belonging to an older session', () => {
    client.get('/api/v1/lesson').subscribe({error: () => {}});
    const request = http.expectOne('/api/v1/lesson');
    auth.sessionVersion.mockReturnValue('session-2');
    request.flush(null, {status: 401, statusText: 'Unauthorized'});
    expect(auth.refreshAccessToken).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it.each(['PRO_REQUIRED', 'LIMIT_REACHED'] as const)('opens paywall on retry %s and preserves the session', code => {
    const errors: number[] = [];
    client.get('/api/v1/lesson').subscribe({error: error => errors.push(error.status)});
    http.expectOne('/api/v1/lesson').flush(null, {status: 401, statusText: 'Unauthorized'});
    const retry = http.expectOne('/api/v1/lesson');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer fresh');
    retry.flush({code}, {status: 403, statusText: 'Forbidden'});
    expect(paywall.reason()).toBe(code);
    expect(errors).toEqual([403]);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(auth.refreshAccessToken).toHaveBeenCalledTimes(1);
  });

  it('propagates retry server failure without login redirect', () => {
    const errors: number[] = [];
    client.get('/api/v1/lesson').subscribe({error: error => errors.push(error.status)});
    http.expectOne('/api/v1/lesson').flush(null, {status: 401, statusText: 'Unauthorized'});
    http.expectOne('/api/v1/lesson').flush(null, {status: 500, statusText: 'Server error'});
    expect(errors).toEqual([500]);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('redirects to login only when refresh fails', () => {
    const failure = new Error('expired cookie');
    auth.refreshAccessToken.mockReturnValue(throwError(() => failure));
    const errors: unknown[] = [];
    client.get('/api/v1/lesson').subscribe({error: error => errors.push(error)});
    http.expectOne('/api/v1/lesson').flush(null, {status: 401, statusText: 'Unauthorized'});
    expect(errors).toEqual([failure]);
    expect(router.navigate).toHaveBeenCalledWith(['/auth/login']);
    http.expectNone('/api/v1/lesson');
  });
});
