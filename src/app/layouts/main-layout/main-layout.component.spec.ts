import {signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {provideRouter, Router} from '@angular/router';
import {AuthFacade} from '@features/identity/application/facades/auth.facade';
import {MainLayoutComponent} from './main-layout.component';

describe('MainLayoutComponent sidebar items', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('marks the active mobile section on nested routes and keeps account actions available', async () => {
    TestBed.configureTestingModule({providers: [
      provideRouter([{path: 'learn/alphabet', children: []}]),
      {provide: AuthFacade, useValue: {user: signal(null)}},
    ]});
    const fixture = TestBed.createComponent(MainLayoutComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/learn/alphabet');
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;
    const links = Array.from(host.querySelectorAll<HTMLAnchorElement>('.mobile-nav a'));
    expect(links.map(link => link.getAttribute('href'))).toEqual(fixture.componentInstance.nav.map(item => item.link));
    expect(links.map(link => link.textContent?.trim())).toEqual(['Главная', 'Курс', 'Повторение', 'Видео', 'Словарь']);
    expect(links.filter(link => link.ariaCurrent === 'page')).toEqual([links[1]]);
    host.querySelector<HTMLButtonElement>('.userbtn')!.click();
    await fixture.whenStable();
    expect(Array.from(host.querySelectorAll('.usermenu a'), link => link.getAttribute('href')))
      .toEqual(['/profile', '/settings', '/billing']);
  });

  it('passes translated navigation items and preserves admin access for ADMIN and EDITOR', () => {
    const user = signal({role: 'USER', name: 'Sergio'});
    TestBed.configureTestingModule({providers: [{provide: AuthFacade, useValue: {user}}]});
    const component = TestBed.runInInjectionContext(() => new MainLayoutComponent());
    expect(component.sidebarItems().map(item => item.link)).toEqual(['/dashboard', '/learn', '/review', '/immerse', '/vocabulary']);
    expect(component.sidebarItems().map(item => item.label)).toEqual(['Сегодня', 'Курс', 'Повторить', 'Погружение', 'Словарь']);
    expect(component.canAccessAdmin()).toBe(false);
    user.set({role: 'EDITOR', name: 'Sergio'}); expect(component.canAccessAdmin()).toBe(true);
    user.set({role: 'ADMIN', name: 'Sergio'}); expect(component.canAccessAdmin()).toBe(true);
  });
});
