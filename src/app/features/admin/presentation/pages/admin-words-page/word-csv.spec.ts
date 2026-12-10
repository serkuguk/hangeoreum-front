import {Topic} from '@features/admin/infrastructure/admin.api';
import {MAX_IMPORT_ROWS, WordCsvError, parseCsv, parseWordCsv} from './word-csv';

const topics: Topic[] = [{id: 't-food', code: 'food', title: 'Еда', icon: null}];

describe('word CSV import', () => {
  it('handles quotes, escaped quotes, embedded newlines, CRLF and a BOM', () => {
    expect(parseCsv('﻿a,b\r\n"x, ""y""","line1\nline2"\r\n')).toEqual([['a', 'b'], ['x, "y"', 'line1\nline2']]);
  });

  it('detects the semicolon delimiter Excel uses in Russian locales', () => {
    expect(parseCsv('hangul;translation\n물;вода')).toEqual([['hangul', 'translation'], ['물', 'вода']]);
  });

  it('maps columns by header name, resolves topic codes and reports bad lines', () => {
    const csv = [
      'translation,hangul,romanization,topic,exampleKo',
      'вода,물,mul,FOOD,물 주세요',
      'кофе,커피,keopi,,',
      ',빵,ppang,food,',
      'дом,집,jip,house,',
      '',
    ].join('\n');
    expect(parseWordCsv(csv, topics)).toEqual({
      rows: [
        {hangul: '물', romanization: 'mul', translation: 'вода', partOfSpeech: null, topicId: 't-food',
          exampleKo: '물 주세요', exampleTranslation: null, grammarNote: null},
        {hangul: '커피', romanization: 'keopi', translation: 'кофе', partOfSpeech: null, topicId: null,
          exampleKo: null, exampleTranslation: null, grammarNote: null},
      ],
      issues: [
        {line: 4, error: WordCsvError.RequiredEmpty},
        {line: 5, error: WordCsvError.UnknownTopic, value: 'house'},
      ],
    });
  });

  it('rejects files without the required columns or above the row limit', () => {
    expect(parseWordCsv('hangul,translation\n물,вода', topics).issues)
      .toEqual([{line: 1, error: WordCsvError.MissingColumns, value: 'romanization'}]);
    const big = 'hangul,romanization,translation\n' + Array.from({length: MAX_IMPORT_ROWS + 1}, (_, i) => `w${i},r,t`).join('\n');
    expect(parseWordCsv(big, topics)).toEqual({rows: [], issues: [{line: 1, error: WordCsvError.TooManyRows, value: '1000'}]});
  });
});
