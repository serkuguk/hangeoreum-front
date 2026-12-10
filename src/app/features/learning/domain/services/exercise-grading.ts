import {ChoiceOption, MatchSide} from '../entities/exercise.entity';

export interface Feedback {
  values: string[];
  correct: boolean;
  expected?: string;
  note?: string;
  mistakes?: number;
}

export function gradeChoice(option: ChoiceOption, options: ChoiceOption[]): Feedback {
  const correct = !!option.correct;
  return {correct, values: [String(options.indexOf(option))], expected: correct ? undefined : options.find(o => o.correct)?.text};
}

export function gradeExactAnswer(actual: string, expected: string): Feedback {
  const correct = actual === expected;
  return {correct, values: [actual], expected: correct ? undefined : expected};
}

export function gradeWordOrder(actual: string[], expected: string[]): Feedback {
  return gradeExactAnswer(actual.join(' '), expected.join(' '));
}

export function gradeTypedAnswer(actual: string, expected: string): Feedback {
  // NFC keeps decomposed Hangul from IME equivalent to composed syllables.
  const normalize = (value: string) => value.normalize('NFC').replace(/\s+/g, ' ').trim();
  const correct = normalize(actual) === normalize(expected);
  return {correct, values: [actual], expected: correct ? undefined : expected};
}

export function isMatchingPair(
  first: {pairIndex: number; side: MatchSide},
  second: {pairIndex: number; side: MatchSide},
): boolean {
  return first.pairIndex === second.pairIndex && first.side !== second.side;
}

export function gradeMatch(mistakes: number, matches: string[]): Feedback {
  return {correct: mistakes === 0, values: matches};
}
