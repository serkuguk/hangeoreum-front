import {DatePipe} from '@angular/common';
import {RouterLink} from '@angular/router';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {ButtonComponent, PaginationComponent} from 'springest';
import {ADMIN_PAGE_SIZE, AdminApi, AdminReport, ReportStatus} from '@features/admin/infrastructure/admin.api';

@Component({
  selector: 'hg-admin-reports-page',
  imports: [TranslatePipe, DatePipe, RouterLink, ButtonComponent, PaginationComponent],
  templateUrl: './admin-reports-page.component.html',
  styleUrls: ['../_admin.scss', './admin-reports-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminReportsPageComponent {
  private api = inject(AdminApi);
  private translate = inject(TranslateService);

  readonly statuses = ReportStatus;
  readonly pageSize = ADMIN_PAGE_SIZE;
  readonly status = signal<ReportStatus>(ReportStatus.Open);
  readonly reports = signal<AdminReport[]>([]);
  readonly rows = computed(() => this.reports().map(report => ({
    ...report,
    kindKey: report.exerciseKind ? `admin.builder.kinds.${report.exerciseKind}` : null,
  })));
  readonly total = signal(0);
  readonly page = signal(0);
  readonly error = signal<string | null>(null);
  readonly busyId = signal<string | null>(null);
  readonly totalPages = computed(() => Math.ceil(this.total() / this.pageSize));
  readonly showingOpen = computed(() => this.status() === ReportStatus.Open);
  readonly toggleLabelKey = computed(() => this.showingOpen() ? 'admin.reports.resolve' : 'admin.reports.reopen');

  constructor() {
    this.load();
  }

  load(): void {
    this.api.reports(this.status(), this.page()).subscribe({
      next: result => {
        this.reports.set(result.content);
        this.total.set(result.totalElements);
        this.error.set(null);
      },
      error: () => this.error.set(this.translate.instant('admin.reports.loadError')),
    });
  }

  showStatus(status: ReportStatus): void {
    this.status.set(status);
    this.page.set(0);
    this.load();
  }

  tabClass(status: ReportStatus): string {
    return `hg-button hg-button--sm hg-button--${this.status() === status ? 'primary' : 'ghost'}`;
  }

  goToPage(page: number): void {
    this.page.set(page);
    this.load();
  }

  /** Moves the report to the other tab. */
  toggle(report: AdminReport): void {
    if (this.busyId()) return;
    this.busyId.set(report.id);
    const next = this.showingOpen() ? ReportStatus.Resolved : ReportStatus.Open;
    this.api.setReportStatus(report.id, next).subscribe({
      next: () => {
        this.busyId.set(null);
        this.load();
      },
      error: () => {
        this.busyId.set(null);
        this.error.set(this.translate.instant('admin.reports.saveError'));
      },
    });
  }
}
