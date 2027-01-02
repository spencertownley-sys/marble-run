import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { GameData } from '../src/sim/data.ts';

export const dataDir = resolve(import.meta.dirname, '../../data');

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(resolve(dataDir, name), 'utf8')) as T;
}

export function loadGameData(): GameData {
  return {
    stats: readJson('stats.json'),
    marbles: readJson('marbles.json'),
    surfaces: readJson('surfaces.json'),
    obstacles: readJson('obstacles.json'),
    physics: readJson('physics.json'),
    rules: readJson('rules.json'),
  };
}

export function loadTrackText(name: string): string {
  return readFileSync(resolve(dataDir, 'tracks', `${name}.mrtrack`), 'utf8');
}

/** Every built-in track, by file name. */
export const trackIds = (): string[] => readdirSync(resolve(dataDir, 'tracks')).filter((f) => f.endsWith('.mrtrack')).map((f) => f.slice(0, -8)).sort();
