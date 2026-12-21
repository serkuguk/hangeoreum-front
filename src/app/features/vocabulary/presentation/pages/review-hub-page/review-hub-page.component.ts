import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {RouterLink} from '@angular/router';
import {ReviewFacade} from '@features/vocabulary/application/facades/review.facade';
import {Mascot3dComponent} from '@shared/components/hg/mascot3d/mascot3d.component';

@Component({
  selector: 'hg-review-hub-page',
  imports: [RouterLink, TranslatePipe, Mascot3dComponent],
  templateUrl: './review-hub-page.component.html',
  styleUrl: './review-hub-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewHubPageComponent {
  readonly facade = inject(ReviewFacade);
  private readonly plurals = new Intl.PluralRules('ru');

  readonly dueCount = computed(() => this.facade.summary()?.dueCount ?? 0);
  readonly difficultCount = computed(() => this.facade.summary()?.difficultCount ?? 0);
  /** Сводка пришла и повторять нечего: предлагаем урок вместо пустой сессии. */
  readonly allDone = computed(() => this.facade.summary()?.dueCount === 0);
  readonly dueKey = computed(() => `vocabulary.hub.dueForms.${this.plurals.select(this.dueCount())}`);
  readonly difficultKey = computed(() => `vocabulary.hub.hardForms.${this.plurals.select(this.difficultCount())}`);
  readonly mascotAnimation = computed(() => this.allDone() ? 'happy' : 'read');

  constructor() {
    this.facade.loadSummary();
  }
}
