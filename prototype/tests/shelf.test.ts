import { expect, test } from 'vitest';
import { Shelf } from '../src/app/shelf.ts';

const KEY = 'marble-run tracks';
/** Storage shared by every browser tab, like the real one. */
function box(start: Record<string, string> = {}) {
  const held = new Map(Object.entries(start));
  return { held, getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v), removeItem: (k: string) => void held.delete(k) };
}
const track = (id: string, text = 'x') => ({ id, name: id, text });
const ids = (s: Shelf): string[] => s.tracks.map((t) => t.id).sort();

test('two open tabs keep each other’s tracks', () => {
  const store = box();
  const one = new Shelf(store);
  const two = new Shelf(store);
  one.put(track('a'));
  two.put(track('b'));
  one.put(track('a', 'newer'));
  expect(ids(one)).toEqual(['a', 'b']);
  expect(ids(two)).toEqual(['a', 'b']);
  expect(two.get('a')?.text).toBe('newer');
  two.remove('a');
  expect(ids(one)).toEqual(['b']);
});

test('opening the game never changes what is saved', () => {
  for (const junk of ['[{"id":"a","name":"A","te', '[{"id":"a"}]', JSON.stringify([track('a')])]) {
    const store = box({ [KEY]: junk });
    expect(new Shelf(store).keeps).toBe(true);
    expect([...store.held]).toEqual([[KEY, junk]]);
  }
});

test('a damaged shelf is set aside before the first save, not wiped', () => {
  const junk = '[{"id":"a","name":"A","te';
  const store = box({ [KEY]: junk });
  new Shelf(store).put(track('b'));
  expect([...store.held.values()]).toContain(junk);
  expect(ids(new Shelf(store))).toEqual(['b']);
});

test('tracks last until the page closes when the browser is full, and are saved once there is room', () => {
  const store = box({ [KEY]: JSON.stringify([track('old')]) });
  let room = false;
  const shelf = new Shelf({ ...store, setItem: (k, v) => { if (!room) throw new Error('full'); store.setItem(k, v); } });
  shelf.put(track('new'));
  expect(shelf.keeps).toBe(false);
  expect(ids(shelf)).toEqual(['new', 'old']);
  room = true;
  shelf.put(track('newer'));
  expect(shelf.keeps).toBe(true);
  expect(ids(new Shelf(store))).toEqual(['new', 'newer', 'old']);
});
