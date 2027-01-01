import boosts from '../../data/boosts.json';
import marbles from '../../data/marbles.json';
import obstacles from '../../data/obstacles.json';
import physics from '../../data/physics.json';
import rules from '../../data/rules.json';
import stats from '../../data/stats.json';
import surfaces from '../../data/surfaces.json';
import kitchenTable from '../../data/tracks/kitchen-table.mrtrack?raw';
import type { GameData } from './sim/data.ts';

/** The same files the Node tools read, bundled into the page. */
export const gameData: GameData = { stats, marbles, surfaces, boosts, obstacles, physics, rules };
export const trackText = kitchenTable;
