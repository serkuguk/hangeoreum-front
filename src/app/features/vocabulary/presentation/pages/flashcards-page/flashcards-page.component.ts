import {ButtonComponent} from 'springest';
import {ChangeDetectionStrategy, Component, HostListener, OnInit, computed, effect, inject, input, signal, untracked} from '@angular/core';
import {Router, RouterLink} from '@angular/router';
import {HgAudioButtonComponent, HgSessionResultCardComponent, HgSessionStat, HgVoiceRecorderComponent} from '@shared/components/hg';
import {ReviewFacade} from '@features/vocabulary/application/facades/review.facade';
import {SrsQuality} from '@features/vocabulary/domain/entities/user-word.entity';
import {FinishResult} from '@features/vocabulary/domain/repositories/vocabulary.repository';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {KoreanTtsService} from '@core/services/korean-tts.service';
import {LearnerPrefsService} from '@core/services/learner-prefs.service';

@Component({
  selector: 'hg-flashcards-page',
  imports: [RouterLink, HgAudioButtonComponent, HgVoiceRecorderComponent, ButtonComponent, HgSessionResultCardComponent, TranslatePipe],
  templateUrl: './flashcards-page.component.html',
  styleUrl: './flashcards-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FlashcardsPageComponent implements OnInit {
  // query params: quick=1 → лимит 10, difficult=1 → только сложные, deck=<id> → только слова колоды
  readonly quick = input<string | undefined>();
  readonly difficult = input<string | undefined>();
  readonly deck = input<string | undefined>();

  readonly facade = inject(ReviewFacade);
  private router = inject(Router);
  private translate = inject(TranslateService);
  private tts = inject(KoreanTtsService);
  private learnerPrefs = inject(LearnerPrefsService);

  readonly showRomanization = this.learnerPrefs.showRomanization;
  readonly isFlipped = signal(false);

  constructor() {
    // «Автозвук в карточках»: слово звучит, как только появляется новая карточка (смена настройки не перезапускает звук).
    effect(() => {
      const card = this.facade.current();
      if (card && untracked(this.learnerPrefs.soundEnabled)) {
        this.tts.speak(card.word.hangul, card.word.audioUrl);
      }
    });
  }
  readonly counterLabel = computed(() => `${this.facade.index() + 1} / ${this.facade.total()}`);
  readonly progressPercent = computed(() => (this.facade.index() / this.facade.total()) * 100);

  private readonly plurals = new Intl.PluralRules('ru');

  updatedKey(count: number): string {
    return `vocabulary.flashcards.updatedForms.${this.plurals.select(count)}`;
  }

  ratingClass(rating: {cls: string}): string {
    return `hg-native-button ${rating.cls}`;
  }

  ratingAria(rating: {label: string; quality: SrsQuality}): string {
    return `${rating.label}: ${this.facade.intervalLabel(rating.quality)}`;
  }

  readonly accuracy = computed(() => {
    const answered = this.facade.index();
    return answered === 0 ? 100 : Math.round(this.facade.correctCount() / answered * 100);
  });

  readonly ratings: {quality: SrsQuality; label: string; cls: string}[] = [
    {quality: 1, label: this.translate.instant('vocabulary.ratings.again'), cls: 'again'},
    {quality: 3, label: this.translate.instant('vocabulary.ratings.hard'), cls: 'hard'},
    {quality: 4, label: this.translate.instant('vocabulary.ratings.good'), cls: 'good'},
    {quality: 5, label: this.translate.instant('vocabulary.ratings.easy'), cls: 'easy'},
  ];

  ngOnInit(): void {
    this.facade.start('FLASHCARDS', {
      limit: this.quick() ? 10 : undefined,
      difficultOnly: !!this.difficult(),
      deckId: this.deck(),
    });
  }

  flip(): void {
    this.isFlipped.update(v => !v);
  }

  rate(quality: SrsQuality): void {
    this.isFlipped.set(false);
    this.facade.rate(quality);
  }

  again(): void {
    this.router.navigate(['/review']);
  }

  resultStats(result: FinishResult): readonly HgSessionStat[] {
    return [
      {label: this.translate.instant('vocabulary.stats.reviewed'), value: result.total, tone: 'info'},
      {label: this.translate.instant('vocabulary.stats.remembered'), value: result.correct, tone: 'success'},
      {label: this.translate.instant('vocabulary.stats.difficult'), value: this.facade.hardWords().length, tone: 'danger'},
      {label: 'XP', value: `+${result.xp}`, tone: 'reward'},
    ];
  }

  @HostListener('window:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if (this.facade.current() && this.isFlipped() && ['1', '2', '3', '4'].includes(event.key)) {
      this.rate(this.ratings[+event.key - 1].quality);
    }
  }
}
