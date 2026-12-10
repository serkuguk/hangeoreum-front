import {ButtonComponent} from 'springest';
import {ChangeDetectionStrategy, Component, computed, input, output, signal} from '@angular/core';
import {shuffle} from '@shared/utils/shuffle';
import {MatchPairsPayload, MatchSide} from '@features/learning/domain/entities/exercise.entity';
import {Feedback, isMatchingPair, gradeMatch} from '@features/learning/domain/services/exercise-grading';
import {TranslatePipe} from '@ngx-translate/core';

interface MatchCell {
  pairIndex: number;
  side: MatchSide;
  text: string;
}

@Component({
  selector: 'hg-exercise-match',
  imports: [ButtonComponent, TranslatePipe],
  templateUrl: './exercise-match.component.html',
  styleUrls: ['./exercise-match.component.scss', './exercise-shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExerciseMatchComponent {
  readonly payload = input.required<MatchPairsPayload>();
  readonly result = output<Feedback>();
  /** Каждая проверенная пара: true — совпала, false — ошибка (общий итог — в `result`). */
  readonly pairChecked = output<boolean>();

  readonly cells = computed<MatchCell[]>(() => shuffle(
    this.payload().pairs.flatMap((pair, pairIndex): MatchCell[] => [
      {pairIndex, side: MatchSide.Left, text: pair.left},
      {pairIndex, side: MatchSide.Right, text: pair.right},
    ]),
  ));

  readonly selected = signal<MatchCell | null>(null);
  readonly missCells = signal<MatchCell[]>([]);
  private hits = signal<Set<number>>(new Set());
  private mistakes = 0;
  private readonly firstMatches: string[] = [];
  private missedSameSide = false;

  protected readonly cellViews = computed(() => {
    const selection = this.selected();
    const misses = this.missCells();
    return this.cells().map(cell => {
      const selected = selection === cell;
      const disabled = this.isHit(cell);
      const styleClass = [
        'hg-native-button mcell',
        cell.side === MatchSide.Left && 'kr',
        disabled && 'hit',
        selected && 'sel',
        misses.includes(cell) && 'miss',
      ].filter(Boolean).join(' ');
      return {cell, key: cell.side + cell.pairIndex, selected, disabled, styleClass};
    });
  });

  isHit(cell: MatchCell): boolean {
    return this.hits().has(cell.pairIndex);
  }

  pick(cell: MatchCell): void {
    if (this.isHit(cell)) return;
    const selected = this.selected();
    if (!selected) {
      this.selected.set(cell);
      return;
    }
    if (selected === cell) {
      this.selected.set(null);
      return;
    }
    if (selected.side === cell.side) {
      this.missedSameSide = true;
    } else {
      const selectedIsLeft = selected.side === MatchSide.Left;
      const left = selectedIsLeft ? selected : cell;
      const right = selectedIsLeft ? cell : selected;
      this.firstMatches[left.pairIndex] ??= `${right.pairIndex}:${right.text}`;
    }
    if (isMatchingPair(selected, cell)) {
      this.hits.update(set => new Set(set).add(cell.pairIndex));
      this.selected.set(null);
      this.pairChecked.emit(true);
      if (this.hits().size === this.payload().pairs.length) {
        this.result.emit({...gradeMatch(this.mistakes, this.missedSameSide ? [] : this.firstMatches), mistakes: this.mistakes});
      }
    } else {
      this.mistakes++;
      this.missCells.set([selected, cell]);
      this.pairChecked.emit(false);
      this.selected.set(null);
      setTimeout(() => this.missCells.set([]), 600);
    }
  }
}
