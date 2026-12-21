import {ChangeDetectionStrategy, Component, input} from '@angular/core';
import {Mascot3dComponent} from './mascot3d/mascot3d.component';

let nextId = 0;

export type HgSessionStatTone = 'default' | 'reward' | 'success' | 'danger' | 'info';

export interface HgSessionStat {
  label: string;
  value: string | number;
  tone?: HgSessionStatTone;
}

@Component({
  selector: 'hg-session-result-card',
  imports: [Mascot3dComponent],
  templateUrl: './hg-session-result-card.component.html',
  styleUrl: './hg-session-result-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HgSessionResultCardComponent {
  readonly eyebrow = input('');
  readonly koreanTitle = input('');
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly stats = input.required<readonly HgSessionStat[]>();
  readonly headingId = `hg-session-result-${++nextId}`;
}
