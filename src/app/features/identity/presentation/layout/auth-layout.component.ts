import {ChangeDetectionStrategy, Component, ElementRef, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {ActivatedRoute, NavigationEnd, Router, RouterOutlet} from '@angular/router';
import {filter, map, startWith} from 'rxjs/operators';

/** Split-layout auth-экранов: слева бренд-панель (контент зависит от страницы), справа форма. */
@Component({
  selector: 'hg-auth-layout',
  imports: [RouterOutlet],
  template: `
    <div class="auth">
      <div class="brand">
        @if (page() === 'register') {
          <div class="ghost kr">길</div>
          <div class="mark">한</div>
          <h2>Начни свой<br><span class="serif">한걸음</span> сегодня.</h2>
          <p>Бесплатно. Учи слова, проходи уроки, следи за прогрессом и не теряй серию.</p>
          <div class="quote kr">시작이 반이다<small>Начало — половина дела</small></div>
        } @else {
          <div class="ghost kr">한</div>
          <div class="mark">한</div>
          <h2>С возвращением.<br>Продолжим путь.</h2>
          <p>Один урок сегодня — и ты ещё ближе к свободному корейскому.</p>
          <div class="quote kr">천 리 길도 한 걸음부터<small>Дорога в тысячу ли начинается с одного шага</small></div>
        }
      </div>
      <div class="formside">
        <router-outlet (activate)="focusHeading()"/>
      </div>
    </div>
  `,
  styles: `
    .auth {
      display: grid;
      grid-template-columns: 1fr 1fr;
      min-height: 100dvh;
    }

    .brand {
      position: relative;
      overflow: hidden;
      background: url('/assets/img/fondo.webp') center / cover no-repeat;
      color: var(--hg-on-route);
      display: flex;
      flex-direction: column;
      justify-content: flex-end; /* текст на воде, не перекрывает пейзаж */
      padding: 60px 60px 48px;
      text-shadow: 0 1px 12px rgba(0, 0, 0, .35);

      .ghost { right: -40px; bottom: -80px; font-size: 21.25rem; color: currentColor; opacity: .07; }

      .serif { font-family: 'Gowun Batang', var(--hg-font-kr); font-weight: 400; }

      .mark {
        width: 48px;
        height: 48px;
        border-radius: 14px;
        background: rgba(255, 255, 255, .16);
        backdrop-filter: blur(4px);
        display: grid;
        place-items: center;
        font-family: 'Gowun Batang', var(--hg-font-kr);
        font-size: 1.5rem;
        margin-bottom: 24px;
      }

      h2 { font-size: var(--hg-fs-3xl); font-weight: 600; line-height: 1.2; margin-bottom: 16px; }
      p { font-size: 0.9375rem; opacity: .85; max-width: 340px; line-height: 1.6; }

      .quote {
        margin-top: 32px;
        font-family: 'Gowun Batang', var(--hg-font-kr);
        font-weight: 400;
        font-size: 1.625rem;
        letter-spacing: .08em;

        small { display: block; font-family: var(--hg-font-ui); font-size: 0.875rem; opacity: .8; margin-top: 6px; }
      }
    }

    .formside {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 40px;
    }

    @media (max-width: 860px) {
      .auth { grid-template-columns: 1fr; }
      .brand { display: none; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthLayoutComponent {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly page = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      startWith(null),
      map(() => this.route.firstChild?.snapshot?.url?.[0]?.path ?? 'login'),
    ),
    {initialValue: 'login'},
  );

  focusHeading(): void {
    queueMicrotask(() => {
      const heading = this.element.nativeElement.querySelector<HTMLElement>('.formside h1');
      if (!heading) return;
      heading.tabIndex = -1;
      heading.focus();
    });
  }
}
