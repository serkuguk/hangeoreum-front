import {HttpClient} from "@angular/common/http";
import {DestroyRef, Injectable, inject, signal} from "@angular/core";
import {Observable, Subject, defer, filter, of, shareReplay, switchMap, takeUntil, tap, throwError} from "rxjs";
import {catchError, finalize} from "rxjs/operators";
import {AuthTokenStorageService} from "@core/services/auth-token-storage.service";
import {EnvironmentInterface} from "@core/interfaces/environment.interface";
import {ENV} from "@core/tokens/environment.token";

export const UserRole = {User: 'USER', Editor: 'EDITOR', Admin: 'ADMIN'} as const;
export type UserRole = typeof UserRole[keyof typeof UserRole];

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: UserRole;
  startLevel: string;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

const USER_KEY = 'auth_user';
const SESSION_VERSION_KEY = 'auth_session_version';
const REFRESH_BLOCKED_KEY = 'auth_refresh_blocked';
export const SessionNotice = {SignedOut: 'signed-out', RefreshFailed: 'refresh-failed', LogoutFailed: 'logout-failed'} as const;
export type SessionNotice = typeof SessionNotice[keyof typeof SessionNotice];

/**
 * Auth против coreano-api: access-токен в localStorage,
 * refresh — httpOnly-cookie (path /api/v1/auth), поэтому все auth-запросы с withCredentials.
 */
@Injectable()
export class AuthService {
  private http = inject(HttpClient);
  private tokenStorage = inject(AuthTokenStorageService);
  private env = inject<EnvironmentInterface>(ENV);
  private base = `${this.env.server_url.replace(/\/+$/, '')}/auth`;

  readonly currentUser = signal<AuthUser | null>(readSessionNotice() ? null : readStoredUser());
  readonly sessionNotice = signal<SessionNotice | null>(readSessionNotice());

  private refreshInFlight$: Observable<AuthResponse> | null = null;
  private logoutInFlight$: Observable<boolean> | null = null;
  private readonly sessionChanges = new Subject<void>();

  constructor() {
    const syncSession = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) return;
      if (event.key === SESSION_VERSION_KEY || event.key === null) this.sessionChanges.next();
      if ([SESSION_VERSION_KEY, REFRESH_BLOCKED_KEY, USER_KEY, null].includes(event.key)) {
        this.sessionNotice.set(readSessionNotice());
        this.currentUser.set(readSessionNotice() ? null : readStoredUser());
      }
    };
    window.addEventListener('storage', syncSession);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', syncSession));
  }

  /** Shared storage revision also invalidates requests started by another tab. */
  public sessionVersion(): string | null {
    return localStorage.getItem(SESSION_VERSION_KEY);
  }

  public login(email: string, password: string): Observable<AuthResponse> {
    return defer(() => {
      // Finish cookie revocation before sending a new login in this tab.
      const pendingLogout = this.logoutInFlight$ ?? of(true);
      return pendingLogout.pipe(switchMap(() => {
        this.clearSession(readSessionNotice() ?? SessionNotice.SignedOut);
        const version = this.sessionVersion();
        return this.http.post<AuthResponse>(`${this.base}/login`, {email, password}, {withCredentials: true})
          .pipe(
            takeUntil(this.sessionChanges.pipe(
              filter(() => version !== this.sessionVersion()),
              switchMap(() => throwError(() => new Error('Session changed'))),
            )),
            tap(res => this.saveSession(res, version)),
          );
      }));
    });
  }

  /** Сессии не даёт: аккаунт заработает после перехода по ссылке из письма. */
  public register(name: string, email: string, password: string): Observable<void> {
    return this.http.post<void>(`${this.base}/register`, {name, email, password});
  }

  public confirmEmail(token: string): Observable<void> {
    return this.http.post<void>(`${this.base}/email-verification/confirm`, {token});
  }

  public resendEmailVerification(email: string): Observable<void> {
    return this.http.post<void>(`${this.base}/email-verification/resend`, {email});
  }

  public requestPasswordReset(email: string): Observable<void> {
    return this.http.post<void>(`${this.base}/password-reset/request`, {email});
  }

  public confirmPasswordReset(token: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.base}/password-reset/confirm`, {token, newPassword});
  }

  /** Единственный in-flight refresh на всё приложение (interceptor + guards). */
  public refreshAccessToken(explicitRetry = false): Observable<AuthResponse> {
    const blocked = readSessionNotice();
    if (blocked && !(explicitRetry && blocked === SessionNotice.RefreshFailed)) {
      return throwError(() => new Error('Automatic session recovery is disabled'));
    }
    if (!this.refreshInFlight$) {
      const version = this.sessionVersion();
      const refresh$ = defer(() => {
        if (version !== this.sessionVersion()) return throwError(() => new Error('Session changed'));
        return this.http.post<AuthResponse>(`${this.base}/refresh`, null, {withCredentials: true});
      })
        .pipe(
          takeUntil(this.sessionChanges.pipe(
            filter(() => version !== this.sessionVersion()),
            switchMap(() => throwError(() => new Error('Session changed'))),
          )),
          tap(res => this.saveSession(res, version)),
          catchError(err => {
            if (version === this.sessionVersion()) this.clearSession(SessionNotice.RefreshFailed);
            return throwError(() => err);
          }),
          finalize(() => {
            if (this.refreshInFlight$ === refresh$) this.refreshInFlight$ = null;
          }),
          shareReplay({bufferSize: 1, refCount: true}),
        );
      this.refreshInFlight$ = refresh$;
    }
    return this.refreshInFlight$;
  }

  public logout(): Observable<boolean> {
    if (!this.logoutInFlight$) {
      this.logoutInFlight$ = defer(() => {
        this.clearSession(SessionNotice.SignedOut);
        const version = this.sessionVersion();
        return this.http.post(`${this.base}/logout`, null, {withCredentials: true}).pipe(
          switchMap(() => of(true)),
          catchError(() => {
            if (version === this.sessionVersion()) this.setSessionNotice(SessionNotice.LogoutFailed);
            return of(false);
          }),
        );
      }).pipe(
        finalize(() => this.logoutInFlight$ = null),
        shareReplay({bufferSize: 1, refCount: false}),
      );
    }
    return this.logoutInFlight$;
  }

  public updateStoredUser(user: AuthUser): void {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    this.currentUser.set(user);
  }

  private saveSession(res: AuthResponse, version: string | null): void {
    if (version !== this.sessionVersion()) throw new Error('Session changed');
    this.tokenStorage.setToken(res.accessToken);
    this.updateStoredUser(res.user);
    this.setSessionNotice(null);
  }

  private clearSession(notice: SessionNotice): void {
    this.setSessionNotice(notice);
    this.tokenStorage.logOut();
    this.currentUser.set(null);
    localStorage.setItem(SESSION_VERSION_KEY, crypto.randomUUID());
    this.refreshInFlight$ = null;
    this.sessionChanges.next();
  }

  private setSessionNotice(notice: SessionNotice | null): void {
    if (notice) localStorage.setItem(REFRESH_BLOCKED_KEY, notice);
    else localStorage.removeItem(REFRESH_BLOCKED_KEY);
    this.sessionNotice.set(notice);
  }
}

function readSessionNotice(): SessionNotice | null {
  const value = localStorage.getItem(REFRESH_BLOCKED_KEY);
  if (!value) return null;
  return Object.values(SessionNotice).includes(value as SessionNotice) ? value as SessionNotice : SessionNotice.SignedOut;
}

function readStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) as AuthUser : null;
  } catch {
    return null;
  }
}
