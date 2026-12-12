import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {RouterLink} from '@angular/router';
import {ReviewFacade} from '@features/vocabulary/application/facades/review.facade';

@Component({
  selector: 'hg-review-hub-page',
  imports: [RouterLink, TranslatePipe],
  template: `
    <div class="wrap hubbox">
      <h2 class="pagettl">{{ 'vocabulary.hub.title' | translate }}</h2>
      @if (facade.summary(); as summary) {
        <p class="pagesub">
          @if (summary.dueCount > 0) {
            {{ 'vocabulary.hub.due' | translate:{count: summary.dueCount} }}
          } @else {
            {{ 'vocabulary.hub.empty' | translate }}
          }
        </p>
      } @else {
        <p class="pagesub">{{ 'vocabulary.hub.choose' | translate }}</p>
      }

      <div class="dojo">
        <a class="panel dtile" routerLink="/review/flashcards">
          <div class="ghost kr">뒤</div>
          <div class="ic c-b"><i class="pi pi-clone" aria-hidden="true"></i></div>
          <h3>{{ 'vocabulary.hub.cardsTitle' | translate }}</h3>
          <p>{{ 'vocabulary.hub.cardsDescription' | translate }}</p>
          <span class="pill p-b cnt">{{ 'vocabulary.hub.cardsWaiting' | translate:{count: facade.summary()?.dueCount ?? '…'} }}</span>
        </a>
        <a class="panel dtile" routerLink="/review/games">
          <div class="ghost kr">놀</div>
          <div class="ic c-y"><i class="pi pi-th-large" aria-hidden="true"></i></div>
          <h3>{{ 'vocabulary.hub.gamesTitle' | translate }}</h3>
          <p>{{ 'vocabulary.hub.gamesDescription' | translate }}</p>
          <span class="pill p-y cnt">{{ 'vocabulary.hub.goal' | translate }}</span>
        </a>
        <a class="panel dtile" routerLink="/review/flashcards" [queryParams]="{quick: 1}">
          <div class="ghost kr">빠</div>
          <div class="ic c-j"><i class="pi pi-bolt" aria-hidden="true"></i></div>
          <h3>{{ 'vocabulary.hub.quickTitle' | translate }}</h3>
          <p>{{ 'vocabulary.hub.quickDescription' | translate }}</p>
          <span class="pill p-j cnt">{{ 'vocabulary.hub.duration' | translate }}</span>
        </a>
        <a class="panel dtile" routerLink="/review/flashcards" [queryParams]="{difficult: 1}">
          <div class="ghost kr">어</div>
          <div class="ic c-r"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i></div>
          <h3>{{ 'vocabulary.hub.hardTitle' | translate }}</h3>
          <p>{{ 'vocabulary.hub.hardDescription' | translate }}</p>
          <span class="pill p-r cnt">{{ 'vocabulary.hub.hardWaiting' | translate:{count: facade.summary()?.difficultCount ?? '…'} }}</span>
        </a>
      </div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .hubbox { max-width: 820px; }
    .y { color: var(--hg-reward); }

    .dojo { display: grid; grid-template-columns: 1fr 1fr; gap: var(--hg-space-5); }

    .dtile {
      padding: 30px;
      cursor: pointer;
      transition: transform var(--hg-motion-nav), border-color var(--hg-motion-nav);
      text-decoration: none;
      color: var(--hg-text);

      &:hover { transform: translateY(-4px); border-color: var(--hg-route); }

      .ghost { right: -16px; bottom: -40px; font-size: 9.375rem; }

      .ic {
        width: 52px;
        height: 52px;
        border-radius: var(--hg-radius-block);
        display: grid;
        place-items: center;
        font-size: 1.5625rem;
        margin-bottom: var(--hg-space-5);

        &.c-b { background: var(--hg-route-soft); }
        &.c-y { background: var(--hg-reward-soft); }
        &.c-j { background: var(--hg-success-soft); }
        &.c-r { background: var(--hg-danger-soft); }
      }

      h3 { font-size: 1.125rem; font-weight: 600; margin-bottom: 8px; }
      p { font-size: 0.84375rem; color: var(--hg-text-muted); line-height: 1.55; }
      .cnt { margin-top: var(--hg-space-4); }
    }

    @media (max-width: 880px) {
      .dojo { grid-template-columns: 1fr; }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewHubPageComponent {
  readonly facade = inject(ReviewFacade);

  constructor() {
    this.facade.loadSummary();
  }
}
