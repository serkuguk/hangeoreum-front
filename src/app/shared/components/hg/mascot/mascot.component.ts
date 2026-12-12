import {ChangeDetectionStrategy, Component, booleanAttribute, input} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';

/** Маскот «걸음이» — тигрёнок в обанссэк-палитре. */
@Component({
  selector: 'hg-mascot',
  imports: [TranslatePipe],
  templateUrl: './mascot.component.html',
  styleUrl: './mascot.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MascotComponent {
  /** Реплика в облачке; пустая строка прячет облачко */
  readonly speech = input('화이팅!');
  readonly size = input(216);
  readonly imageSrc = input('assets/images/tiger-welcome.webp');
  /** Показывать подиум-плиту под маскотом */
  readonly pedestal = input(true, {transform: booleanAttribute});
}
