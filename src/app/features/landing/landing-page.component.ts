import {ChangeDetectionStrategy, Component, computed, signal} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslatePipe} from '@ngx-translate/core';
import {ButtonComponent} from 'springest';
import {HgAudioButtonComponent} from '@shared/components/hg/hg-audio-button.component';

interface DemoOption {
  readonly label: string;
  readonly correct: boolean;
}

// ponytail: статичная страница — одна, без domain-слоя и дробления на hero/feature-grid/…
@Component({
  selector: 'hg-landing-page',
  imports: [RouterLink, TranslatePipe, HgAudioButtonComponent, ButtonComponent],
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

  readonly steps = [
    {glyph: '문', title: 'landing.steps.understanding.title', text: 'landing.steps.understanding.text'},
    {glyph: '놀', title: 'landing.steps.practice.title', text: 'landing.steps.practice.text'},
    {glyph: '말', title: 'landing.steps.speech.title', text: 'landing.steps.speech.text'},
  ];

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
