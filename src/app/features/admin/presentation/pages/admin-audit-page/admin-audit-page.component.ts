import {DatePipe} from '@angular/common';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {PaginationComponent} from 'springest';
import {ADMIN_PAGE_SIZE, AdminApi, AdminAuditEntry} from '@features/admin/infrastructure/admin.api';

const API_PREFIX = '/api/v1/admin';
const HTTP_OK_LIMIT = 400;

@Component({
  selector: 'hg-admin-audit-page',
  imports: [TranslatePipe, DatePipe, PaginationComponent],
  templateUrl: './admin-audit-page.component.html',
  styleUrls: ['../_admin.scss', './admin-audit-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditPageComponent {
  private api = inject(AdminApi);
  private translate = inject(TranslateService);

  readonly pageSize = ADMIN_PAGE_SIZE;
  readonly page = signal(0);
  readonly total = signal(0);
  readonly error = signal<string | null>(null);
  private readonly raw = signal<AdminAuditEntry[]>([]);
  readonly entries = computed(() => this.raw().map(entry => ({
    ...entry,
    target: entry.path.startsWith(API_PREFIX) ? entry.path.slice(API_PREFIX.length) : entry.path,
    failed: entry.status >= HTTP_OK_LIMIT,
  })));
  readonly totalPages = computed(() => Math.ceil(this.total() / this.pageSize));

  constructor() {
    this.load();
  }

  load(): void {
    this.api.audit(this.page()).subscribe({
      next: result => {
        this.raw.set(result.content);
        this.total.set(result.totalElements);
        this.error.set(null);
      },
      error: () => this.error.set(this.translate.instant('admin.audit.loadError')),
    });
  }

  goToPage(page: number): void {
    this.page.set(page);
    this.load();
  }
}
