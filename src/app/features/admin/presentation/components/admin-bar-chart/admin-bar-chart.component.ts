import {DatePipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, input, signal} from '@angular/core';

export interface BarPoint {
  date: string;
  value: number;
}

/** Single-series daily bar chart with a hover tooltip and a screen-reader table. */
@Component({
  selector: 'hg-admin-bar-chart',
  imports: [DatePipe],
  templateUrl: './admin-bar-chart.component.html',
  styleUrl: './admin-bar-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminBarChartComponent {
  readonly title = input.required<string>();
  readonly valueLabel = input.required<string>();
  readonly points = input.required<BarPoint[]>();
  /** off for non-additive series (e.g. daily active users), where a 30-day sum means nothing */
  readonly showTotal = input(true);

  readonly hovered = signal<number | null>(null);
  readonly max = computed(() => Math.max(1, ...this.points().map(point => point.value)));
  readonly total = computed(() => this.points().reduce((sum, point) => sum + point.value, 0));
  readonly hoveredPoint = computed(() => {
    const index = this.hovered();
    return index === null ? null : this.points()[index] ?? null;
  });

  heightPercent(value: number): number {
    return (value / this.max()) * 100;
  }
}
