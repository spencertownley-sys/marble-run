/** Shapes of the tuning files in /data. The sim is handed these; it never reads files itself. */

export type StatName = 'heft' | 'roll' | 'grip' | 'bounce';
export type Stats = Record<StatName, number>;

export interface StatsFile {
  pointsPerMarble: number;
  levels: {
    massGrams: number[];
    rollingResistance: number[];
    friction: number[];
    restitution: number[];
  };
}

export interface MarbleDef {
  id: string;
  name: string;
  goodAt: string;
  stats: Stats;
  look: { base: string; swirl: string; pattern: string };
}

export interface Surface {
  friction: number;
  rolling: number;
}

export interface BoostDef {
  id: string;
  name: string;
  starter: boolean;
  does: string;
  seconds?: number;
  massMultiplier?: number;
}

export interface BoostsFile {
  catchUp: { atLead: number; atMax: number; maxGapSeconds: number };
  list: BoostDef[];
}

export interface ObstaclesFile {
  spinner: {
    armHalfLengthCm: number;
    armHalfThicknessCm: number;
    armHeightCm: number;
    armMassGrams: number;
    turnsPerSecond: number;
    motorStrength: number;
  };
  pegs: {
    radiusCm: number;
    heightCm: number;
    poweredKick: number;
    poweredCooldownSeconds: number;
  };
}

export interface PhysicsFile {
  stepsPerSecond: number;
  gravity: number;
  marbleRadiusCm: number;
  airDrag: number;
  rollingFadeSpeed: number;
  /** Physics updates inside each game step. Rapier won't turn a ball more than about 43 degrees per update. */
  halfSteps: number;
  solverIterations: number;
  /** How close things get before the engine checks for contact. Smaller is faster. */
  contactMargin: number;
}

export interface RulesFile {
  racers: number;
  stuckSeconds: number;
  stuckDistanceCm: number;
  nudgesBeforeReset: number;
  resetsBeforeOut: number;
  nudgeSpeed: number;
  maxRaceSeconds: number;
  deadHeatSeconds: number;
  photoFinishSeconds: number;
  leadChangeHoldSeconds: number;
  trackMinFinishRate: number;
}

export interface GameData {
  stats: StatsFile;
  marbles: MarbleDef[];
  surfaces: Record<string, Surface>;
  boosts: BoostsFile;
  obstacles: ObstaclesFile;
  physics: PhysicsFile;
  rules: RulesFile;
}
