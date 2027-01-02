import { expect, test } from 'vitest';
import { commandOf } from '../src/app/keys.ts';

test('each key does one thing, with or without Shift', () => {
  const key = (k: string) => commandOf({ key: k });
  expect(['C', 'v', 'p', 'Escape', ' '].map(key)).toEqual(['camera', 'layout', 'pause', 'pause', 'skip']);
  expect(key('3')).toBeNull();
});
