import { expect, test } from 'vitest';
import type { FinalCard } from '../src/app/contract.ts';
import { addRace, feedbackText, load, nothingSaved, raceLog, save, shouldAsk } from '../src/ui/feedback.ts';
import { clockText, isDeadHeat } from '../src/ui/format.ts';
import { headline } from '../src/ui/results.ts';
import { loadGameData } from '../tools/node-data.ts';

const { marbles } = loadGameData();
const card = (players: number): FinalCard => ({ trackName: 'Test Track', own: false, results: [3, 0, 5].map((racer, i) => ({ racer, place: i + 1, status: 'finished', seconds: 28.5 + i * 0.25 })),
  players: [{ marble: 0 }, { marble: 3 }].slice(0, players),
  margin: 0.25,
});

test('the message carries the answer, and the results', () => {
  const saved = nothingSaved();
  addRace(saved, raceLog(card(1), marbles));
  addRace(saved, raceLog(card(2), marbles));
  expect(feedbackText({ again: 'Yes', moment: ' the peg\nfield ', name: 'Sam' }, saved)).toBe([
    'Marble Run feedback',
    'Want to go again? Yes',
    'Best or worst moment: the peg field',
    'From: Sam',
    'Build: not built',
    'Races on this computer: 2',
    'Race 1 on Test Track, top two 0.250 s apart',
    '  Steady: 2nd, 28.750 s (0.250 behind)',
    'Race 2 on Test Track, top two 0.250 s apart',
    '  P1 Steady: 2nd, 28.750 s (0.250 behind)',
    '  P2 Gecko: 1st, 28.500 s',
  ].join('\n'));
});

test('optional lines are left out, and a marble that never finished says so', () => {
  const saved = nothingSaved();
  const c = card(1);
  c.results = [{ racer: 3, place: 1, status: 'finished', seconds: 28.5 }, { racer: 0, place: 2, status: 'out', seconds: null }];
  c.margin = null;
  addRace(saved, raceLog(c, marbles));
  const text = feedbackText({ again: 'No', moment: '  ', name: '' }, saved);
  expect(text).not.toMatch(/moment|From/);
  expect(text).toContain('Race 1 on Test Track\n  Steady: did not finish');
});

test('a long session keeps its race count and true race numbers', () => {
  const saved = nothingSaved();
  for (let i = 0; i < 25; i++) addRace(saved, raceLog(card(1), marbles));
  expect(saved.races).toHaveLength(20);
  const text = feedbackText({ again: 'Maybe', moment: '', name: '' }, saved);
  expect(text).toContain('Races on this computer: 25\nThe last 10:\nRace 16 on Test Track,');
  expect(text).toContain('\nRace 25 on Test Track,');
  expect(text).not.toContain('Race 15 on');
});

test('asks after every third race until someone answers', () => {
  const saved = nothingSaved();
  const race = raceLog(card(1), marbles);
  const asked = [1, 2, 3, 4, 5, 6].map(() => { addRace(saved, race); return shouldAsk(saved); });
  expect(asked).toEqual([false, false, true, false, false, true]);
  saved.answers.push({ again: 'Yes', moment: '', name: '' });
  for (let i = 0; i < 3; i++) addRace(saved, race);
  expect(shouldAsk(saved)).toBe(false);
});

test('each build keeps its own numbers and says which it is', () => {
  const kept = new Map<string, string>();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  const saved = nothingSaved();
  addRace(saved, raceLog(card(1), marbles));
  save(saved, store, 'build A');
  expect(load(store, 'build B')).toEqual(nothingSaved());
  expect(load(store, 'build A')).toEqual(saved);
  expect(feedbackText({ again: 'Yes', moment: '', name: '' }, saved)).toContain('\nBuild: ');
});

test('saving survives a reload, and a browser that refuses is fine', () => {
  const kept = new Map<string, string>();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  const saved = nothingSaved();
  addRace(saved, raceLog(card(2), marbles));
  saved.answers.push({ again: 'Yes', moment: '', name: 'Sam' });
  expect(save(saved, store)).toBe(true);
  expect(load(store)).toEqual(saved);

  const refuse = () => { throw new Error('blocked'); };
  expect(save(saved, { setItem: refuse })).toBe(false);
  expect(load({ getItem: refuse })).toEqual(nothingSaved());
  // No `window` here at all, which is the worst case.
  expect(load()).toEqual(nothingSaved());
  expect(save(saved)).toBe(false);
  for (const junk of ['{', 'null', '7', '{"played":"x"}']) expect(load({ getItem: () => junk })).toEqual(nothingSaved());
});

test('headlines say who won', () => {
  expect(headline(card(1), marbles)).toEqual({ title: 'Gecko wins', line: 'By 0.250 seconds. You came 2nd.' });
  expect(headline(card(2), marbles)).toEqual({ title: 'Player 2 wins', line: 'By 0.250 seconds. Player 1 came 2nd.' });
  const won = { ...card(1), players: [{ marble: 3 }] };
  expect(headline(won, marbles)).toEqual({ title: 'You win', line: 'By 0.250 seconds.' });
  expect(headline({ ...card(1), margin: 0.0004 }, marbles).title).toBe('Dead heat');
  expect(headline({ ...card(1), results: [{ racer: 0, place: 1, status: 'out', seconds: null }], margin: null }, marbles).title).toBe('Nobody finished');
});

test('times read well', () => {
  expect(clockText(5.52)).toBe('0:05.5');
  expect(clockText(59.96)).toBe('1:00.0');
  expect([0.00049, 0.0005].map(isDeadHeat)).toEqual([true, false]);
});
