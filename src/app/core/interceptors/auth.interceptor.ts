import {inject} from '@angular/core';
import {HttpErrorResponse, HttpHandlerFn, HttpInterceptorFn, HttpRequest} from '@angular/common/http';
import {Router} from '@angular/router';
import {catchError, switchMap, throwError} from 'rxjs';
import {AuthTokenStorageService} from '../services/auth-token-storage.service';
import {AuthService} from '@core/auth/auth.service';
import {PaywallService, paywallReasonOf} from '@core/services/paywall.service';
import {ENV} from '@core/tokens/environment.token';
import {EnvironmentInterface} from '@core/interfaces/environment.interface';

export const authInterceptor: HttpInterceptorFn = (req: HttpRequest<unknown>, next: HttpHandlerFn) => {
  const api = new URL(inject<EnvironmentInterface>(ENV).server_url, document.baseURI);
  const target = new URL(req.url, document.baseURI);
  const apiPath = api.pathname.replace(/\/+$/, '');
  const authPath = `${apiPath}/auth`;
  const ownApi = target.origin === api.origin && (target.pathname === apiPath || target.pathname.startsWith(`${apiPath}/`));
  if (!ownApi || target.pathname === authPath || target.pathname.startsWith(`${authPath}/`)) return next(req);

  const tokenStorage = inject(AuthTokenStorageService);
  const authService = inject(AuthService);
  const paywall = inject(PaywallService);
  const router = inject(Router);

  const token = tokenStorage.getToken('access_token');
  const version = authService.sessionVersion();
  const authorized = token
    ? req.clone({setHeaders: {Authorization: `Bearer ${token}`}})
    : req;

  return next(authorized).pipe(
    catchError((err: HttpErrorResponse) => {
      // Протух access-токен → один общий refresh (httpOnly-cookie) и повтор запроса.
      if (err.status === 401 && version === authService.sessionVersion()) {
        return authService.refreshAccessToken().pipe(
          catchError(refreshErr => {
            if (version === authService.sessionVersion() || !tokenStorage.getToken('access_token')) {
              router.navigate(['/auth/login']);
            }
            return throwError(() => refreshErr);
          }),
          switchMap(res => next(req.clone({setHeaders: {Authorization: `Bearer ${res.accessToken}`}}))),
        );
      }
      return throwError(() => err);
    }),
    catchError((err: HttpErrorResponse) => {
      const reason = paywallReasonOf(err);
      if (reason) {
        paywall.open(reason);
      }

      return throwError(() => err);
    }),
  );
};
