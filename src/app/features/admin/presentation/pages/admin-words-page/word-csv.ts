import {Topic, WordRequest} from '@features/admin/infrastructure/admin.api';

export const WORD_CSV_COLUMNS = [
  'hangul', 'romanization', 'translation', 'partOfSpeech', 'topic', 'exampleKo', 'exampleTranslation', 'grammarNote',
] as const;
const REQUIRED_COLUMNS = ['hangul', 'romanization', 'translation'] as const;
export const MAX_IMPORT_ROWS = 1000;

export const WordCsvError = {
  MissingColumns: 'missingColumns',
  RequiredEmpty: 'requiredEmpty',
  UnknownTopic: 'unknownTopic',
  TooManyRows: 'tooManyRows',
} as const;
export type WordCsvError = typeof WordCsvError[keyof typeof WordCsvError];

export interface WordCsvIssue {
  /** 1-based line in the file, header = 1 */
  line: number;
  error: WordCsvError;
  value?: string;
}

export interface WordCsvResult {
  rows: WordRequest[];
  issues: WordCsvIssue[];
}

/** RFC 4180 records; Excel with a Russian locale writes ';' instead of ','. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, '');
  const firstLine = source.slice(0, source.search(/\r?\n|$/));
  const delimiter = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      record.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field || record.length) {
    record.push(field);
    records.push(record);
  }
  return records;
}

export function parseWordCsv(text: string, topics: Topic[]): WordCsvResult {
  const [header = [], ...records] = parseCsv(text);
  const columns = header.map(name => name.trim());
  const missing = REQUIRED_COLUMNS.filter(name => !columns.includes(name));
  if (missing.length) return {rows: [], issues: [{line: 1, error: WordCsvError.MissingColumns, value: missing.join(', ')}]};

  const topicByCode = new Map(topics.map(topic => [topic.code.toLowerCase(), topic.id]));
  const rows: WordRequest[] = [];
  const issues: WordCsvIssue[] = [];
  records.forEach((record, index) => {
    const line = index + 2;
    if (record.every(value => !value.trim())) return;
    const cell = (name: string) => record[columns.indexOf(name)]?.trim() ?? '';
    const optional = (name: string) => cell(name) || null;
    if (REQUIRED_COLUMNS.some(name => !cell(name))) {
      issues.push({line, error: WordCsvError.RequiredEmpty});
      return;
    }
    const topicCode = cell('topic');
    const topicId = topicCode ? topicByCode.get(topicCode.toLowerCase()) : null;
    if (topicId === undefined) {
      issues.push({line, error: WordCsvError.UnknownTopic, value: topicCode});
      return;
    }
    rows.push({
      hangul: cell('hangul'), romanization: cell('romanization'), translation: cell('translation'),
      partOfSpeech: optional('partOfSpeech'), topicId, exampleKo: optional('exampleKo'),
      exampleTranslation: optional('exampleTranslation'), grammarNote: optional('grammarNote'),
    });
  });
  if (rows.length > MAX_IMPORT_ROWS) {
    return {rows: [], issues: [{line: 1, error: WordCsvError.TooManyRows, value: String(MAX_IMPORT_ROWS)}]};
  }
  return {rows, issues};
}
