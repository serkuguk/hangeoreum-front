import {ButtonComponent} from 'springest';
import {ChangeDetectionStrategy, Component, computed, effect, inject} from '@angular/core';
import {CdkDragDrop, DragDropModule} from '@angular/cdk/drag-drop';
import {RouterLink} from '@angular/router';
import {KoreanTtsService} from '@core/services/korean-tts.service';
import {HgAudioButtonComponent, HgSessionResultCardComponent, HgSessionStat, MascotComponent} from '@shared/components/hg';
import {FinishResult, ReviewMode} from '@features/vocabulary/domain/repositories/vocabulary.repository';
import {AnswerResult, GamePhase, GameMode, GamesFacade, MatchCell, MatchSide} from '@features/vocabulary/application/facades/games.facade';
import {Mascot3dComponent} from '@shared/components/hg/mascot3d/mascot3d.component';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';

@Component({
  selector: 'hg-games-page',
  imports: [RouterLink, DragDropModule, HgAudioButtonComponent, MascotComponent, ButtonComponent, HgSessionResultCardComponent, Mascot3dComponent, TranslatePipe],
  templateUrl: './games-page.component.html',
  styleUrl: './games-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GamesPageComponent {
  readonly facade = inject(GamesFacade);
  readonly gamePhase = GamePhase;
  readonly reviewMode = ReviewMode;
  private tts = inject(KoreanTtsService);
  private translate = inject(TranslateService);
  private lastAutoplayWordId: string | null = null;
  private dragging = false;

  gameAria(game: {title: string; hint: string}): Record<string, string> {
    return {'aria-label': `${game.title}: ${game.hint}`};
  }

  readonly games: {mode: GameMode; glyph: string; title: string; hint: string}[] = [
    {mode: ReviewMode.MATCH, glyph: '짝', title: this.translate.instant('vocabulary.games.match.title'), hint: this.translate.instant('vocabulary.games.match.hint')},
    {mode: ReviewMode.LISTEN, glyph: '귀', title: this.translate.instant('vocabulary.games.listen.title'), hint: this.translate.instant('vocabulary.games.listen.hint')},
    {mode: ReviewMode.SPELL, glyph: '글', title: this.translate.instant('vocabulary.games.spell.title'), hint: this.translate.instant('vocabulary.games.spell.hint')},
  ];

  readonly clock = computed(() => {
    const t = Math.max(0, this.facade.timeLeft());
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  });

  readonly isTimeLow = computed(() => this.facade.timeLeft() < 15);
  readonly isAnswerOk = computed(() => this.facade.lastAnswer() === AnswerResult.OK);
  readonly isAnswerBad = computed(() => this.facade.lastAnswer() === AnswerResult.BAD);
  readonly isAnswered = computed(() => this.facade.lastAnswer() !== null);

  onDragStarted(): void {
    this.dragging = true;
  }

  onDragEnded(): void {
    // the click that closes the drag gesture fires right after dragEnded; clear the flag afterwards
    setTimeout(() => (this.dragging = false));
  }

  onDrop(event: CdkDragDrop<string[]>): void {
    this.facade.moveSyllable(event.previousIndex, event.currentIndex);
  }

  returnSyllable(index: number): void {
    if (!this.dragging) this.facade.returnSyllable(index);
  }

  cellClass(cell: MatchCell): string {
    const f = this.facade;
    return [
      'hg-native-button mcell',
      cell.side === MatchSide.KO && 'kr',
      f.matchHits().has(cell.wordId + cell.side) && 'hit',
      f.matchSelected() === cell && 'sel',
      f.matchMiss() === cell && 'miss',
    ].filter(Boolean).join(' ');
  }

  optionClass(option: string, correctAnswer: string): string {
    const isCorrect = option === correctAnswer;
    return [
      'hg-native-button mcell',
      isCorrect && this.isAnswerOk() && 'hit',
      isCorrect && this.isAnswerBad() && 'miss',
    ].filter(Boolean).join(' ');
  }

  constructor() {
    effect(() => {
      const word = this.facade.currentWord();
      if (this.facade.mode() !== ReviewMode.LISTEN || this.facade.phase() !== GamePhase.PLAYING || !word) {
        this.lastAutoplayWordId = null;
        return;
      }
      if (this.lastAutoplayWordId === word.id) return;
      this.lastAutoplayWordId = word.id;
      this.tts.speak(word.word.hangul, word.word.audioUrl);
    });
  }

  start(mode: GameMode): void {
    this.facade.start(mode);
  }

  resultStats(result: FinishResult | null): readonly HgSessionStat[] {
    return [
      {label: this.translate.instant('vocabulary.games.stats.score'), value: this.facade.score(), tone: 'reward'},
      {label: this.translate.instant('vocabulary.games.stats.words'), value: result?.total ?? '—', tone: 'info'},
      {label: this.translate.instant('vocabulary.games.stats.correct'), value: result?.correct ?? '—', tone: 'success'},
      {label: 'XP', value: result ? `+${result.xp}` : '—', tone: 'danger'},
    ];
  }
}
