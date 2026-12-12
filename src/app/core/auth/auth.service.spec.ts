import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {JwtHelperService} from '@auth0/angular-jwt';
import {AuthService, SessionNotice} from './auth.service';
import {AuthTokenStorageService} from '@core/services/auth-token-storage.service';
import {ENV} from '@core/tokens/environment.token';

const user = {
  id: 'u1', name: 'Тест', email: 't@t.t', avatarUrl: null,
  role: 'USER' as const, startLevel: 'BEGINNER', createdAt: '2026-01-01T00:00:00Z',
};

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {provide: ENV, useValue: {production: false, server_url: '/api/v1'}},
        {provide: JwtHelperService, useValue: new JwtHelperService()},
        AuthTokenStorageService,
        AuthService,
      ],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('login сохраняет access-токен и пользователя, шлёт withCredentials', () => {
    service.login('t@t.t', 'password').subscribe();
    const req = http.expectOne('/api/v1/auth/login');
    expect(req.request.withCredentials).toBe(true);
    req.flush({accessToken: 'jwt-token', user});

    expect(localStorage.getItem('access_token')).toBe('jwt-token');
    expect(service.currentUser()?.email).toBe('t@t.t');
  });

  it('refresh — один in-flight запрос на параллельные вызовы', () => {
    service.refreshAccessToken().subscribe();
    service.refreshAccessToken().subscribe();
    const requests = http.match('/api/v1/auth/refresh');
    expect(requests.length).toBe(1);
    requests[0].flush({accessToken: 'new-token', user});
    expect(localStorage.getItem('access_token')).toBe('new-token');
  });

  it('clears locally immediately, cancels refresh, and persists failed logout across reload', () => {
    localStorage.setItem('access_token', 'old');
    service.refreshAccessToken().subscribe({error: () => {}});
    const refresh = http.expectOne('/api/v1/auth/refresh');
    service.logout().subscribe();
    const logout = http.expectOne('/api/v1/auth/logout');
    expect(refresh.cancelled).toBe(true);
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(service.currentUser()).toBeNull();
    logout.flush(null, {status: 503, statusText: 'Unavailable'});
    expect(service.sessionNotice()).toBe(SessionNotice.LogoutFailed);

    const reloaded = TestBed.runInInjectionContext(() => new AuthService());
    reloaded.refreshAccessToken().subscribe({error: () => {}});
    reloaded.refreshAccessToken(true).subscribe({error: () => {}});
    http.expectNone('/api/v1/auth/refresh');
    expect(reloaded.sessionNotice()).toBe(SessionNotice.LogoutFailed);

    reloaded.logout().subscribe();
    http.expectOne('/api/v1/auth/logout').flush(null);
    expect(reloaded.sessionNotice()).toBe(SessionNotice.SignedOut);
  });

  it('cancels old refresh when a new login starts and keeps the new session', () => {
    service.refreshAccessToken().subscribe({error: () => {}});
    const refresh = http.expectOne('/api/v1/auth/refresh');
    service.login('new@user.test', 'password').subscribe();
    expect(refresh.cancelled).toBe(true);
    http.expectOne('/api/v1/auth/login').flush({accessToken: 'new-login', user});
    expect(localStorage.getItem('access_token')).toBe('new-login');
    expect(service.sessionNotice()).toBeNull();
  });

  it('waits for pending cookie logout before a new login', () => {
    service.logout().subscribe();
    const logout = http.expectOne('/api/v1/auth/logout');
    service.login('new@user.test', 'password').subscribe();
    http.expectNone('/api/v1/auth/login');
    logout.flush(null, {status: 503, statusText: 'Unavailable'});
    http.expectOne('/api/v1/auth/login').flush({accessToken: 'new-login', user});
    expect(localStorage.getItem('access_token')).toBe('new-login');
    expect(service.sessionNotice()).toBeNull();
  });

  it('persists refresh refusal after failure and recovers only on explicit retry', () => {
    service.refreshAccessToken().subscribe({error: () => {}});
    http.expectOne('/api/v1/auth/refresh').flush(null, {status: 503, statusText: 'Unavailable'});
    const reloaded = TestBed.runInInjectionContext(() => new AuthService());
    reloaded.refreshAccessToken().subscribe({error: () => {}});
    http.expectNone('/api/v1/auth/refresh');
    reloaded.refreshAccessToken(true).subscribe();
    http.expectOne('/api/v1/auth/refresh').flush({accessToken: 'recovered', user});
    expect(reloaded.sessionNotice()).toBeNull();
    expect(localStorage.getItem('access_token')).toBe('recovered');
  });

  it('rejects a stale response even before the cross-tab storage event is delivered', () => {
    const errors: unknown[] = [];
    service.refreshAccessToken().subscribe({error: error => errors.push(error)});
    const refresh = http.expectOne('/api/v1/auth/refresh');
    localStorage.setItem('auth_session_version', 'other-tab-session');
    localStorage.setItem('access_token', 'other-tab-token');
    refresh.flush({accessToken: 'stale-token', user});
    expect(errors).toHaveLength(1);
    expect(localStorage.getItem('access_token')).toBe('other-tab-token');
  });

  it('cancels pending auth when another tab changes session', () => {
    service.refreshAccessToken().subscribe({error: () => {}});
    const refresh = http.expectOne('/api/v1/auth/refresh');
    localStorage.setItem('auth_session_version', 'other-tab-session');
    localStorage.setItem('auth_refresh_blocked', SessionNotice.SignedOut);
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'auth_session_version', storageArea: localStorage, newValue: 'other-tab-session',
    }));
    expect(refresh.cancelled).toBe(true);
    expect(service.sessionNotice()).toBe(SessionNotice.SignedOut);
  });

  it('запрашивает восстановление пароля с правильным телом', () => {
    service.requestPasswordReset('t@t.t').subscribe();

    const req = http.expectOne('/api/v1/auth/password-reset/request');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({email: 't@t.t'});
    req.flush(null, {status: 202, statusText: 'Accepted'});
  });

  it('подтверждает новый пароль с токеном', () => {
    service.confirmPasswordReset('reset-token', 'new-password').subscribe();

    const req = http.expectOne('/api/v1/auth/password-reset/confirm');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({token: 'reset-token', newPassword: 'new-password'});
    req.flush(null, {status: 204, statusText: 'No Content'});
  });

  it('провал refresh чистит сессию', () => {
    localStorage.setItem('access_token', 'old');
    service.refreshAccessToken().subscribe({error: () => {}});
    http.expectOne('/api/v1/auth/refresh').flush(null, {status: 401, statusText: 'Unauthorized'});
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(service.currentUser()).toBeNull();
  });
});
