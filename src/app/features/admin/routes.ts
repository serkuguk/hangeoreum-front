import {Routes} from '@angular/router';
import {adminOnlyGuard} from '@core/auth/auth.guard';
import {AdminApi} from './infrastructure/admin.api';
import {AdminLayoutComponent} from './presentation/layout/admin-layout.component';

export const adminRoutes: Routes = [
  {
    path: '',
    component: AdminLayoutComponent,
    providers: [AdminApi],
    children: [
      {
        path: '',
        pathMatch: 'full',
        canActivate: [adminOnlyGuard],
        loadComponent: () => import('./presentation/pages/admin-metrics-page/admin-metrics-page.component')
          .then(c => c.AdminMetricsPageComponent),
      },
      {
        path: 'words',
        loadComponent: () => import('./presentation/pages/admin-words-page/admin-words-page.component')
          .then(c => c.AdminWordsPageComponent),
      },
      {
        path: 'topics',
        loadComponent: () => import('./presentation/pages/admin-topics-page/admin-topics-page.component')
          .then(c => c.AdminTopicsPageComponent),
      },
      {
        path: 'course',
        loadComponent: () => import('./presentation/pages/admin-course-page/admin-course-page.component')
          .then(c => c.AdminCoursePageComponent),
      },
      {
        path: 'course/lessons/:id',
        loadComponent: () => import('./presentation/pages/admin-lesson-builder-page/admin-lesson-builder-page.component')
          .then(c => c.AdminLessonBuilderPageComponent),
      },
      {
        path: 'alphabet',
        loadComponent: () => import('./presentation/pages/admin-alphabet-page/admin-alphabet-page.component')
          .then(c => c.AdminAlphabetPageComponent),
      },
      {
        path: 'grammar',
        loadComponent: () => import('./presentation/pages/admin-grammar-page/admin-grammar-page.component')
          .then(c => c.AdminGrammarPageComponent),
      },
      {
        path: 'media',
        loadComponent: () => import('./presentation/pages/admin-media-page/admin-media-page.component')
          .then(c => c.AdminMediaPageComponent),
      },
      {
        path: 'users/:id/monitoring',
        canActivate: [adminOnlyGuard],
        loadComponent: () => import('./presentation/pages/admin-user-monitoring-page/admin-user-monitoring-page.component')
          .then(c => c.AdminUserMonitoringPageComponent),
      },
      {
        path: 'users',
        canActivate: [adminOnlyGuard],
        loadComponent: () => import('./presentation/pages/admin-users-page/admin-users-page.component')
          .then(c => c.AdminUsersPageComponent),
      },
      {
        path: 'reports',
        loadComponent: () => import('./presentation/pages/admin-reports-page/admin-reports-page.component')
          .then(c => c.AdminReportsPageComponent),
      },
      {
        path: 'notifications',
        canActivate: [adminOnlyGuard],
        loadComponent: () => import('./presentation/pages/admin-notifications-page/admin-notifications-page.component')
          .then(c => c.AdminNotificationsPageComponent),
      },
      {
        path: 'audit',
        canActivate: [adminOnlyGuard],
        loadComponent: () => import('./presentation/pages/admin-audit-page/admin-audit-page.component')
          .then(c => c.AdminAuditPageComponent),
      },
    ],
  },
];
