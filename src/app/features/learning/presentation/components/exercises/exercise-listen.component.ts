import {ButtonComponent} from 'springest';
import {ChangeDetectionStrategy, Component, afterNextRender, computed, inject, input, output, signal} from '@angular/core';
import {KoreanTtsService} from '@core/services/korean-tts.service';
import {LearnerPrefsService} from '@core/services/learner-prefs.service';
import {HgAudioButtonComponent} from '@shared/components/hg';
import {shuffle} from '@shared/utils/shuffle';
import {ChoiceOption, ListenChoicePayload} from '@features/learning/domain/entities/exercise.entity';
import {Feedback, gradeChoice} from '@features/learning/domain/services/exercise-grading';
import {TranslatePipe} from '@ngx-translate/core';

@Component({
  selector: 'hg-exercise-listen',
  imports: [ButtonComponent, HgAudioButtonComponent, TranslatePipe],
  template: `
    <div class="stage">
      <div class="q-kind">{{ 'learning.exercise.listenChoose' | translate }}</div>
      <div class="q-word">
        <hg-audio-button [text]="payload().text ?? ''" [audioUrl]="payload().audioUrl" size="lg"/>
        <div class="r">{{ 'learning.exercise.listenAgain' | translate }}</div>
      </div>
      <ng-content/>
    </div>
    <div class="opts">
      @for (option of options(); track option.text) {
        <app-button class="hg-native-host" [styleClass]="'hg-native-button opt' + (answered() && option.correct ? ' pick' : '') + (answered() && picked() === option && !option.correct ? ' wrong' : '')" type="button"

                [disabled]="answered()"
                (click)="pick(option)" [aria]="{'aria-pressed': (picked() === option)}">
          @if (option.icon) {
            <span class="oi">{{ option.icon }}</span>
          }
          {{ option.text }}
        </app-button>
      }
    </div>
  `,
  styleUrl: './exercise-shared.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExerciseListenComponent {
  readonly payload = input.required<ListenChoicePayload>();
  readonly result = output<Feedback>();

  private tts = inject(KoreanTtsService);
  private learnerPrefs = inject(LearnerPrefsService);

  readonly options = computed(() => shuffle(this.payload().options));
  readonly picked = signal<ChoiceOption | null>(null);
  readonly answered = signal(false);

  constructor() {
    // Без автовоспроизведения фразу запускает большая кнопка звука над вариантами.
    afterNextRender(() => {
      if (this.learnerPrefs.autoplayAudio()) this.tts.speak(this.payload().text ?? '', this.payload().audioUrl);
    });
  }

  pick(option: ChoiceOption): void {
    if (this.answered()) return;
    this.picked.set(option);
    this.answered.set(true);
    this.result.emit(gradeChoice(option, this.payload().options));
  }
}
