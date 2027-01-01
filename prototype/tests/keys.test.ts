import { expect, test } from 'vitest';
import { commandOf } from '../src/app/keys.ts';

test('boost keys work on any layout and on the number pad', () => {
  expect(commandOf({ key: '1', code: 'Digit1' })).toEqual({ boost: [0, 0] });
  expect(commandOf({ key: '2', code: 'Numpad2' })).toEqual({ boost: [0, 1] });
  expect(commandOf({ key: 'ç', code: 'Digit9' })).toEqual({ boost: [1, 0] }); // French keyboard, no Shift
  expect(commandOf({ key: '0', code: 'Digit0' })).toEqual({ boost: [1, 1] });
  expect(commandOf({ key: '9', code: '' })).toEqual({ boost: [1, 0] }); // some on-screen keyboards send no code
});

test('the other keys', () => {
  expect(commandOf({ key: 'C', code: 'KeyC' })).toBe('camera');
  expect(commandOf({ key: 'v', code: 'KeyV' })).toBe('layout');
  expect(commandOf({ key: 'Escape', code: 'Escape' })).toBe('skip');
  expect(commandOf({ key: '3', code: 'Digit3' })).toBeNull();
});
