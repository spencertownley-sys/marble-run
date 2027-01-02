import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ObstaclesFile } from '../sim/data.ts';
import type { V3 } from '../sim/dmath.ts';
import { funnelMesh, place, profile } from '../sim/mesh.ts';
import { cm, ringAt, type Ring, type Section, type SweepSection } from '../sim/pieces.ts';
import type { Track } from '../sim/track.ts';
import { groundUnder, type Solid } from './scenery.ts';
import { checkerTexture, woodTexture } from './textures.ts';

const THICK = cm(0.5);

/** Collects strips of quads into one geometry with texture coordinates in world units. */
class Strips {
  private pos: number[] = [];
  private uv: number[] = [];
  private index: number[] = [];

  /** `rows[i][j]`: i runs along the track, j across it. */
  add(rows: V3[][], along: number[]): void {
    const base = this.pos.length / 3;
    const w = rows[0]!.length;
    rows.forEach((row, i) => {
      let v = 0;
      row.forEach((p, j) => {
        if (j > 0) v += Math.hypot(p[0] - row[j - 1]![0], p[1] - row[j - 1]![1], p[2] - row[j - 1]![2]);
        this.pos.push(...p);
        this.uv.push(along[i]! * 0.25, v * 0.8);
      });
    });
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < w - 1; j++) {
        const a = base + i * w + j;
        this.index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

/** A solid-looking channel: the surface marbles touch, plus an outside and two rims. */
function channel(rings: Ring[], openStart: boolean, openEnd: boolean): THREE.BufferGeometry {
  const strips = new Strips();
  const along = rings.map((r) => r.s);
  const shell = (r: Ring): [V3, V3, V3, V3] => [
    place(r, r.half + THICK, r.wall), place(r, r.half + THICK, -THICK),
    place(r, -r.half - THICK, -THICK), place(r, -r.half - THICK, r.wall),
  ];
  strips.add(rings.map((r) => profile(r).map(([x, y]) => place(r, x, y))), along);
  for (const k of [0, 1, 2]) strips.add(rings.map((r) => [shell(r)[k]!, shell(r)[k + 1]!]), along);
  strips.add(rings.map((r) => [place(r, r.half, r.wall), shell(r)[0]]), along);
  strips.add(rings.map((r) => [shell(r)[3], place(r, -r.half, r.wall)]), along);
  // Cut ends, so you never see inside the wood.
  const end = (r: Ring, flip: boolean): void => {
    const inner = profile(r);
    const outer = inner.map(([x, y]): [number, number] => {
      const out = Math.abs(x) > r.half - 1e-6 && y > 0;
      return out ? [Math.sign(x) * (r.half + THICK), y] : [x * ((r.half + THICK) / r.half), -THICK];
    });
    const rows = [inner, outer].map((row) => row.map(([x, y]) => place(r, x, y)));
    strips.add(flip ? rows.reverse() : rows, [0, THICK]);
  };
  if (openStart) end(rings[0]!, true);
  if (openEnd) end(rings[rings.length - 1]!, false);
  return strips.build();
}

/** A board closing off the start or end of a channel. */
function endBoard(r: Ring, direction: number): THREE.Mesh {
  const w = (r.half + THICK) * 2;
  const h = r.wall + THICK;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(THICK, h, w));
  const mid = place(r, 0, r.wall / 2 - THICK / 2);
  mesh.position.set(mid[0] + (r.t[0] * direction * THICK) / 2, mid[1] + (r.t[1] * direction * THICK) / 2, mid[2] + (r.t[2] * direction * THICK) / 2);
  mesh.quaternion.setFromRotationMatrix(axes(r));
  return mesh;
}

const axes = (r: { t: V3; up: V3; right: V3 }): THREE.Matrix4 =>
  new THREE.Matrix4().makeBasis(new THREE.Vector3(...r.t), new THREE.Vector3(...r.up), new THREE.Vector3(...r.right));

/** Just the shape of some track, for showing where it would go. */
export const sectionGeometry = (sections: readonly Section[]): THREE.BufferGeometry[] => sections.map((s) => {
  if (s.kind === 'sweep') return channel(s.rings, true, true);
  const { vertices, indices } = funnelMesh(s);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
});

export interface TrackView {
  group: THREE.Group;
  /** Middle of the finish line. */
  finish: THREE.Vector3;
  arms: THREE.Object3D[];
  gate: THREE.Object3D;
}

export function buildTrackView(track: Track, obstacles: ObstaclesFile, solids: readonly Solid[] = []): TrackView {
  const group = new THREE.Group();
  const grain = woodTexture();
  const woods = ['#d9a866', '#cf9a57', '#e0b377'].map(
    (color) => new THREE.MeshStandardMaterial({ color, map: grain, roughness: 0.62, side: THREE.DoubleSide }),
  );
  const plastics = new Map<string, THREE.Material>();
  const materialFor = (piece: number): THREE.Material => {
    const p = track.pieces[piece]!;
    if (!p.color) return woods[piece % woods.length]!;
    // Spirals stack loops on top of each other, so they're see-through or you'd lose the marbles inside.
    const clear = Math.abs(p.settings?.angle ?? 0) > 360;
    const key = p.color + String(clear);
    let m = plastics.get(key);
    if (!m) {
      m = new THREE.MeshPhysicalMaterial({
        color: p.color,
        roughness: 0.28, clearcoat: clear ? 0.15 : 0.6, side: THREE.DoubleSide,
        transparent: clear, opacity: clear ? 0.3 : 1, depthWrite: !clear,
      });
      plastics.set(key, m);
    }
    return m;
  };
  const add = (mesh: THREE.Mesh, piece: number): THREE.Mesh => {
    mesh.userData.piece = piece;
    mesh.castShadow = !(mesh.material as THREE.Material).transparent;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  for (const section of track.sections) {
    if (section.kind === 'funnel') {
      const { vertices, indices } = funnelMesh(section);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      g.setIndex(indices);
      // Smooth across the bowl, crisp where the rim and tube meet it.
      add(new THREE.Mesh(toCreasedNormals(g, 0.5), materialFor(section.piece)), section.piece);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(section.rim, cm(0.35), 10, 96), materialFor(section.piece));
      lip.rotation.x = Math.PI / 2;
      lip.position.set(section.center[0], section.center[1] + section.wall, section.center[2]);
      add(lip, section.piece);
      continue;
    }
    splitByPiece(section).forEach((rings, i, all) => {
      const { piece } = rings[rings.length - 1]!;
      add(new THREE.Mesh(channel(rings, i === 0, i === all.length - 1), materialFor(piece)), piece);
    });
    const first = section.rings[0]!;
    const last = section.rings[section.rings.length - 1]!;
    if (section.capStart) add(Object.assign(endBoard(first, -1), { material: materialFor(first.piece) }), first.piece);
    if (section.capEnd) add(Object.assign(endBoard(last, 1), { material: materialFor(last.piece) }), last.piece);
  }

  addPegs(group, track, obstacles);
  addSupports(group, track, woods[1]!, solids);
  addFinish(group, track);
  return { group, finish: new THREE.Vector3(...ringAtS(track, track.finishS).c), arms: buildArms(group, track, obstacles), gate: buildGate(group, track) };
}

function splitByPiece(section: SweepSection): Ring[][] {
  const out: Ring[][] = [];
  section.rings.forEach((r, i) => {
    const prev = section.rings[i - 1];
    if (!prev) out.push([r]);
    else if (i > 1 && r.piece !== section.rings[i - 1]!.piece) out.push([prev, r]);
    else out[out.length - 1]!.push(r);
  });
  return out.filter((r) => r.length > 1);
}

function addPegs(group: THREE.Group, track: Track, o: ObstaclesFile): void {
  const h = cm(o.pegs.heightCm);
  const r = cm(o.pegs.radiusCm);
  const steel = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.85, roughness: 0.3 });
  const powered = new THREE.MeshStandardMaterial({ color: '#f2b632', emissive: '#f2a000', emissiveIntensity: 0.55, roughness: 0.4 });
  for (const peg of track.pegs) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), peg.powered ? powered : steel);
    const up = new THREE.Vector3(...peg.up);
    mesh.position.set(...peg.base).addScaledVector(up, h / 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    mesh.castShadow = true;
    group.add(mesh);
  }
}

function buildArms(group: THREE.Group, track: Track, o: ObstaclesFile): THREE.Object3D[] {
  const { armHalfLengthCm: len, armHalfThicknessCm: thick, armHeightCm } = o.spinner;
  const red = new THREE.MeshPhysicalMaterial({ color: '#c4342b', roughness: 0.3, clearcoat: 0.6 });
  const white = new THREE.MeshStandardMaterial({ color: '#f6f3ec', roughness: 0.5 });
  return track.spinners.map((spin) => {
    const arm = new THREE.Group();
    arm.add(new THREE.Mesh(new THREE.BoxGeometry(cm(len) * 2, cm(thick) * 2, cm(thick) * 2), red));
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(cm(1.1), cm(thick) * 2.04, cm(thick) * 2.04), white);
      tip.position.x = side * cm(len - 0.9);
      arm.add(tip);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(cm(0.75), cm(0.75), cm(armHeightCm * 2 + 1.2), 20), white);
    hub.position.y = cm(0.6);
    arm.add(hub);
    arm.position.set(...spin.base);
    arm.traverse((m) => (m.castShadow = true));
    group.add(arm);
    return arm;
  });
}

/** Dowels up to the track from the table, or from the furniture under it, skipped where a lower level is in the way. */
function addSupports(group: THREE.Group, track: Track, material: THREE.Material, solids: readonly Solid[]): void {
  const rings = track.sections.flatMap((s) => (s.kind === 'sweep' ? s.rings : []));
  const spots: V3[] = [];
  let next = 0;
  for (const r of rings) {
    if (r.s < next) continue;
    for (const side of [1, -1]) {
      const p = place(r, side * (r.half + THICK), -THICK / 2);
      const blocked = rings.some((q) => q.c[1] < r.c[1] - 0.05 && Math.hypot(q.c[0] - p[0], q.c[2] - p[2]) < q.half + cm(1.6));
      const funnel = track.sections.some((s) => s.kind === 'funnel' && s.center[1] < p[1] && Math.hypot(s.center[0] - p[0], s.center[2] - p[2]) < s.rim + cm(1));
      if (blocked || funnel || spots.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < cm(9))) continue;
      spots.push(p);
      next = r.s + cm(34);
    }
  }
  for (const s of track.sections) {
    if (s.kind !== 'funnel') continue;
    for (const a of [0.6, 2.2, 3.8, 5.4]) {
      const p: V3 = [s.center[0] + Math.cos(a) * (s.rim + cm(0.4)), s.center[1] + s.wall * 0.6, s.center[2] + Math.sin(a) * (s.rim + cm(0.4))];
      if (!rings.some((q) => q.c[1] < p[1] && Math.hypot(q.c[0] - p[0], q.c[2] - p[2]) < q.half + cm(1.2))) spots.push(p);
    }
  }
  const unit = new THREE.CylinderGeometry(cm(0.55), cm(0.55), 1, 12);
  for (const p of spots) {
    const post = new THREE.Mesh(unit, material);
    const foot = groundUnder(solids, p);
    post.scale.y = p[1] - foot;
    post.position.set(p[0], (p[1] + foot) / 2, p[2]);
    post.castShadow = post.receiveShadow = true;
    group.add(post);
  }
}

function ringAtS(track: Track, s: number): Ring {
  const sec = track.sections.find((x): x is SweepSection => x.kind === 'sweep' && x.rings[0]!.s <= s && x.rings[x.rings.length - 1]!.s >= s)!;
  return ringAt(sec.rings, s);
}

function addFinish(group: THREE.Group, track: Track): void {
  const r = ringAtS(track, track.finishS);
  const checks = checkerTexture();
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(r.half * 2 - cm(1.6), cm(1.4)).rotateX(-Math.PI / 2).rotateY(Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: checks, roughness: 0.6 }),
  );
  strip.position.set(...place(r, 0, cm(0.03)));
  strip.quaternion.setFromRotationMatrix(axes(r));
  strip.receiveShadow = true;
  const banner = new THREE.Mesh(new THREE.BoxGeometry(cm(0.5), cm(2.6), r.half * 2 + cm(3)), new THREE.MeshStandardMaterial({ map: checks, roughness: 0.6 }));
  banner.position.set(...place(r, 0, cm(8.5)));
  banner.quaternion.copy(strip.quaternion);
  group.add(strip, banner);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(cm(0.4), cm(0.4), cm(10), 12), new THREE.MeshStandardMaterial({ color: '#16202b' }));
    post.position.set(...place(r, side * (r.half + cm(1)), cm(4.8)));
    group.add(post);
  }
}

/** The bar holding marbles back. It lifts away on the drop. */
function buildGate(group: THREE.Group, track: Track): THREE.Object3D {
  const r = ringAtS(track, track.sections[0]!.kind === 'sweep' ? track.checkpoints[0]!.s + cm(1.15) : 0);
  const gate = new THREE.Group();
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(cm(0.35), cm(0.7), r.half * 2 - cm(1.7)),
    new THREE.MeshPhysicalMaterial({ color: '#c4342b', roughness: 0.3, clearcoat: 0.6 }),
  );
  bar.position.y = cm(0.45);
  bar.castShadow = true;
  gate.add(bar);
  gate.position.set(...r.c);
  gate.quaternion.setFromRotationMatrix(axes(r));
  group.add(gate);
  return gate;
}
