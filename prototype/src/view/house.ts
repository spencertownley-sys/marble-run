/** Draws a place's furniture: plain shapes, all in one mesh so it costs the graphics card a single draw. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Scenery, Solid } from './scenery.ts';

function shapeOf(s: Solid): THREE.BufferGeometry {
  const [w, h, d] = [s.hi[0] - s.lo[0], s.hi[1] - s.lo[1], s.hi[2] - s.lo[2]];
  const g = s.round ? new THREE.CylinderGeometry(w / 2, w / 2, h, 32) : new THREE.BoxGeometry(w, h, d);
  g.translate(s.lo[0] + w / 2, s.lo[1] + h / 2, s.lo[2] + d / 2);
  const { r, g: green, b } = new THREE.Color(s.color);
  const count = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r, green, b]).flat(), 3));
  return g;
}

export function buildScenery(scenery: Scenery): THREE.Mesh {
  const parts = scenery.solids.map(shapeOf);
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  for (const g of parts) g.dispose();
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
