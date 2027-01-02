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
    /** Powered pegs are springy themselves. Plain ones are as lively as the marble that hits them. */
    poweredRestitution: number;
    friction: number;
    /** Below this speed, a marble leaning on a peg is pushed off sideways this hard, in meters per second squared. */
    rollOffBelow: number;
    rollOff: number;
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
  obstacles: ObstaclesFile;
  physics: PhysicsFile;
  rules: RulesFile;
}
