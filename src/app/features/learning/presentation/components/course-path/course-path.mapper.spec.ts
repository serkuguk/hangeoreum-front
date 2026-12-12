import {CourseMap, LessonNode, LessonStatus, LessonType} from '@features/learning/domain/entities/course-map.entity';
import {chapterSceneUrl, chapterTitle, toCoursePath as mapCoursePath} from './course-path.mapper';
import {CoursePathInput} from './course-path-input';
import {DashboardCourseMap} from '@features/dashboard/domain/dashboard.model';

function toCoursePath(map: CoursePathInput | null, limit?: number) {
  return mapCoursePath(map, key => key, limit);
}

function lesson(id: string, status: LessonStatus, over: Partial<LessonNode> = {}): LessonNode {
  return {
    id, title: `Урок ${id}`, type: 'LESSON' as LessonType, position: 1,
    xpReward: 20, isFree: true, hasAccess: true, status, score: null, ...over,
  };
}

function map(...units: Array<{id: string; lessons: LessonNode[]}>): CourseMap {
  return {
    courseId: 'c1', title: 'Курс', isPro: false,
    units: units.map((u, i) => ({...u, title: `Юнит ${i + 1} · Тема ${i}`, description: null, color: null, position: i + 1})),
  };
}

describe('toCoursePath', () => {
  it.each([
    ['Приветствия', 0, 1, 'ПРИВЕТСТВИЯ'],
    ['Глава 1 · Приветствия', 0, 1, 'ПРИВЕТСТВИЯ'],
    ['Юнит 1 · Знакомство', 0, 1, 'ЗНАКОМСТВО'],
    ['Глава 7: Числа 1–20', 0, 7, 'ЧИСЛА 1–20'],
    ['Числа 1–20', 1, 2, 'ЧИСЛА 1–20'],
    ['Глава 2', 1, 2, ''],
  ])('formats %s without duplicate numbering or losing topic numbers', (title, index, number, topic) => {
    const calls: unknown[] = [];
    chapterTitle(title, index, (key, params) => { calls.push(key, params); return key; });
    expect(calls).toEqual([`learning.map.${topic ? 'chapter' : 'chapterNumber'}`, {number, title: topic}]);
  });

  it('chooses chapter illustrations by theme, with a neutral fallback for unknown content', () => {
    expect(chapterSceneUrl('Юнит 1 · Знакомство')).toContain('/intro.svg');
    expect(chapterSceneUrl('Глава 6 · В кафе')).toContain('/cafe.svg');
    expect(chapterSceneUrl('Глава 1 · Университет')).toContain('/university.svg');
    expect(chapterSceneUrl('Числа 1–20')).toBeNull();
    expect(chapterSceneUrl('Дом')).toContain('/home.svg');
    expect(chapterSceneUrl('Домашнее задание')).toBeNull();
    const course = map({id: 'u', lessons: [lesson('done', 'COMPLETED'), lesson('now', 'AVAILABLE', {type: 'GRAMMAR'})]});
    course.units[0].title = 'Кафе';
    const view = toCoursePath(course);
    expect(view.nodes[1].icon).toContain('/cafe.svg');
    expect(view.nodes[1].typeIcon).toBe('pi pi-list');
    expect(view.nodes[1].glyph).toBe('');
  });

  it('accepts the minimal public contract and dashboard model without casts', () => {
    const minimal: CoursePathInput = {units: [{id: 'u', title: 'Unit', lessons: [
      {id: 'l', title: 'Lesson', type: 'LESSON', status: 'AVAILABLE', hasAccess: true, score: null, xpReward: 10},
    ]}]};
    const dashboard: DashboardCourseMap = {title: null, units: [{id: 'u', title: 'Unit', lessons: [
      {id: 'l', title: 'Lesson', type: 'LESSON', status: 'AVAILABLE', hasAccess: true, score: null, xpReward: 10, position: 0},
    ]}]};
    expect(toCoursePath(minimal)).toEqual(toCoursePath(dashboard));
    expect(toCoursePath({units: []})).toEqual({chapters: [], nodes: []});
  });

  it('keeps the current lesson second in a six-lesson dashboard window', () => {
    const lessons = Array.from({length: 10}, (_, i) => lesson(String(i), i < 4 ? 'COMPLETED' : i === 4 ? 'AVAILABLE' : 'LOCKED'));
    const view = toCoursePath(map({id: 'u', lessons}), 6);
    expect(view.nodes.map(node => node.id)).toEqual(['3', '4', '5', '6', '7', '8']);
    expect(view.nodes[1].state).toBe('current');
  });

  it('keeps the next paid lesson in view when no accessible lesson remains', () => {
    const lessons = Array.from({length: 12}, (_, i) => lesson(String(i), i < 8 ? 'COMPLETED' : i === 8 ? 'AVAILABLE' : 'LOCKED', {hasAccess: i < 8}));
    const view = toCoursePath(map({id: 'u', lessons}), 6);
    expect(view.nodes).toHaveLength(6);
    expect(view.nodes.find(node => node.id === '8')?.state).toBe('pro');
  });

  it('делает «current» только первым доступным уроком, остальные доступные — бонусные', () => {
    const view = toCoursePath(map({
      id: 'u1',
      lessons: [lesson('a', 'COMPLETED'), lesson('b', 'AVAILABLE'), lesson('c', 'AVAILABLE'), lesson('d', 'LOCKED')],
    }));

    expect(view.nodes.map(n => n.state)).toEqual(['done', 'current', 'bonus', 'locked']);
  });

  it('marks subscription-gated lessons clickable Pro nodes', () => {
    const view = toCoursePath(map({id: 'u1', lessons: [lesson('a', 'AVAILABLE', {hasAccess: false})]}));

    expect(view.nodes[0].state).toBe('pro');
    expect(view.nodes[0].subtitle).toBe('learning.map.nodePro');
    const locked = toCoursePath(map({id: 'u', lessons: [lesson('locked', 'LOCKED', {hasAccess: false})]})).nodes[0];
    expect(locked.state).toBe('locked');
    expect(locked.subtitle).toBe('learning.map.nodeLocked');
  });

  it('обрезает путь до окна вокруг текущего урока и оставляет только его главы', () => {
    const view = toCoursePath(map(
      {id: 'u1', lessons: [lesson('a', 'COMPLETED'), lesson('b', 'COMPLETED'), lesson('c', 'COMPLETED')]},
      {id: 'u2', lessons: [lesson('d', 'AVAILABLE'), lesson('e', 'LOCKED')]},
    ), 3);

    expect(view.nodes.map(n => n.id)).toEqual(['c', 'd', 'e']);
    expect(view.chapters.map(c => c.id)).toEqual(['u1', 'u2']);
  });

  it('помечает главу завершённой, когда все её уроки пройдены', () => {
    const view = toCoursePath(map(
      {id: 'u1', lessons: [lesson('a', 'COMPLETED')]},
      {id: 'u2', lessons: [lesson('b', 'LOCKED')]},
    ));

    expect(view.chapters.map(c => c.state)).toEqual(['done', 'locked']);
    expect(view.chapters[0].title).toBe('learning.map.chapterDone');
  });

  it('возвращает пустой путь без карты', () => {
    expect(toCoursePath(null)).toEqual({chapters: [], nodes: []});
  });
});
