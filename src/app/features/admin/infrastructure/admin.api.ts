import {HttpClient, HttpParams} from '@angular/common/http';
import {Injectable, inject} from '@angular/core';
import {Observable} from 'rxjs';
import {ENV} from '@core/tokens/environment.token';
import {EnvironmentInterface} from '@core/interfaces/environment.interface';
import {ClipSubtitle} from '@shared/models/clip-subtitle';
import {Page} from '@shared/types/page';

// ---- типы админки (сырые JPA-сущности бэка: Lombok isXxx → JSON "xxx") ----

export interface AdminMetrics {
  totalUsers: number;
  dau: number;
  lessonsCompletedToday: number;
  activeSubscriptions: number;
  conversion: number;
}

export interface AdminDayPoint {
  date: string;
  activeUsers: number;
  registrations: number;
  lessonsCompleted: number;
}

export interface AdminOverview {
  days: AdminDayPoint[];
  retention: {d1Cohort: number; d1Returned: number; d7Cohort: number; d7Returned: number};
  funnel: {registered: number; startedLesson: number; completedLesson: number; pro: number};
}

export interface AdminProblemLesson {
  lessonId: string;
  title: string;
  startedUsers: number;
  completedUsers: number;
  answers: number;
  wrongAnswers: number;
}

export interface AdminProblemExercise {
  exerciseId: string;
  lessonId: string;
  lessonTitle: string;
  kind: string;
  position: number;
  answers: number;
  wrongAnswers: number;
}

export interface AdminProblems {
  lessons: AdminProblemLesson[];
  exercises: AdminProblemExercise[];
}

export const ReportStatus = {Open: 'OPEN', Resolved: 'RESOLVED'} as const;
export type ReportStatus = typeof ReportStatus[keyof typeof ReportStatus];

export interface AdminReport {
  id: string;
  lessonId: string;
  lessonTitle: string | null;
  exerciseId: string | null;
  exercisePosition: number | null;
  exerciseKind: string | null;
  userEmail: string | null;
  message: string;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AdminAuditEntry {
  id: number;
  actorId: string | null;
  actorEmail: string | null;
  method: string;
  path: string;
  status: number;
  createdAt: string;
}

export interface AdminUserFilter {
  search: string;
  role: string | null;
  active: boolean | null;
  pro: boolean | null;
}

export interface AdminWordFilter {
  search: string;
  topicId: string | null;
  missingAudio: boolean;
  missingImage: boolean;
}

export interface WordImportResult {
  created: number;
  skipped: number;
}

export interface WordRequest {
  hangul: string;
  romanization: string;
  translation: string;
  partOfSpeech?: string | null;
  topicId?: string | null;
  exampleKo?: string | null;
  exampleTranslation?: string | null;
  grammarNote?: string | null;
}

export interface AdminWord {
  id: string;
  hangul: string;
  romanization: string;
  translation: string;
  audioUrl: string | null;
  imageUrl: string | null;
  exampleKo: string | null;
  exampleTranslation: string | null;
  partOfSpeech: string | null;
  topicId: string | null;
  grammarNote: string | null;
}

export interface Topic {
  id: string;
  code: string;
  title: string;
  icon: string | null;
}

export interface AdminCourse {
  id: string;
  lang: string;
  title: string;
  description: string | null;
  published: boolean;
}

export interface AdminUnit {
  id: string;
  courseId: string;
  position: number;
  title: string;
  description: string | null;
  color: string | null;
  published: boolean;
}

export interface AdminLesson {
  id: string;
  unitId: string;
  position: number;
  type: string;
  title: string;
  xpReward: number;
  free: boolean;
  published: boolean;
}

export interface AdminExercise {
  id: string;
  position: number;
  kind: string;
  payload: unknown;
}

export interface AdminTip {
  id: string;
  lessonId: string;
  title: string;
  bodyMd: string;
  examples: unknown;
}

export interface AdminLessonFull {
  lesson: AdminLesson;
  tip: AdminTip | null;
  exercises: AdminExercise[];
  words: AdminWord[];
}

export interface AdminLetter {
  id: string;
  jamo: string;
  romanization: string;
  letterGroup: string;
  position: number;
  audioUrl: string | null;
}

export interface Speaker {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
}

export interface AdminClip {
  id: string;
  kind: 'WORD' | 'STORY' | 'IMMERSE';
  speakerId: string | null;
  wordId: string | null;
  unitId: string | null;
  videoUrl: string | null;
  videoName: string | null; // оригинальное имя файла; null у клипов, загруженных до V19
  audioUrl: string | null;
  thumbnailUrl: string | null;
  durationMs: number | null;
  published: boolean;
  title: string | null;
  position: number | null;
}

export const AdminClipKind = {Immerse: 'IMMERSE', Story: 'STORY', Word: 'WORD'} as const;

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: 'USER' | 'EDITOR' | 'ADMIN';
  isActive: boolean;
  startLevel: string;
  createdAt: string;
  /** only in the users list, not in PATCH responses */
  isPro?: boolean;
  lastSeenAt?: string | null;
}

export const ADMIN_PAGE_SIZE = 20;

export const WordMediaKind = {Audio: 'audio', Image: 'image'} as const;
export type WordMediaKind = typeof WordMediaKind[keyof typeof WordMediaKind];

export const MediaUploadKind = {VIDEO: 'video', AUDIO: 'audio', THUMBNAIL: 'thumbnail'} as const;
export type MediaUploadKind = typeof MediaUploadKind[keyof typeof MediaUploadKind];

export const MonitoringHistoryKind = {
  Sessions: 'sessions', Completions: 'completions', Progress: 'progress',
  Reviews: 'reviews', DifficultWords: 'difficult-words',
} as const;
export type MonitoringHistoryKind = typeof MonitoringHistoryKind[keyof typeof MonitoringHistoryKind];
export const MONITORING_PAGE_SIZE = ADMIN_PAGE_SIZE;
export interface MonitoringSession {
  id: string; lessonId: string; courseId: string | null; lessonTitle: string; lessonType: string;
  startedAt: string; lastReceivedAt: string; plannedExercises: number; savedAnswers: number;
  repeatedExercises: number; receiptStatus: string | null; receiptCreatedAt: string | null;
  receiptSavedAt: string | null; inCurrentCourseMap: boolean;
}
export interface MonitoringCompletion {
  id: string; lessonId: string; lessonTitle: string | null; score: number; accuracy: number;
  status: string; createdAt: string; savedAt: string | null; inCurrentCourseMap: boolean; source: string;
}
export interface MonitoringProgress {
  lessonId: string; lessonTitle: string | null; status: string; score: number | null; accuracy: number | null;
  attempts: number; completedAt: string | null; updatedAt: string; inCurrentCourseMap: boolean; source: string;
}
export interface MonitoringReview {
  id: string; mode: string; startedAt: string; finishedAt: string | null; issuedCount: number;
  answeredCount: number; correctCount: number; total: number; correct: number; xpEarned: number; streakAfter: number | null;
}
export interface MonitoringDifficultWord {
  id: string; wordId: string; hangul: string; translation: string; easeFactor: number;
  repetitions: number; dueDate: string; isDifficult: boolean;
}
export interface MonitoringReviewAnswer {
  id: string; wordId: string; hangul: string; translation: string; quality: number;
  isCorrect: boolean; answeredAt: string; source: string;
}
export interface MonitoringHistoryRows {
  sessions: MonitoringSession; completions: MonitoringCompletion; progress: MonitoringProgress;
  reviews: MonitoringReview; 'difficult-words': MonitoringDifficultWord;
}
export interface UserMonitoring {
  user: AdminUser; generatedAt: string;
  course: {id: string | null; title: string | null; completed: number; total: number; percent: number | null;
    units: {id: string; title: string; completed: boolean;
      lessons: {id: string; title: string; type: string; completed: boolean}[]}[]};
  alphabet: {learned: number; total: number}; lastLessonSession: MonitoringSession | null;
  counts: {sessions: number; completions: number; progress: number; reviews: number; difficultWords: number};
  difficultWords: {content: MonitoringDifficultWord[]; totalElements: number; hasMore: boolean};
  activity: {serverDate: string; currentStreak: number; longestStreak: number; lastActiveDate: string | null;
    days: {date: string; xpEarned: number; lessonsCompleted: number; reviewsDone: number; goalXp: number | null}[]};
  firstTrackedAt: string | null; coverage: string;
}
export interface MonitoringSessionDetail {
  session: MonitoringSession;
  exercises: {exerciseId: string; kind: string; position: number; context: string | null}[];
  results: Page<{id: string; sequence: number; exerciseId: string; kind: string; context: string | null;
    correct: boolean; expected: string | null; mistakes: number | null; receivedAt: string; source: string}>;
  observedIncorrectCount: number; observedIncorrectRatio: number | null;
  exercisesWithoutSavedCorrect: string[]; sequenceGaps: {firstSequence: number; lastSequence: number}[]; coverage: string;
}

@Injectable()
export class AdminApi {
  private http = inject(HttpClient);
  private base = `${inject<EnvironmentInterface>(ENV).server_url}/admin`;

  // ---- метрики ----
  metrics(): Observable<AdminMetrics> {
    return this.http.get<AdminMetrics>(`${this.base}/metrics`);
  }

  overview(): Observable<AdminOverview> {
    return this.http.get<AdminOverview>(`${this.base}/metrics/overview`);
  }

  problems(): Observable<AdminProblems> {
    return this.http.get<AdminProblems>(`${this.base}/metrics/problems`);
  }

  // ---- жалобы и журнал ----
  reports(status: ReportStatus, page: number): Observable<Page<AdminReport>> {
    const params = new HttpParams().set('status', status).set('page', page).set('size', ADMIN_PAGE_SIZE);
    return this.http.get<Page<AdminReport>>(`${this.base}/reports`, {params});
  }

  setReportStatus(id: string, status: ReportStatus): Observable<void> {
    return this.http.patch<void>(`${this.base}/reports/${id}`, {status});
  }

  audit(page: number): Observable<Page<AdminAuditEntry>> {
    const params = new HttpParams().set('page', page).set('size', ADMIN_PAGE_SIZE);
    return this.http.get<Page<AdminAuditEntry>>(`${this.base}/audit`, {params});
  }

  // ---- слова ----
  words(filter: Partial<AdminWordFilter>, page: number): Observable<Page<AdminWord>> {
    let params = new HttpParams().set('page', page).set('size', ADMIN_PAGE_SIZE);
    if (filter.search) params = params.set('search', filter.search);
    if (filter.topicId) params = params.set('topicId', filter.topicId);
    if (filter.missingAudio) params = params.set('missingAudio', true);
    if (filter.missingImage) params = params.set('missingImage', true);
    return this.http.get<Page<AdminWord>>(`${this.base}/words`, {params});
  }

  importWords(words: WordRequest[]): Observable<WordImportResult> {
    return this.http.post<WordImportResult>(`${this.base}/words/import`, words);
  }

  createWord(request: WordRequest): Observable<AdminWord> {
    return this.http.post<AdminWord>(`${this.base}/words`, request);
  }

  updateWord(id: string, request: WordRequest): Observable<AdminWord> {
    return this.http.put<AdminWord>(`${this.base}/words/${id}`, request);
  }

  deleteWord(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/words/${id}`);
  }

  uploadWordMedia(id: string, file: File, kind: WordMediaKind): Observable<AdminWord> {
    const form = new FormData();
    form.append('file', file);
    form.append('type', kind);
    return this.http.post<AdminWord>(`${this.base}/words/${id}/media`, form);
  }

  // ---- темы ----
  topics(): Observable<Topic[]> {
    return this.http.get<Topic[]>(`${this.base}/topics`);
  }

  createTopic(request: Omit<Topic, 'id'>): Observable<Topic> {
    return this.http.post<Topic>(`${this.base}/topics`, request);
  }

  updateTopic(id: string, request: Omit<Topic, 'id'>): Observable<Topic> {
    return this.http.put<Topic>(`${this.base}/topics/${id}`, request);
  }

  deleteTopic(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/topics/${id}`);
  }

  uploadTopicIcon(file: File): Observable<{url: string}> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<{url: string}>(`${this.base}/topics/icon`, form);
  }

  // ---- курс / юниты / уроки ----
  courses(): Observable<AdminCourse[]> {
    return this.http.get<AdminCourse[]>(`${this.base}/courses`);
  }

  createCourse(request: {title: string; description?: string}): Observable<AdminCourse> {
    return this.http.post<AdminCourse>(`${this.base}/courses`, request);
  }

  publishCourse(id: string, isPublished: boolean): Observable<AdminCourse> {
    return this.http.patch<AdminCourse>(`${this.base}/courses/${id}/publish`, {isPublished});
  }

  units(courseId: string): Observable<AdminUnit[]> {
    return this.http.get<AdminUnit[]>(`${this.base}/courses/${courseId}/units`);
  }

  createUnit(request: {courseId: string; position: number; title: string; description?: string; color?: string}): Observable<AdminUnit> {
    return this.http.post<AdminUnit>(`${this.base}/units`, request);
  }

  deleteUnit(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/units/${id}`);
  }

  updateUnit(id: string, request: Omit<AdminUnit, 'id' | 'published'>): Observable<AdminUnit> {
    return this.http.put<AdminUnit>(`${this.base}/units/${id}`, request);
  }

  publishUnit(id: string, isPublished: boolean): Observable<AdminUnit> {
    return this.http.patch<AdminUnit>(`${this.base}/units/${id}/publish`, {isPublished});
  }

  reorderUnits(items: {id: string; position: number}[]): Observable<void> {
    return this.http.post<void>(`${this.base}/units/reorder`, items);
  }

  lessons(unitId: string): Observable<AdminLesson[]> {
    return this.http.get<AdminLesson[]>(`${this.base}/units/${unitId}/lessons`);
  }

  createLesson(request: {unitId: string; position: number; type: string; title: string; xpReward: number; isFree: boolean}): Observable<AdminLesson> {
    return this.http.post<AdminLesson>(`${this.base}/lessons`, request);
  }

  updateLesson(id: string, request: {unitId: string; position: number; type: string; title: string; xpReward: number; isFree: boolean}): Observable<AdminLesson> {
    return this.http.put<AdminLesson>(`${this.base}/lessons/${id}`, request);
  }

  deleteLesson(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/lessons/${id}`);
  }

  publishLesson(id: string, isPublished: boolean): Observable<AdminLesson> {
    return this.http.patch<AdminLesson>(`${this.base}/lessons/${id}/publish`, {isPublished});
  }

  reorderLessons(items: {id: string; position: number}[]): Observable<void> {
    return this.http.post<void>(`${this.base}/lessons/reorder`, items);
  }

  // ---- конструктор урока ----
  lessonFull(id: string): Observable<AdminLessonFull> {
    return this.http.get<AdminLessonFull>(`${this.base}/lessons/${id}/full`);
  }

  createExercise(lessonId: string, request: {position: number; kind: string; payload: unknown}): Observable<AdminExercise> {
    return this.http.post<AdminExercise>(`${this.base}/lessons/${lessonId}/exercises`, request);
  }

  updateExercise(lessonId: string, exerciseId: string, request: {position: number; kind: string; payload: unknown}): Observable<AdminExercise> {
    return this.http.put<AdminExercise>(`${this.base}/lessons/${lessonId}/exercises/${exerciseId}`, request);
  }

  deleteExercise(lessonId: string, exerciseId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/lessons/${lessonId}/exercises/${exerciseId}`);
  }

  putTip(lessonId: string, request: {title: string; bodyMd: string; examples: unknown}): Observable<AdminTip> {
    return this.http.put<AdminTip>(`${this.base}/lessons/${lessonId}/tip`, request);
  }

  tips(): Observable<AdminTip[]> {
    return this.http.get<AdminTip[]>(`${this.base}/tips`);
  }

  putLessonWords(lessonId: string, wordIds: string[]): Observable<AdminWord[]> {
    return this.http.put<AdminWord[]>(`${this.base}/lessons/${lessonId}/words`, wordIds);
  }

  // ---- алфавит ----
  letters(): Observable<AdminLetter[]> {
    return this.http.get<AdminLetter[]>(`${this.base}/alphabet`);
  }

  uploadLetterAudio(id: string, file: File): Observable<AdminLetter> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<AdminLetter>(`${this.base}/alphabet/${id}/audio`, form);
  }

  // ---- медиа ----
  speakers(): Observable<Speaker[]> {
    return this.http.get<Speaker[]>(`${this.base}/speakers`);
  }

  createSpeaker(request: {name: string; avatarUrl?: string; bio?: string}): Observable<Speaker> {
    return this.http.post<Speaker>(`${this.base}/speakers`, request);
  }

  updateSpeaker(id: string, request: {name: string; avatarUrl?: string | null; bio?: string | null}): Observable<Speaker> {
    return this.http.put<Speaker>(`${this.base}/speakers/${id}`, request);
  }

  deleteSpeaker(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/speakers/${id}`);
  }

  clips(): Observable<AdminClip[]> {
    return this.http.get<AdminClip[]>(`${this.base}/clips`);
  }

  createClip(request: {kind: string; title?: string | null; position?: number | null; speakerId?: string | null; wordId?: string | null; unitId?: string | null; durationMs?: number | null}): Observable<AdminClip> {
    return this.http.post<AdminClip>(`${this.base}/clips`, request);
  }

  updateClip(id: string, request: {kind: string; title?: string | null; position?: number | null; speakerId?: string | null; wordId?: string | null; unitId?: string | null; durationMs?: number | null}): Observable<AdminClip> {
    return this.http.put<AdminClip>(`${this.base}/clips/${id}`, request);
  }

  deleteClip(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/clips/${id}`);
  }

  uploadClipMedia(id: string, file: File, kind: MediaUploadKind): Observable<AdminClip> {
    const form = new FormData();
    form.append('file', file);
    form.append('type', kind); // бэкенд читает @RequestParam("type"); с 'kind' аудио/обложка затирали videoUrl
    return this.http.post<AdminClip>(`${this.base}/clips/${id}/media`, form);
  }

  setClipVideoLink(id: string, url: string): Observable<AdminClip> {
    return this.http.put<AdminClip>(`${this.base}/clips/${id}/video-link`, {url});
  }

  publishClip(id: string, isPublished: boolean): Observable<AdminClip> {
    return this.http.patch<AdminClip>(`${this.base}/clips/${id}/publish`, {isPublished});
  }

  getSubtitles(clipId: string): Observable<ClipSubtitle[]> {
    return this.http.get<ClipSubtitle[]>(`${this.base}/clips/${clipId}/subtitles`);
  }

  putSubtitles(clipId: string, subtitles: ClipSubtitle[]): Observable<void> {
    return this.http.put<void>(`${this.base}/clips/${clipId}/subtitles`, subtitles);
  }

  // ---- пользователи / уведомления ----
  monitoring(id: string): Observable<UserMonitoring> {
    return this.http.get<UserMonitoring>(`${this.base}/users/${id}/monitoring`);
  }

  monitoringHistory<K extends MonitoringHistoryKind>(id: string, kind: K, page = 0, size = MONITORING_PAGE_SIZE): Observable<Page<MonitoringHistoryRows[K]>> {
    const params = new HttpParams().set('kind', kind).set('page', page).set('size', size);
    return this.http.get<Page<MonitoringHistoryRows[K]>>(`${this.base}/users/${id}/monitoring/history`, {params});
  }

  monitoringSession(id: string, sessionId: string, page = 0, size = MONITORING_PAGE_SIZE): Observable<MonitoringSessionDetail> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<MonitoringSessionDetail>(`${this.base}/users/${id}/monitoring/sessions/${sessionId}`, {params});
  }

  monitoringReviewAnswers(id: string, sessionId: string, page = 0, size = MONITORING_PAGE_SIZE): Observable<Page<MonitoringReviewAnswer>> {
    const params = new HttpParams().set('kind', MonitoringHistoryKind.Reviews).set('sessionId', sessionId).set('page', page).set('size', size);
    return this.http.get<Page<MonitoringReviewAnswer>>(`${this.base}/users/${id}/monitoring/history`, {params});
  }

  users(filter: AdminUserFilter, page: number): Observable<Page<AdminUser>> {
    let params = new HttpParams().set('page', page).set('size', ADMIN_PAGE_SIZE);
    if (filter.search) params = params.set('search', filter.search);
    if (filter.role) params = params.set('role', filter.role);
    if (filter.active !== null) params = params.set('active', filter.active);
    if (filter.pro !== null) params = params.set('pro', filter.pro);
    return this.http.get<Page<AdminUser>>(`${this.base}/users`, {params});
  }

  patchUser(id: string, patch: {role?: 'USER' | 'EDITOR'; isActive?: boolean}): Observable<AdminUser> {
    return this.http.patch<AdminUser>(`${this.base}/users/${id}`, patch);
  }

  deleteUser(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/users/${id}`);
  }

  broadcast(title: string, body: string): Observable<void> {
    return this.http.post<void>(`${this.base}/notifications/broadcast`, {title, body});
  }
}
