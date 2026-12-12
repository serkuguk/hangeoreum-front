import {TestBed} from '@angular/core/testing';
import {signal} from '@angular/core';
import {provideRouter, Router} from '@angular/router';
import {TranslateService} from '@ngx-translate/core';
import {jest} from '@jest/globals';
import {AlphabetFacade} from '@features/learning/application/facades/alphabet.facade';
import {LearnMapFacade} from '@features/learning/application/facades/learn-map.facade';
import {CourseMap, LessonNode, UnitNode} from '@features/learning/domain/entities/course-map.entity';
import {LearnMapPageComponent} from './learn-map-page.component';

describe('LearnMapPageComponent chapter display and lesson navigation', () => {
  afterEach(() => TestBed.resetTestingModule());

  function create() {
    const lesson = (id: string, overrides: Partial<LessonNode> = {}): LessonNode => ({
      id, title: 'Приветствия', type: 'LESSON', position: 1, xpReward: 20,
      isFree: true, hasAccess: true, status: 'COMPLETED', score: null, ...overrides,
    });
    const unit = (id: string, title: string, lessons: LessonNode[]): UnitNode => ({
      id, title, lessons, description: null, color: null, position: 1,
    });
    const course: CourseMap = {courseId: 'course', title: 'Course', isPro: false, units: [
      unit('intro', 'Юнит 1 · Знакомство', [lesson('done')]),
      unit('unknown', 'Числа 1–20', [
        lesson('now', {status: 'AVAILABLE', type: 'GRAMMAR'}),
        lesson('locked', {status: 'LOCKED', hasAccess: false}),
        lesson('paid', {status: 'AVAILABLE', hasAccess: false}),
      ]),
    ]};
    TestBed.configureTestingModule({providers: [
      provideRouter([]),
      {provide: LearnMapFacade, useValue: {map: signal(course), load: jest.fn()}},
      {provide: AlphabetFacade, useValue: {load: jest.fn()}},
      {provide: TranslateService, useValue: {instant: (key: string, params?: Record<string, unknown>) =>
        params?.title ? `${params['number']} · ${params['title']}` : key}},
    ]});
    return {component: TestBed.createComponent(LearnMapPageComponent).componentInstance, course};
  }

  it('uses the same chapter number and theme in collapsed and expanded rows', () => {
    const {component, course} = create();
    expect(component.collapsedUnits().map(unit => unit.id)).toEqual(['intro']);
    expect(component.unitTitle(course.units[0], 0)).toBe('1 · ЗНАКОМСТВО');
    expect(component.sceneUrl(course.units[0].title)).toContain('/intro.svg');
    component.expand('intro');
    expect(component.chapters()[0].title).toBe('1 · ЗНАКОМСТВО');
    expect(component.chapters()[0].icon).toContain('/intro.svg');
    expect(component.chapters()[1].title).toBe('2 · ЧИСЛА 1–20');
    expect(component.chapters()[1].icon).toBeNull();
    expect(component.nodes().find(node => node.id === 'now')?.typeIcon).toBe('pi pi-list');
  });

  it('keeps locked lessons disabled, announces them as locked and routes Pro to billing', () => {
    const {component} = create();
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const locked = component.nodes().find(node => node.id === 'locked')!;
    expect(locked.subtitle).toBe('learning.map.nodeLocked');
    component.onNode(locked);
    expect(navigate).not.toHaveBeenCalled();
    component.onNode(component.nodes().find(node => node.id === 'paid')!);
    expect(navigate).toHaveBeenLastCalledWith(['/billing']);
    component.onNode(component.nodes().find(node => node.id === 'now')!);
    expect(navigate).toHaveBeenLastCalledWith(['/learn', 'now', 'tip']);
  });
});
