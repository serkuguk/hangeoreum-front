import {signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {provideRouter, Router} from '@angular/router';
import {jest} from '@jest/globals';
import {TranslateService} from '@ngx-translate/core';
import {DashboardFacade} from '@features/dashboard/application/dashboard.facade';
import {Dashboard, DashboardCourseMap, DashboardLesson} from '@features/dashboard/domain/dashboard.model';
import {DashboardPageComponent} from './dashboard-page.component';
import {CoursePathComponent} from '@features/learning/course-path';

const lesson: DashboardLesson = {id: 'next', title: 'Приветствия', type: 'LESSON', status: 'AVAILABLE', hasAccess: true, score: null, xpReward: 17, position: 1};
const initialDashboard: Dashboard = {goal: {goalXp: 50, earnedXp: 0, reached: false}, wordOfDay: {hangul: '안녕', romanization: 'annyeong', translation: 'Привет', audioUrl: null, exampleKo: '안녕하세요', exampleTranslation: 'Здравствуйте'}, dueWords: 2, nextLessons: [], weekXp: [0, 0, 0, 0, 0, 0, 0], streak: 0, totalXp: 0, wordsLearned: 0, lessonsCompleted: 0};

function setup(map: DashboardCourseMap | null = {title: 'Курс', units: [{id: 'u', title: 'Unit', lessons: [lesson]}]}) {
  const facade = {data: signal<Dashboard | null>(initialDashboard), courseMap: signal(map), user: signal({name: 'Имя'}), loading: signal(false), error: signal<string | null>(null), courseLoading: signal(false), courseError: signal<string | null>(null), load: jest.fn(), loadCourseMap: jest.fn()};
  TestBed.configureTestingModule({providers: [provideRouter([])]});
  TestBed.overrideComponent(DashboardPageComponent, {set: {providers: [{provide: DashboardFacade, useValue: facade}]}});
  const fixture = TestBed.createComponent(DashboardPageComponent);
  fixture.detectChanges();
  return {facade, fixture, page: fixture.componentInstance, element: fixture.nativeElement as HTMLElement};
}

describe('Dashboard first screen', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('switches the tiger and translated speech together when the daily goal is reached and reset', () => {
    const {facade, fixture, element} = setup();
    const translate = TestBed.inject(TranslateService);
    const image = element.querySelector<HTMLImageElement>('hg-mascot img.hg-mascot__body')!;
    const speech = element.querySelector('hg-mascot .hg-mascot__speech')!;

    expect(image.getAttribute('src')).toBe('assets/images/tiger-welcome.webp');
    expect(speech.textContent).toBe(translate.instant('dashboard.koreanCheer'));
    expect(image.getAttribute('width')).toBe('160');
    expect(image.getAttribute('height')).toBe('160');
    expect(image.alt).toBe(translate.instant('mascot.ariaLabel'));
    expect(element.querySelector('hg-mascot .hg-mascot__pedestal')).toBeNull();

    facade.data.set({...initialDashboard, goal: {goalXp: 50, earnedXp: 50, reached: false}});
    fixture.detectChanges();
    expect(image.getAttribute('src')).toBe('assets/images/tiger-victory.webp');
    expect(speech.textContent).toBe(translate.instant('dashboard.koreanWellDone'));

    facade.data.set({...initialDashboard, goal: {goalXp: 0, earnedXp: 0, reached: true}});
    fixture.detectChanges();
    expect(image.getAttribute('src')).toBe('assets/images/tiger-welcome.webp');
    expect(speech.textContent).toBe(translate.instant('dashboard.koreanCheer'));
  });

  it.each([[0, 'many'], [1, 'one'], [2, 'few'], [5, 'many'], [11, 'many'], [21, 'one'], [22, 'few']])('uses Russian forms for %s lessons, streak days and due words', (count, form) => {
    const {facade, page} = setup();
    facade.data.set({...initialDashboard, lessonsCompleted: Number(count), streak: Number(count), dueWords: Number(count)});
    const translate = TestBed.inject(TranslateService);
    expect(page.lessonsCompletedKey()).toBe(`dashboard.lessonsCompletedForms.${form}`);
    expect(page.streakKey()).toBe(`dashboard.streakForms.${form}`);
    expect(page.wordsDueKey()).toBe(`dashboard.wordsDueForms.${form}`);
    expect(translate.instant(page.lessonsCompletedKey(), {count})).toContain(String(count));
  });

  it('derives goal state from XP, clamps overflow, handles a zero goal and hides empty bars', () => {
    const {facade, page, fixture, element} = setup();
    expect(page.goalPercent()).toBe(0);
    expect(page.xpLeft()).toBe(50);
    expect(element.querySelector('.hg-week__chart')).toBeNull();
    expect(element.querySelector('.hg-week__empty')).not.toBeNull();
    facade.data.set({...initialDashboard, goal: {goalXp: 50, earnedXp: 75, reached: false}});
    fixture.detectChanges();
    expect(page.goalReached()).toBe(true);
    expect(page.goalPercent()).toBe(100);
    expect(page.xpLeft()).toBe(0);
    expect(element.querySelector('.hg-hero__progress')?.textContent).toContain('Цель дня достигнута');
    facade.data.set({...initialDashboard, goal: {goalXp: 0, earnedXp: 0, reached: true}});
    expect(page.hasGoal()).toBe(false);
    expect(page.goalReached()).toBe(false);
    expect(page.goalPercent()).toBe(0);
  });

  it('keeps lesson action disabled until map loads, retains review and retries only map', () => {
    const {facade, page, fixture, element} = setup(null);
    const router = TestBed.inject(Router);
    const navigate = jest.spyOn(router, 'navigate').mockResolvedValue(true);
    facade.courseLoading.set(true);
    fixture.detectChanges();
    expect(element.querySelector<HTMLButtonElement>('.hg-hero__actions button')?.disabled).toBe(true);
    expect(element.querySelector('a[href="/review"]')).not.toBeNull();
    expect(element.querySelector('.hg-hero__actions a[href="/learn"]')).toBeNull();
    page.openNextLesson();
    expect(navigate).not.toHaveBeenCalled();
    facade.courseLoading.set(false);
    facade.courseError.set('offline');
    fixture.detectChanges();
    const retry = element.querySelector<HTMLButtonElement>('.hg-course__stub button');
    retry?.click();
    expect(facade.loadCourseMap).toHaveBeenLastCalledWith(true);
    expect(facade.load).toHaveBeenCalledTimes(1);
    facade.courseError.set(null);
    facade.courseMap.set({title: 'Курс', units: [{id: 'u', title: 'Unit', lessons: [lesson]}]});
    fixture.detectChanges();
    expect(element.querySelector<HTMLButtonElement>('.hg-hero__actions button')?.disabled).toBe(false);
    expect(element.querySelector('.hg-hero__lesson')?.textContent).toContain('17 XP');
    page.openNextLesson();
    expect(navigate).toHaveBeenCalledWith(['/learn', 'next', 'tip']);
  });

  it('distinguishes empty map, completed course and no available lesson', () => {
    const {facade, page, fixture, element} = setup({title: null, units: []});
    expect(element.querySelector('.hg-course__stub')?.textContent).toContain('Курс ещё наполняется');
    facade.courseMap.set({title: null, units: [{id: 'u', title: 'Unit', lessons: [{...lesson, status: 'COMPLETED'}]}]});
    fixture.detectChanges();
    expect(page.courseCompleted()).toBe(true);
    expect(page.lessonActionKey()).toBe('dashboard.courseCompleted');
    expect(element.querySelector('.hg-hero__lesson')?.textContent).toContain('Курс пройден');
    facade.courseMap.set({title: null, units: [{id: 'u', title: 'Unit', lessons: [{...lesson, status: 'LOCKED'}]}]});
    fixture.detectChanges();
    expect(page.courseCompleted()).toBe(false);
    expect(element.querySelector('.hg-hero__lesson')?.textContent).toContain('Сейчас нет следующего урока');
  });

  it('hides translation and example translation for self-check while keeping word before map in focus order', () => {
    const {page, fixture, element, facade} = setup();
    const buttons = element.querySelectorAll<HTMLButtonElement>('.hg-word button');
    const toggle = [...buttons].find(button => button.textContent?.includes('Скрыть перевод'));
    toggle?.click();
    fixture.detectChanges();
    expect(page.translationVisible()).toBe(false);
    expect(element.querySelector<HTMLElement>('#word-translation')?.hidden).toBe(true);
    expect(element.querySelector('#word-example')?.textContent).not.toContain('Здравствуйте');
    expect(element.querySelector('.hg-word')!.compareDocumentPosition(element.querySelector('.hg-course')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    facade.data.set({...initialDashboard, wordOfDay: null, dueWords: 0});
    fixture.detectChanges();
    expect(element.querySelector('.hg-word')).toBeNull();
    expect(element.querySelector('a[href="/review"]')).toBeNull();
  });

  it('routes Pro to billing and keeps progression locks disabled', () => {
    const {page, fixture, element} = setup({title: null, units: [{id: 'u', title: 'Unit', lessons: [{...lesson, hasAccess: false}]}]});
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    expect(page.lessonActionKey()).toBe('dashboard.unlockPro');
    expect(element.querySelector('.hg-hero__lesson')?.textContent).toContain('Pro');
    page.openNextLesson();
    expect(navigate).toHaveBeenCalledWith(['/billing']);
    const path = TestBed.createComponent(CoursePathComponent);
    path.componentRef.setInput('nodes', page.path().nodes);
    path.componentRef.setInput('chapters', page.path().chapters);
    path.detectChanges();
    path.componentInstance.nodeSelected.subscribe(node => page.openLesson(node));
    navigate.mockClear();
    path.componentInstance.select({...path.componentInstance.placed()[0], state: 'locked'});
    expect(navigate).not.toHaveBeenCalled();
    fixture.destroy();
  });
});
