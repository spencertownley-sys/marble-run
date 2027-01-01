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
    /** Share of the sideways force beyond what a marble can hold that is lost as drag. Set by Grip. */
    cornerLoss: number[];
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
  /** Tailwind: how fast the wind blows, and its pull in newtons for each unit of speed the marble is short of it. */
  windSpeed?: number;
  windForce?: number;
  /** Bounce Save: the most it can push, in 10x-world newton seconds. */
  push?: number;
  /** Grip: the most sideways hold, in newtons, and the share of cornering loss it cancels. */
  hold?: number;
  cornerLossCut?: number;
  /** Bounce Save: how hard a landing has to be, and the share of speed it aims to keep. */
  hardLanding?: number;
  keep?: number;
  /** When the button glows. */
  openRoadCm?: number;
  clearAheadCm?: number;
  slowerThan?: number;
  leadCm?: number;
  hardTurnDegrees?: number;
  nearDrop?: number;
  fasterThan?: number;
  /** Doing less than this counts as wasted. */
  wastedBelow?: number;
}

export interface BoostsFile {
  catchUp: { atLead: number; atMax: number; maxGapSeconds: number };
  bots: { readingShare: number; reactionMin: number; reactionMax: number };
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
    /** How much of the kick also goes down the course. */
    poweredForward: number;
    poweredCooldownSeconds: number;
    friction: number;
  };
}

export interface PhysicsFile {
  stepsPerSecond: number;
  gravity: number;
  marbleRadiusCm: number;
  airDrag: number;
  rollingFadeSpeed: number;
  /** Sideways pull in a curve that any marble can hold without losing speed. */
  cornerFree: number;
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
