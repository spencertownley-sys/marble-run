/** The piece library: what settings each piece takes, their limits, and how each turns into geometry. */
import {
  add, clamp, cross, dcos, dsin, dtanDeg, lerp, mad, normalize, PI, radians, scale, smooth, type V3,
} from './dmath.ts';

/** The only place real centimeters become 10x-scale meters. */
const WORLD_PER_CM = 0.1;
export const cm = (v: number): number => v * WORLD_PER_CM;
/** Files are z-up centimeters; the world is y-up. */
export const toWorld = (p: V3): V3 => [cm(p[0]), cm(p[2]), -cm(p[1])];
export const toFile = (p: V3): V3 => [p[0] / WORLD_PER_CM, -p[2] / WORLD_PER_CM, p[1] / WORLD_PER_CM];

export type Settings = Record<string, number>;

export interface PieceData {
  uid: number;
  type: string;
  material: string;
  pos: V3;
  rot: V3;
  from?: number;
  color?: string;
  settings?: Settings;
}

/** One cross-section of a channel: center of the floor, the three directions, and its size. */
export interface Ring {
  c: V3;
  t: V3;
  right: V3;
  up: V3;
  half: number;
  wall: number;
  s: number;
  piece: number;
  surface: string;
}

export interface SweepSection {
  kind: 'sweep';
  rings: Ring[];
  capStart: boolean;
  capEnd: boolean;
}

export interface FunnelSection {
  kind: 'funnel';
  piece: number;
  surface: string;
  /** Center of the bowl at rim height. */
  center: V3;
  /** Direction marbles arrive in, and the direction from the center to where they touch the rim. */
  along: V3;
  outward: V3;
  rim: number;
  hole: number;
  gradeRim: number;
  gradeHole: number;
  mouthHalf: number;
  wall: number;
  tube: number;
  s0: number;
  s1: number;
}

export type Section = SweepSection | FunnelSection;

export interface Peg {
  base: V3;
  up: V3;
  powered: boolean;
  piece: number;
}

export interface Spinner {
  base: V3;
  t: V3;
  right: V3;
  up: V3;
  piece: number;
}

export interface Exit {
  pos: V3;
  yaw: number;
}

interface Limit {
  def: number;
  min: number;
  max: number;
}
const n = (def: number, min: number, max: number): Limit => ({ def, min, max });

const CHANNEL = 6.5;
const sweepLimits = (over: Record<string, Limit> = {}): Record<string, Limit> => ({
  length: n(30, 2, 3000),
  radius: n(0, 0, 100),
  angle: n(0, -1440, 1440),
  slopeIn: n(4, -20, 60),
  slopeOut: n(4, -20, 60),
  widthIn: n(CHANNEL, 3, 40),
  width: n(CHANNEL, 3, 40),
  widthOut: n(CHANNEL, 3, 40),
  taperIn: n(10, 1, 200),
  taperOut: n(10, 1, 200),
  bank: n(0, 0, 60),
  wall: n(2.6, 1, 10),
  ...over,
});

export const PIECES: Record<string, Record<string, Limit>> = {
  start_gate: sweepLimits({
    length: n(14, 8, 60), slopeIn: n(8, -20, 60), slopeOut: n(8, -20, 60),
    widthIn: n(18, 16, 40), width: n(18, 16, 40), widthOut: n(18, 3, 40),
  }),
  straight: sweepLimits(),
  ramp: sweepLimits(),
  curve: sweepLimits({ radius: n(18, 5, 100), angle: n(90, -1440, 1440) }),
  banked_curve: sweepLimits({ radius: n(18, 5, 100), angle: n(90, -1440, 1440), bank: n(22, 0, 60) }),
  peg_field: sweepLimits({
    length: n(50, 20, 200), width: n(18, 8, 40), taperIn: n(10, 1, 100), taperOut: n(16, 1, 100), wall: n(4, 1, 10),
    rows: n(6, 1, 30), rowGap: n(4, 2, 20), pegGap: n(3.6, 2.6, 20), pegStart: n(12, 0, 200), poweredEvery: n(4, 0, 100),
  }),
  spinner: sweepLimits({ length: n(36, 15, 200), width: n(15, 8, 40), taperIn: n(10, 1, 100), taperOut: n(12, 1, 100), wall: n(4, 1, 10) }),
  swirl_funnel: {
    rim: n(15, 8, 60), hole: n(2.7, 1.8, 10), gradeRim: n(0.2, 0.02, 3), gradeHole: n(1.4, 0.05, 5),
    turn: n(1, -1, 1), widthIn: n(CHANNEL, 3, 40), wall: n(3.2, 1, 10), tube: n(1.5, 0.5, 20), gap: n(3.2, 2, 20),
    exitTurn: n(0, -360, 360), catchLength: n(20, 10, 100), catchWidth: n(9.5, 6, 40), catchWall: n(5.5, 2, 12),
    slopeOut: n(5, -20, 60), widthOut: n(CHANNEL, 3, 40), progressLength: n(40, 1, 500),
  },
  finish_line: sweepLimits({
    length: n(45, 20, 200), width: n(18, 3, 40), widthOut: n(18, 3, 40), taperIn: n(14, 1, 100),
    slopeIn: n(3, -20, 60), slopeOut: n(1, -20, 60), wall: n(3.2, 1, 10), lineAt: n(4, 0.5, 100),
  }),
};

export function settingsOf(piece: PieceData): Settings {
  const limits = PIECES[piece.type]!;
  const out: Settings = {};
  for (const key in limits) out[key] = piece.settings?.[key] ?? limits[key]!.def;
  return out;
}

const heading = (yawDeg: number): V3 => [dcos(radians(yawDeg)), 0, -dsin(radians(yawDeg))];
const UP: V3 = [0, 1, 0];

export interface Built {
  sections: Section[];
  exit: Exit;
  pegs: Peg[];
  spinners: Spinner[];
  /** Where the finish plane is, for a finish line. */
  finishS: number | null;
}

/** A channel following a straight line or an arc, with changing slope, width and banking. */
function buildSweep(piece: PieceData, index: number, set: Settings, s0: number): { rings: Ring[]; exit: Exit } {
  const start = toWorld(piece.pos);
  const yaw0 = piece.rot[1];
  const arc = set.radius! > 0 && set.angle! !== 0;
  const radius = cm(set.radius!);
  const turn = set.angle! >= 0 ? 1 : -1;
  const len = arc ? (Math.abs(set.angle!) * PI * radius) / 180 : cm(set.length!);
  const gIn = dtanDeg(set.slopeIn!);
  const gOut = dtanDeg(set.slopeOut!);
  const steady = set.widthIn === set.width && set.width === set.widthOut && gIn === gOut;
  const spacing = arc ? cm(1) : steady ? cm(5) : cm(1.5);
  const count = Math.max(2, Math.ceil(len / spacing));
  const left0 = cross(UP, heading(yaw0));
  const center = arc ? mad(start, left0, radius * turn) : start;
  const rings: Ring[] = [];
  let s = s0;

  for (let i = 0; i <= count; i++) {
    const u = i / count;
    const h = len * u;
    const yaw = arc ? yaw0 + set.angle! * u : yaw0;
    const dir = heading(yaw);
    const flat: V3 = arc ? mad(center, cross(UP, dir), -radius * turn) : mad(start, dir, h);
    const c: V3 = [flat[0], start[1] - (gIn * h + ((gOut - gIn) * h * h) / (2 * len)), flat[2]];
    const grade = lerp(gIn, gOut, u);
    const t = normalize([dir[0], -grade, dir[2]]);
    let right = normalize(cross(t, UP));
    let up = cross(right, t);
    if (set.bank! > 0 && arc) {
      // Lean into the turn: the outside edge rises, easing in and out over the first and last quarter.
      const lean = radians(set.bank! * smooth(u * 4) * smooth((1 - u) * 4)) * turn;
      const r2 = add(scale(right, dcos(lean)), scale(up, dsin(lean)));
      up = add(scale(up, dcos(lean)), scale(right, -dsin(lean)));
      right = r2;
    }
    const hCm = h / WORLD_PER_CM;
    const lenCm = len / WORLD_PER_CM;
    const wIn = lerp(set.widthIn!, set.width!, smooth(hCm / set.taperIn!));
    const wOut = lerp(set.widthOut!, set.width!, smooth((lenCm - hCm) / set.taperOut!));
    const mid = set.width!;
    const width = wIn + wOut - mid;
    if (i > 0) {
      const p = rings[i - 1]!.c;
      const dx = c[0] - p[0], dy = c[1] - p[1], dz = c[2] - p[2];
      s += Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    rings.push({ c, t, right, up, half: cm(width) / 2, wall: cm(set.wall!), s, piece: index, surface: piece.material });
  }
  return { rings, exit: { pos: toFile(rings[count]!.c), yaw: arc ? yaw0 + set.angle! : yaw0 } };
}

/** The cross-section at distance `s` along a sweep, blended between its two neighbors. */
export function ringAt(rings: Ring[], s: number): Ring {
  let i = 0;
  while (i < rings.length - 2 && rings[i + 1]!.s < s) i++;
  const a = rings[i]!;
  const b = rings[i + 1]!;
  const u = clamp((s - a.s) / (b.s - a.s), 0, 1);
  return { ...a, c: add(a.c, scale([b.c[0] - a.c[0], b.c[1] - a.c[1], b.c[2] - a.c[2]], u)), half: lerp(a.half, b.half, u), s };
}

function buildPegs(rings: Ring[], set: Settings, piece: number): Peg[] {
  const pegs: Peg[] = [];
  const s0 = rings[0]!.s;
  let count = 0;
  for (let row = 0; row < set.rows!; row++) {
    const ring = ringAt(rings, s0 + cm(set.pegStart! + row * set.rowGap!));
    const gap = cm(set.pegGap!);
    const offset = row % 2 === 0 ? 0 : gap / 2;
    // Leave room for a marble to pass between the last peg and the rounded wall corner.
    const reach = ring.half - cm(2.9);
    for (let k = -20; k <= 20; k++) {
      const x = k * gap + offset;
      if (Math.abs(x) > reach) continue;
      count++;
      const powered = set.poweredEvery! > 0 && count % set.poweredEvery! === 0;
      pegs.push({ base: mad(ring.c, ring.right, x), up: ring.up, powered, piece });
    }
  }
  return pegs;
}

/** How far the bowl has dropped below the rim at distance r from the middle. */
export function bowlDrop(f: FunnelSection, r: number): number {
  const span = f.rim - f.hole;
  const q = clamp((f.rim - r) / span, 0, 1);
  return span * (f.gradeRim * q + ((f.gradeHole - f.gradeRim) * q * q * q) / 3);
}

function buildFunnel(piece: PieceData, index: number, set: Settings, s0: number): { sections: Section[]; exit: Exit } {
  const entry = toWorld(piece.pos);
  const along = heading(piece.rot[1]);
  const turn = set.turn! >= 0 ? 1 : -1;
  const outward = scale(cross(UP, along), -turn);
  const rim = cm(set.rim!);
  const mouthHalf = cm(set.widthIn!) / 2;
  const inner = rim - 2 * mouthHalf;
  const mouth = Math.sqrt(rim * rim - inner * inner);
  const center = add(mad(mad(entry, along, mouth), outward, -(rim - mouthHalf)), [0, -cm(0.1), 0]);
  const funnel: FunnelSection = {
    kind: 'funnel', piece: index, surface: piece.material, center, along, outward, rim,
    hole: cm(set.hole!), gradeRim: set.gradeRim!, gradeHole: set.gradeHole!, mouthHalf,
    wall: cm(set.wall!), tube: cm(set.tube!), s0, s1: s0 + cm(set.progressLength!),
  };
  const yaw = piece.rot[1] + set.exitTurn!;
  const back = cm(set.catchWidth!) / 2;
  const floorY = center[1] - bowlDrop(funnel, funnel.hole) - funnel.tube - cm(set.gap!);
  // The catcher starts behind the hole, so its floor is a little higher there.
  const steep = 9;
  const start: V3 = [center[0], floorY + back * dtanDeg(steep), center[2]];
  const catcher = buildSweep(
    { ...piece, pos: toFile(mad(start, heading(yaw), -back)), rot: [0, yaw, 0] },
    index,
    {
      ...Object.fromEntries(Object.entries(PIECES.straight!).map(([k, l]) => [k, l.def])),
      length: set.catchLength!, slopeIn: steep, slopeOut: set.slopeOut!,
      widthIn: set.catchWidth!, width: set.catchWidth!, widthOut: set.widthOut!,
      taperIn: 1, taperOut: set.catchLength! - set.catchWidth!, wall: set.catchWall!,
    },
    funnel.s1,
  );
  // Walls step down to normal height once marbles are clear of the tube.
  for (const r of catcher.rings) {
    const past = (r.s - funnel.s1) / WORLD_PER_CM - set.catchWidth!;
    r.wall = cm(lerp(set.catchWall!, 2.6, smooth(past / 8)));
  }
  return { sections: [funnel, { kind: 'sweep', rings: catcher.rings, capStart: true, capEnd: false }], exit: catcher.exit };
}

export function buildPiece(piece: PieceData, index: number, s0: number): Built {
  const set = settingsOf(piece);
  if (piece.type === 'swirl_funnel') return { ...buildFunnel(piece, index, set, s0), pegs: [], spinners: [], finishS: null };
  const { rings, exit } = buildSweep(piece, index, set, s0);
  const section: SweepSection = { kind: 'sweep', rings, capStart: piece.type === 'start_gate', capEnd: piece.type === 'finish_line' };
  const mid = ringAt(rings, (s0 + rings[rings.length - 1]!.s) / 2);
  return {
    sections: [section],
    exit,
    pegs: piece.type === 'peg_field' ? buildPegs(rings, set, index) : [],
    spinners: piece.type === 'spinner' ? [{ base: mid.c, t: mid.t, right: mid.right, up: mid.up, piece: index }] : [],
    finishS: piece.type === 'finish_line' ? s0 + cm(set.lineAt!) : null,
  };
}
