import {ButtonComponent, SegmentedControlComponent} from 'springest';
import {ChangeDetectionStrategy, Component, OnInit, computed, inject, input} from '@angular/core';
import {Router, RouterLink} from '@angular/router';
import {StoryFacade, StoryMode} from '@features/learning/application/facades/story.facade';
import {StoryLine} from '@features/learning/domain/entities/story.entity';
import {WordAdditionFacade} from '@features/vocabulary/public-api';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {Mascot3dComponent, MascotAnimation} from '@shared/components/hg/mascot3d/mascot3d.component';

@Component({
  selector: 'hg-story-page',
  imports: [RouterLink, ButtonComponent, SegmentedControlComponent, TranslatePipe, Mascot3dComponent],
  templateUrl: './story-page.component.html',
  styleUrl: './story-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoryPageComponent implements OnInit {
  readonly id = input.required<string>();

  readonly facade = inject(StoryFacade);
  readonly vocabulary = inject(WordAdditionFacade);
  private readonly translate = inject(TranslateService);
  private router = inject(Router);

  readonly modeOptions = computed(() => {
    const story = this.facade.story();
    return [
      ...(this.facade.hasVideo() ? [{value: StoryMode.WATCH, label: '▶ ' + this.translate.instant('learning.story.watch')}] : []),
      {value: StoryMode.READ, label: this.translate.instant('learning.story.read')},
      ...((story?.clip?.audioUrl || this.facade.hasVideo())
        ? [{value: StoryMode.LISTEN, label: this.translate.instant('learning.story.listen')}]
        : []),
    ];
  });

  /** Один доступный режим выбирать не из чего. */
  readonly hasModeChoice = computed(() => this.modeOptions().length > 1);

  readonly loopyAnimation = computed<MascotAnimation>(() => {
    if (this.facade.completed()) return 'celebrate';
    if (this.facade.completionError()) return 'sad';
    return this.facade.mode() === StoryMode.LISTEN ? 'listen' : 'read';
  });

  readonly isWatchMode = computed(() => this.facade.mode() === StoryMode.WATCH);
  readonly isListenMode = computed(() => this.facade.mode() === StoryMode.LISTEN);
  readonly completeLabel = computed(() =>
    this.facade.completionError() ? 'learning.story.retrySaving' : 'learning.story.complete');

  retryOrAddLabel(wordId: string): string {
    return this.vocabulary.isFailed(wordId) ? 'common.retry' : 'learning.story.addToVocabulary';
  }

  ngOnInit(): void {
    this.facade.load(this.id());
  }

  setMode(value: unknown): void {
    if (Object.values<unknown>(StoryMode).includes(value)) this.facade.mode.set(value as StoryMode);
  }

  /** Реплики второго собеседника сдвинуты вправо, как в переписке. */
  isReply(line: StoryLine): boolean {
    return line.speaker !== this.facade.story()?.lines[0]?.speaker;
  }

  toggleLine(line: StoryLine): void {
    this.facade.toggleLine(line);
  }

  onTime(event: Event): void {
    this.facade.onTime((event.target as HTMLMediaElement).currentTime);
  }

  addWord(wordId: string): void {
    this.vocabulary.addWordToVocabulary(wordId);
  }

  complete(): void {
    this.facade.complete(this.id());
  }

  back(): void {
    this.router.navigate(['/learn']);
  }
}
