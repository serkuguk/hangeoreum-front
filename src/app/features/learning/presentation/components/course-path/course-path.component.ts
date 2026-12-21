import {ButtonComponent} from 'springest';
import {ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, booleanAttribute, computed, effect, inject, input, output, signal} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';
import {ChapterDivider, ChapterState, CourseChapter, CourseNode, CourseNodeState, PlacedNode} from './course-path.model';

/**
 * Геометрия змейки задана долями ширины холста, а не абсолютными x:
 * один и тот же рисунок пути живёт и на дашборде (760px), и на карте курса (880px),
 * и в компактном режиме телефона — страница передаёт [width], компонент считает остальное.
 */
const LANE = [0.237, 0.434, 0.684, 0.789, 0.618, 0.368, 0.224, 0.421, 0.684];
const TOP = 90;
const NODE = 88;
const CURRENT_NODE = 96;
const NODE_COMPACT = 64;
const CURRENT_COMPACT = 72;
const COMPACT_MAX = 660;
/** Narrowest canvas the compact layout still reads on (labels beside 64px nodes). */
const MIN_CANVAS = 240;
/** Место над текущим узлом телефона: там тигр стоит на узле, сбоку ему тесно. */
const COMPACT_TIGER = 66;
/** Сцена для главы, тему которой не узнали по названию. */
const DEFAULT_SCENE = 'assets/illustrations/chapters/road.svg';
const DEAD = new Set<CourseNodeState>([CourseNodeState.LOCKED, CourseNodeState.FINAL]);

@Component({
  selector: 'hg-course-path',
  imports: [ButtonComponent, TranslatePipe],
  templateUrl: './course-path.component.html',
  styleUrl: './course-path.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CoursePathComponent {
  readonly nodes = input.required<CourseNode[]>();
  readonly chapters = input.required<CourseChapter[]>();
  readonly compact = input(false, {transform: booleanAttribute});

  /** Карта курса: главы — иллюстрированные места, на текущем уроке стоит тигр. */
  readonly scenes = input(false, {transform: booleanAttribute});

  /** Желаемая ширина холста: дашборд — 760, карта курса — 880. Реальная не больше контейнера, см. canvasWidth. */
  readonly width = input(760, {transform: (value: number) => Math.max(320, value || 760)});

  /** Width of the host box, measured — the page can't know it (side rail, paddings), so we never guess. */
  private readonly available = signal<number | null>(null);
  private readonly contentHeights = signal<ReadonlyMap<string, number>>(new Map());

  readonly canvasWidth = computed(() => {
    const available = this.available();
    return available ? Math.min(this.width(), Math.max(MIN_CANVAS, available)) : this.width();
  });

  constructor() {
    if (typeof ResizeObserver === 'undefined') return;
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const injector = inject(Injector);
    const observer = new ResizeObserver(entries => {
      const heights = new Map(this.contentHeights());
      let changed = false;
      for (const entry of entries) {
        if (entry.target === host) {
          this.available.set(Math.floor(entry.contentRect.width));
          continue;
        }
        const key = entry.target.getAttribute('data-layout');
        const height = Math.ceil(entry.target.getBoundingClientRect().height);
        if (key && heights.get(key) !== height) {
          heights.set(key, height);
          changed = true;
        }
      }
      if (changed) this.contentHeights.set(heights);
    });
    effect(() => {
      this.nodes();
      this.chapters();
      afterNextRender(() => {
        observer.disconnect();
        observer.observe(host);
        host.querySelectorAll('[data-layout]').forEach(element => observer.observe(element));
      }, {injector});
    });
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }
  /** Вертикальный шаг между узлами. */
  readonly step = input(160);
  /** Дополнительный отбив на границе глав — чтобы разделитель не наезжал на подписи. */
  readonly chapterGap = input(76);
  /** Короткий сплошной отрезок сверху: путь «выходит» из блока над картой (алфавит). */
  readonly startStub = input(false, {transform: booleanAttribute});

  readonly nodeSelected = output<CourseNode>();
  readonly testOutSelected = output<CourseChapter>();

  readonly isCompact = computed(() => this.compact() || this.canvasWidth() < COMPACT_MAX);

  readonly placed = computed<PlacedNode[]>(() => {
    const nodes = this.nodes();
    const width = this.canvasWidth();
    const compact = this.isCompact();
    const step = compact ? Math.min(this.step(), 136) : this.step();
    const gap = this.chapterGap();
    const heights = this.contentHeights();
    let previous: PlacedNode | undefined;

    return nodes.map((node, index) => {
      const newChapter = !previous || previous.chapterId !== node.chapterId;
      const dividerSpace = Math.max(62, (heights.get(`chapter:${node.chapterId}`) ?? 40) + 22);
      const current = node.state === CourseNodeState.CURRENT || !!node.now;
      const sizes = compact ? [NODE_COMPACT, CURRENT_COMPACT] : [NODE, CURRENT_NODE];
      const size = sizes[current ? 1 : 0];
      const lane = compact ? (index % 2 ? 0.82 : 0.18) : LANE[index % LANE.length];
      const x = Math.round(lane * width);
      const tiger = this.tigerSpace(node);
      let y = previous ? previous.y + step + (newChapter ? gap : 0) : Math.max(TOP, dividerSpace + 20 + tiger);
      if (previous) {
        const labelBottom = previous.labelTop + (heights.get(`node:${previous.id}`) ?? previous.size);
        const previousBottom = this.scenes() ? Math.max(labelBottom, previous.y + previous.size + 10) : labelBottom;
        y = Math.max(y, previousBottom + (newChapter ? dividerSpace : 0) + 26 + tiger);
      }
      const placed: PlacedNode = {
        ...node, x, y, size, side: x > width / 2 ? 'left' : 'right',
        left: x - size / 2,
        labelTop: isNowNode(node) ? y - 10 : y + 18,
      };
      previous = placed;
      return placed;
    });
  });

  readonly viewBox = computed(() => `0 0 ${this.canvasWidth()} ${this.canvasHeight()}`);

  /** Высота холста — последняя точка + запас на подпись */
  readonly canvasHeight = computed(() => {
    const placed = this.placed();
    const last = placed.length ? placed[placed.length - 1] : null;
    return (last ? Math.max(last.y + last.size, last.labelTop + (this.contentHeights().get(`node:${last.id}`) ?? 0)) : TOP) + 110;
  });

  /** Отрезок от блока над картой к первому узлу */
  readonly stubPath = computed(() => {
    const first = this.placed()[0];
    return first ? `M${first.x} 0 L${first.x} ${first.y + first.size / 2}` : '';
  });

  /** Пройденный участок трассы (сплошная зелёная линия) */
  readonly donePath = computed(() => buildPath(this.trackPoints().slice(0, this.doneIndex() + 1)));

  /** Непройденный участок (пунктир) */
  readonly restPath = computed(() => buildPath(this.trackPoints().slice(Math.max(this.doneIndex(), 0))));

  /** Разделители глав: над первым узлом каждой главы */
  readonly dividers = computed<ChapterDivider[]>(() => {
    const seen = new Set<string>();
    const out: ChapterDivider[] = [];

    for (const node of this.placed()) {
      if (seen.has(node.chapterId)) continue;
      seen.add(node.chapterId);
      const chapter = this.chapters().find(item => item.id === node.chapterId);
      if (chapter) out.push({chapter, y: node.y - this.tigerSpace(node) - Math.max(62, (this.contentHeights().get(`chapter:${chapter.id}`) ?? 40) + 22)});
    }
    return out;
  });

  /** Плашки TEST OUT — под последним узлом главы */
  readonly testOuts = computed<ChapterDivider[]>(() => {
    const placed = this.placed();
    return this.chapters()
      .filter(chapter => chapter.testOut)
      .flatMap(chapter => {
        const last = [...placed].reverse().find(node => node.chapterId === chapter.id);
        return last ? [{chapter, y: last.y + last.size + 22}] : [];
      });
  });

  readonly testOutLeft = computed(() => Math.round(this.canvasWidth() * 0.08));
  readonly testOutWidth = computed(() => Math.round(this.canvasWidth() * 0.84));

  private readonly trackPoints = computed(() => this.placed().map(node => ({x: node.x, y: node.y + node.size / 2})));

  private readonly doneIndex = computed(() => {
    let index = -1;
    this.placed().forEach((node, i) => { if (node.state === CourseNodeState.DONE) index = i; });
    return index;
  });

  sceneOf(chapter: CourseChapter): string { return chapter.icon ?? DEFAULT_SCENE; }
  hasTiger(node: PlacedNode): boolean { return this.scenes() && isNowNode(node); }

  private tigerSpace(node: CourseNode): number {
    return this.scenes() && this.isCompact() && isNowNode(node) ? COMPACT_TIGER : 0;
  }

  isLockedChapter(chapter: CourseChapter): boolean { return chapter.state === ChapterState.LOCKED; }
  hasShadow(node: PlacedNode): boolean { return node.state !== CourseNodeState.FINAL; }
  isPro(node: PlacedNode): boolean { return node.state === CourseNodeState.PRO; }
  isLeft(node: PlacedNode): boolean { return node.side === 'left'; }
  chipClass(chapter: CourseChapter): string { return `hg-path__chip is-${chapter.state}`; }
  btnClass(node: PlacedNode): string { return `hg-native-button hg-path__btn is-${node.state}`; }
  subtitleClass(node: PlacedNode): string { return `is-${node.state}`; }
  nodeAria(node: PlacedNode): string { return `${node.title} — ${node.subtitle}`; }
  testOutStyle(y: number): Record<string, string> {
    return {top: `${y}px`, left: `${this.testOutLeft()}px`, width: `${this.testOutWidth()}px`};
  }

  isDead(node: PlacedNode): boolean { return DEAD.has(node.state); }
  /** Пульс и расширенная подпись: явный флаг now либо состояние current (совместимость с дашбордом). */
  isNow(node: PlacedNode): boolean { return isNowNode(node); }
  isMuted(node: PlacedNode): boolean { return this.isDead(node) || node.state === CourseNodeState.PRO; }

  labelLeft(node: PlacedNode): number | null {
    return node.side === 'right' ? node.x + node.size / 2 + this.labelGap() : null;
  }

  labelRight(node: PlacedNode): number | null {
    return node.side === 'left' ? this.canvasWidth() - node.x + node.size / 2 + this.labelGap() : null;
  }

  private labelGap(): number { return this.isCompact() ? 14 : 26; }

  /** Room between the node and the canvas edge, so a label never pushes a narrow phone page sideways. */
  labelMaxWidth(node: PlacedNode): number {
    return this.canvasWidth() - (this.labelLeft(node) ?? this.labelRight(node) ?? 0) - 4;
  }

  select(node: PlacedNode): void {
    if (this.isDead(node)) return;
    this.nodeSelected.emit(node);
  }
}

function isNowNode(node: CourseNode): boolean {
  return node.now ?? node.state === CourseNodeState.CURRENT;
}

/** Кубическая змейка: вертикальный выход из точки, вертикальный вход в следующую */
function buildPath(points: Array<{x: number; y: number}>): string {
  if (points.length < 2) return '';
  return points.reduce((acc, point, index) => {
    if (index === 0) return `M${point.x} ${point.y}`;
    const prev = points[index - 1];
    const bend = (point.y - prev.y) / 2;
    return `${acc} C${prev.x} ${prev.y + bend} ${point.x} ${point.y - bend} ${point.x} ${point.y}`;
  }, '');
}
