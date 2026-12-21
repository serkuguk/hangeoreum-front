import {ChangeDetectionStrategy, Component, computed, signal} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonComponent} from 'springest';
import {HgAudioButtonComponent} from '@shared/components/hg/hg-audio-button.component';
import {Mascot3dComponent, MascotAnimation} from '@shared/components/hg/mascot3d/mascot3d.component';

interface DemoOption {
  readonly label: string;
  readonly correct: boolean;
}

// ponytail: статичная страница — одна, без domain-слоя и дробления на hero/feature-grid/…
@Component({
  selector: 'hg-landing-page',
  imports: [RouterLink, TranslatePipe, HgAudioButtonComponent, Mascot3dComponent, ButtonComponent],
  templateUrl: './landing-page.component.html',
  styleUrl: './landing-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LandingPageComponent {
  // Один настоящий вопрос урока до регистрации: слово, звук, выбор перевода.
  readonly demoWord = '안녕하세요';
  readonly demoRoman = 'annyeonghaseyo';
  readonly demoOptions: readonly DemoOption[] = [
    {label: 'landing.demo.options.thanks', correct: false},
    {label: 'landing.demo.options.hello', correct: true},
    {label: 'landing.demo.options.bye', correct: false},
  ];

  readonly picked = signal<DemoOption | null>(null);
  readonly answered = computed(() => this.picked() !== null);
  readonly answeredRight = computed(() => this.picked()?.correct === true);

  /** Тигр ждёт ответа, радуется верному и сочувствует ошибке. */
  readonly demoMascot = computed<MascotAnimation>(() => {
    if (!this.answered()) return 'wave';
    return this.answeredRight() ? 'celebrate' : 'sad';
  });

  // Материал сцен «Как проходит урок» — те же слова и фразы, что в первых главах курса.
  readonly grammarPhrase = {topic: '저', particle: '는', rest: '학생이에요.'};
  readonly practiceCards = [
    {hangul: '커피', translation: 'landing.steps.practice.cards.coffee'},
    {hangul: '물', translation: 'landing.steps.practice.cards.water'},
    {hangul: '책', translation: 'landing.steps.practice.cards.book'},
  ];
  readonly dialog = {question: '뭐 드릴까요?', answer: '커피 주세요.'};

  readonly year = new Date().getFullYear();

  // Правильный вариант подсвечивается после любого ответа, выбранный неверный — отдельно.
  readonly demoViews = computed(() => this.demoOptions.map(option => {
    const isRight = this.answered() && option.correct;
    const isWrong = this.picked() === option && !option.correct;
    return {
      option,
      styleClass: ['hg-native-button demo__option', isRight && 'is-right', isWrong && 'is-wrong'].filter(Boolean).join(' '),
    };
  }));

  pick(option: DemoOption): void {
    if (!this.answered()) {
      this.picked.set(option);
    }
  }
}
