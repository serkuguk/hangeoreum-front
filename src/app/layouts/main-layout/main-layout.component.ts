import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {AuthFacade} from '@features/identity/application/facades/auth.facade';
import {PaywallDialogComponent} from '@features/billing/presentation/paywall-dialog/paywall-dialog.component';
import {ButtonComponent} from 'springest';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {UserRole} from '@core/auth/auth.service';
import {HgSidebarComponent} from '@shared/components/sidebar/hg-sidebar.component';

@Component({
  selector: 'hg-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, HgSidebarComponent, PaywallDialogComponent, ButtonComponent, TranslatePipe],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {'(document:keydown.escape)': 'menuOpen.set(false)'},
})
export class MainLayoutComponent {
  readonly facade = inject(AuthFacade);

  readonly menuOpen = signal(false);
  readonly canAccessAdmin = computed(() => {
    const role = this.facade.user()?.role;
    return role === UserRole.Admin || role === UserRole.Editor;
  });
  readonly initial = computed(() => this.facade.user()?.name?.charAt(0)?.toUpperCase() ?? '?');

  readonly nav = [
    {link: '/dashboard', label: 'navigation.dashboard', mobileLabel: 'navigation.home', icon: 'pi-home'},
    {link: '/learn', label: 'navigation.learn', icon: 'pi-map'},
    {link: '/review', label: 'navigation.review', mobileLabel: 'navigation.repetition', icon: 'pi-refresh'},
    {link: '/immerse', label: 'navigation.immerse', mobileLabel: 'navigation.video', icon: 'pi-play-circle'},
    {link: '/vocabulary', label: 'navigation.vocabulary', icon: 'pi-book'},
  ];

  private readonly labels = toSignal(inject(TranslateService).stream(this.nav.map(item => item.label)));
  readonly sidebarItems = computed(() => this.nav.map(item => ({...item, label: this.labels()?.[item.label] ?? item.label})));

  logout(): void {
    this.menuOpen.set(false);
    this.facade.logout();
  }
}
