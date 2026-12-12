import {TestBed} from '@angular/core/testing';
import {jest} from '@jest/globals';
import {CoursePathComponent} from './course-path.component';
import {CourseNode} from './course-path.model';

describe('CoursePathComponent geometry and selection', () => {
  afterEach(() => TestBed.resetTestingModule());

  function create(width = 760, compact = false) {
    const fixture = TestBed.createComponent(CoursePathComponent);
    const nodes: CourseNode[] = [
      {id: 'a', chapterId: 'one', title: 'Lesson', subtitle: 'Available', glyph: '', state: 'current'},
      {id: 'b', chapterId: 'one', title: 'Lesson', subtitle: 'Locked', glyph: '', state: 'locked'},
      {id: 'c', chapterId: 'two', title: 'Lesson', subtitle: 'Pro', glyph: '', state: 'pro'},
    ];
    fixture.componentRef.setInput('nodes', nodes);
    fixture.componentRef.setInput('chapters', [
      {id: 'one', title: 'One', state: 'current', icon: null},
      {id: 'two', title: 'Two', state: 'locked', icon: null},
    ]);
    fixture.componentRef.setInput('width', width);
    fixture.componentRef.setInput('compact', compact);
    return fixture.componentInstance;
  }

  it('shortens the compact path and recalculates both labels and track coordinates', () => {
    const regular = create();
    const compact = create(760, true);
    expect(compact.isCompact()).toBe(true);
    expect(compact.canvasHeight()).toBeLessThan(regular.canvasHeight());
    expect(compact.placed()[1].y - compact.placed()[0].y).toBe(136);
    expect(compact.placed()[2].y - compact.placed()[1].y).toBe(136 + compact.chapterGap());
    const first = compact.placed()[0];
    expect(compact.restPath()).toContain(`M${first.x} ${first.y + first.size / 2}`);
    expect(first.labelTop).toBe(first.y - 10);
    expect(compact.dividers()[1].y).toBe(compact.placed()[2].y - 62);
  });

  it('keeps phone labels within the canvas on alternating sides', () => {
    const component = create(320);
    expect(component.isCompact()).toBe(true);
    for (const node of component.placed()) {
      const offset = component.labelLeft(node) ?? component.labelRight(node)!;
      expect(offset).toBeGreaterThan(0);
      expect(offset + component.labelMaxWidth(node)).toBeLessThanOrEqual(component.canvasWidth());
      expect(component.labelMaxWidth(node)).toBeGreaterThan(170);
    }
  });

  it('prevents locked selection and emits both available and subscription choices', () => {
    const component = create();
    const selected = jest.fn();
    component.nodeSelected.subscribe(selected);
    const [available, locked, pro] = component.placed();
    component.select(locked);
    expect(selected).not.toHaveBeenCalled();
    component.select(available);
    component.select(pro);
    expect(selected.mock.calls.map(([node]) => (node as CourseNode).id)).toEqual(['a', 'c']);
    expect(component.nodeAria(locked)).toBe('Lesson — Locked');
  });

  it('makes room for measured large-text labels and chapter hints without moving the path again for equal heights', () => {
    const original = globalThis.ResizeObserver;
    let report!: ResizeObserverCallback;
    globalThis.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) { report = callback; }
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    try {
      const component = create(320);
      const measure = (key: string, height: number): ResizeObserverEntry => {
        const element = document.createElement('div');
        element.setAttribute('data-layout', key);
        jest.spyOn(element, 'getBoundingClientRect').mockReturnValue({height} as DOMRect);
        return {target: element} as ResizeObserverEntry;
      };
      const entries = [measure('node:a', 260), measure('chapter:two', 150), measure('node:c', 300)];
      report(entries, {} as ResizeObserver);
      const [first, second, third] = component.placed();
      expect(second.y).toBeGreaterThan(first.labelTop + 260);
      const divider = component.dividers()[1];
      expect(divider.y).toBeGreaterThan(second.labelTop + second.size);
      expect(divider.y + 150).toBeLessThan(third.y);
      expect(component.canvasHeight()).toBeGreaterThan(third.labelTop + 300);
      const placed = component.placed();
      report(entries, {} as ResizeObserver);
      expect(component.placed()).toBe(placed);
    } finally {
      globalThis.ResizeObserver = original;
    }
  });
});
