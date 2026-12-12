import {CoursePathInput} from './course-path-input';
type UnitNode = CoursePathInput['units'][number];
type LessonNode = UnitNode['lessons'][number];
import {ChapterState, CourseChapter, CourseNode, CourseNodeState} from './course-path.model';

// ponytail: recognise explicit themes in titles until the API supplies a scene key;
// unknown themes keep the neutral lesson-type icon instead of guessing by position.
const CHAPTER_SCENES: Array<[RegExp, string]> = [
  [/приветств|знакомств|인사|greeting|introduction/iu, 'intro'],
  [/кафе|кофейн|카페|café|\bcafe\b/iu, 'cafe'],
  [/метро|지하철|\bmetro\b|\bsubway\b/iu, 'metro'],
  [/магазин|покупк|가게|쇼핑|\bshop(?:ping)?\b/iu, 'shop'],
  [/(?:^|[^\p{L}])(?:дом|дома|집|home)(?:$|[^\p{L}])/iu, 'home'],
  [/университет|대학교|\buniversity\b/iu, 'university'],
];
const LESSON_ICONS = {
  ALPHABET: 'pi pi-language', GRAMMAR: 'pi pi-list', LESSON: 'pi pi-book', STORY: 'pi pi-play',
} as const;
type Translate = (key: string, params?: Record<string, unknown>) => string;

export function chapterSceneUrl(title: string): string | null {
  const scene = CHAPTER_SCENES.find(([theme]) => theme.test(title))?.[1];
  return scene ? `assets/illustrations/chapters/${scene}.svg` : null;
}

export function lessonTypeIcon(type: LessonNode['type']): string {
  return LESSON_ICONS[type];
}

/** Strip only a chapter/unit prefix, keeping numbers belonging to the actual topic. */
export function chapterTitle(title: string, index: number, translate: Translate, done = false): string {
  const prefix = /^(?:глава|юнит|chapter|unit)\s+(\d+)(?:\s*[·:—–.\-]\s*|\s*$)/iu.exec(title.trim());
  const topic = (prefix ? title.trim().slice(prefix[0].length) : title).trim();
  const number = prefix ? Number(prefix[1]) : index + 1;
  const key = topic ? (done ? 'chapterDone' : 'chapter') : (done ? 'chapterNumberDone' : 'chapterNumber');
  return translate(`learning.map.${key}`, {number, title: topic.toLocaleUpperCase('ru')});
}

export interface CoursePathView {
  chapters: CourseChapter[];
  nodes: CourseNode[];
}

/** `available` — промежуточное состояние: toCoursePath решает, какой из них станет «current». */
type RawNode = Omit<CourseNode, 'state'> & {state: CourseNode['state'] | 'available'};

/**
 * Раскладывает карту курса в змейку: юнит → глава, урок → узел.
 * `limit` обрезает список до окна вокруг текущего урока — дашборд показывает фрагмент,
 * карта курса передаёт весь путь.
 */
export function toCoursePath(map: CoursePathInput | null, translate: (key: string, params?: Record<string, unknown>) => string, limit?: number): CoursePathView {
  if (!map) return {chapters: [], nodes: []};

  const chapters = map.units.map((unit, index) => chapterOf(unit, index, translate));
  const all = map.units.flatMap(unit =>
    unit.lessons.map(lesson => nodeOf(lesson, unit, translate)));

  // Первый доступный урок — единственный «current», остальные доступные идут как «bonus».
  const currentId = all.find(node => node.state === 'available')?.id;
  const nextIndex = all.findIndex(node => node.state === 'available');
  const windowIndex = nextIndex >= 0 ? nextIndex : all.findIndex(node => node.state === CourseNodeState.PRO);
  const nodes = takeWindow(all, windowIndex, limit)
    .map(node => ({...node, state: settle(node, currentId)}));

  const used = new Set(nodes.map(node => node.chapterId));
  return {chapters: chapters.filter(chapter => used.has(chapter.id)), nodes};
}

function settle(node: RawNode, currentId: string | undefined): CourseNode['state'] {
  if (node.state !== 'available') return node.state;
  return node.id === currentId ? CourseNodeState.CURRENT : CourseNodeState.BONUS;
}

/** Окно из `limit` узлов так, чтобы текущий был вторым сверху и оставался контекст пройденного. */
function takeWindow(all: RawNode[], currentIndex: number, limit?: number): RawNode[] {
  if (!limit || all.length <= limit) return all;
  const start = Math.min(Math.max(currentIndex - 1, 0), all.length - limit);
  return all.slice(start, start + limit);
}

function chapterOf(unit: UnitNode, index: number, translate: (key: string, params?: Record<string, unknown>) => string): CourseChapter {
  const done = unit.lessons.every(l => l.status === 'COMPLETED');
  return {
    id: unit.id,
    title: chapterTitle(unit.title, index, translate, done),
    icon: chapterSceneUrl(unit.title),
    state: chapterState(unit, done),
    // ponytail: TEST OUT ждёт бэкенда — плашку рисуем, когда в CourseMap появится флаг
  };
}

function chapterState(unit: UnitNode, done: boolean): CourseChapter['state'] {
  if (done) return ChapterState.DONE;
  return unit.lessons.some(l => l.status !== 'LOCKED') ? ChapterState.CURRENT : ChapterState.LOCKED;
}

function nodeOf(lesson: LessonNode, unit: UnitNode, translate: Translate): RawNode {
  return {
    id: lesson.id,
    chapterId: unit.id,
    glyph: '',
    typeIcon: lessonTypeIcon(lesson.type),
    title: lesson.title,
    subtitle: subtitleOf(lesson, translate),
    state: rawState(lesson),
    icon: chapterSceneUrl(unit.title) ?? undefined,
  };
}

function rawState(lesson: LessonNode): RawNode['state'] {
  if (lesson.status === 'COMPLETED') return CourseNodeState.DONE;
  if (lesson.status === 'LOCKED') return CourseNodeState.LOCKED;
  return !lesson.hasAccess ? CourseNodeState.PRO : 'available';
}

function subtitleOf(lesson: LessonNode, translate: (key: string, params?: Record<string, unknown>) => string): string {
  if (lesson.status === 'COMPLETED') {
    return lesson.score !== null ? translate('learning.map.nodeScore', {score: lesson.score}) : translate('learning.map.done');
  }
  if (lesson.status === 'LOCKED') return translate('learning.map.nodeLocked');
  if (!lesson.hasAccess) return translate('learning.map.nodePro');
  return lesson.type === 'STORY' ? translate('learning.map.nodeStory') : translate('learning.map.nodeXp', {xp: lesson.xpReward});
}
