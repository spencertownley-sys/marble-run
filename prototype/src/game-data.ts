import marbles from '../../data/marbles.json';
import obstacles from '../../data/obstacles.json';
import physics from '../../data/physics.json';
import rules from '../../data/rules.json';
import stats from '../../data/stats.json';
import surfaces from '../../data/surfaces.json';
import levels from '../../data/levels.json';
import type { GameData } from './sim/data.ts';

/** The same files the Node tools read, bundled into the page. */
export const gameData: GameData = { stats, marbles, surfaces, obstacles, physics, rules };
const files = import.meta.glob<string>('../../data/tracks/*.mrtrack', { query: '?raw', import: 'default', eager: true });
/** Every built-in level, easiest first, as the text of its track file. */
export const levelFiles = levels.map((id) => ({ id, text: files[`../../data/tracks/${id}.mrtrack`]! }));
