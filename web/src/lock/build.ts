import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { concrete } from './concrete.ts';
import { box, merge, tube, worldUV } from './shapes.ts';

/** The chamber is narrower than the pounds, and the two gates stand at -GATE and GATE. */
export const HALF = 2;
export const WIDE = 3.3;
export const GATE = 3.5;
/** The cargo sits, and the crane stands, a little ahead of the boat's middle. */
export const HOLD_X = 0.32;

type Point = readonly [number, number];
const EDGE: readonly Point[] = [[-40, WIDE], [-9.4, WIDE], [-7.2, HALF], [7.2, HALF], [9.4, WIDE], [40, WIDE]];

export type Materials = ReturnType<typeof createMaterials>;
type Add = (geometry: THREE.BufferGeometry, material: THREE.Material, parent?: THREE.Object3D, castShadow?: boolean) => THREE.Mesh;

function poured(joints: number, seed: number): { map: THREE.Texture; bumpMap: THREE.Texture } {
  const bumpMap = new THREE.CanvasTexture(concrete(1024, joints, seed));
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;
  const map = bumpMap.clone();
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap };
}

export function createMaterials(passMap: THREE.Texture) {
  const slab = poured(3, 11);
  const plain = poured(0, 5);
  const paint = (color: string, roughness: number, metalness: number, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
  return {
    quay: paint('#e3e6e6', 0.92, 0, { ...slab, bumpScale: 1.6 }),
    coping: paint('#f4f6f5', 0.86, 0, { ...plain, bumpScale: 1.2 }),
    bed: paint('#d9ddd8', 0.95, 0, { map: slab.map }),
    steel: paint('#8d9496', 0.38, 0.85),
    dark: paint('#2c3132', 0.8, 0.2),
    gate: paint('#4a5456', 0.52, 0.55),
    grate: paint('#a9afaf', 0.5, 0.6),
    crane: paint('#5c686b', 0.42, 0.5),
    hull: paint('#30383a', 0.45, 0.35),
    deck: paint('#7d8585', 0.75, 0.15),
    roof: paint('#f1f0ea', 0.55, 0.05),
    glass: paint('#1a2224', 0.12, 0.4),
    teal: paint('#0a6a6c', 0.46, 0.18),
    pass: paint('#ffffff', 0.7, 0, { map: passMap }),
  };
}

function quayShape(side: number): THREE.Shape {
  const outline: readonly Point[] = [...EDGE, [40, 16], [-40, 16]];
  return new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -side * z)));
}

/** Coping stones that follow the edge of the water, straight runs and tapers alike. */
function copingStones(side: number): THREE.BufferGeometry[] {
  return EDGE.slice(1).flatMap(([bx, bz], i) => {
    const [ax, az] = EDGE[i] ?? [bx, bz];
    const length = Math.hypot(bx - ax, bz - az);
    const count = Math.round(length / 1.5);
    const angle = Math.atan2(bz - az, bx - ax);
    return Array.from({ length: count }, (_, k) => (k + 0.5) / count)
      .map((f) => ({ x: ax + (bx - ax) * f, z: az + (bz - az) * f }))
      .filter(({ x }) => Math.abs(x) <= 24)
      .map(({ x, z }) => new RoundedBoxGeometry(length / count - 0.025, 0.3, 0.62, 2, 0.035).rotateY(-angle * side).translate(x - Math.sin(angle) * 0.27, -0.06, side * (z + Math.cos(angle) * 0.27)));
  });
}

const bollard = (x: number, z: number): THREE.BufferGeometry[] => [tube(0.13, 0.36, x, 0.18, z), tube(0.2, 0.1, x, 0.38, z), box(0.52, 0.05, 0.52, x, 0.02, z, 0.02)];

function guardRail(z: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  for (let x = -24; x <= 24; x += 1.6) if (Math.abs(x) > 7) parts.push(tube(0.025, 0.9, x, 0.45, z));
  for (const x of [-15.7, 15.7]) for (const y of [0.5, 0.9]) parts.push(tube(0.02, 17, x, y, z, 'x'));
  return parts;
}

function buildQuays(add: Add, m: Materials): void {
  const stones: THREE.BufferGeometry[] = [];
  const iron: THREE.BufferGeometry[] = guardRail(5.3);
  const dark: THREE.BufferGeometry[] = [];
  for (const side of [1, -1]) {
    add(worldUV(new THREE.ExtrudeGeometry(quayShape(side), { depth: 5, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -5, 0), 9), m.quay);
    stones.push(...copingStones(side));
    for (const x of [-20, -15, -11.5, -5.6, -1.2, 5.6, 11.5, 15, 20]) iron.push(...bollard(x, side * ((Math.abs(x) > 9 ? WIDE : HALF) + 0.95)));
    for (const x of [-6.2, 2.4, 6.4]) {
      dark.push(box(0.62, 4, 0.05, x, -2.2, side * (HALF - 0.005)));
      for (let y = -0.3; y > -3.6; y -= 0.32) iron.push(tube(0.025, 0.5, x, y, side * (HALF - 0.05), 'x'));
    }
    for (const x of [-GATE, GATE]) dark.push(box(2.3, 0.06, 0.05, x - 1.1, 0.1, side * (HALF + 0.02)));
    for (const z of [2.86, 3.06]) dark.push(box(7.2, 0.03, 0.05, 0, 0.012, side * z));
  }
  add(worldUV(merge(stones), 5.3), m.coping);
  add(merge(iron), m.steel);
  add(merge(dark), m.dark, undefined, false);
  add(worldUV(new THREE.PlaneGeometry(80, 9).rotateX(-Math.PI / 2).translate(0, -3.3, 0), 9), m.bed, undefined, false);
  // Sill beams on the public bed, there to be seen through the clear water.
  add(merge([5, 7, 9, 11, 13, 15, 17].map((x) => box(0.4, 0.2, 7, x, -3.2, 0, 0.04))), m.coping);
  // The pallet that keeps the merchant's ZEC.
  add(merge([box(2.7, 0.06, 1.35, 0.35, 0.03, -3.85, 0.02), ...[-0.55, 1.25].map((x) => box(0.09, 0.1, 1.2, x, 0.07, -3.85))]), m.steel);
}

function buildCabin(add: Add, m: Materials, scene: THREE.Scene): void {
  const cabin = new THREE.Group();
  cabin.position.set(-2.35, 0, 4.25);
  scene.add(cabin);
  add(worldUV(box(1.7, 1.05, 1.25, 0, 0.52, 0, 0.03), 5), m.coping, cabin);
  add(box(1.95, 0.09, 1.5, 0, 1.1, 0, 0.02), m.grate, cabin);
  add(box(1.35, 0.42, 0.04, 0, 0.66, -0.64), m.glass, cabin, false);
  const roofGear = [box(0.5, 0.18, 0.4, 0.45, 1.22, 0.2, 0.03), box(0.04, 0.04, 1.5, -0.3, 1.16, 0), box(0.04, 0.04, 1.5, 0.12, 1.16, 0), tube(0.02, 1.1, -0.65, 1.6, 0.35), box(0.34, 0.02, 0.02, -0.65, 2, 0.35)];
  add(merge(roofGear), m.steel, cabin);
}

export interface Leaf {
  leaf: THREE.Group;
  side: number;
  lower: boolean;
}

function buildGates(add: Add, m: Materials, scene: THREE.Scene): Leaf[] {
  const length = 2.1;
  return [-GATE, GATE].flatMap((x) =>
    [1, -1].map((side) => {
      const leaf = new THREE.Group();
      leaf.position.set(x, 0, side * (HALF - 0.04));
      scene.add(leaf);
      const ribs: THREE.BufferGeometry[] = [];
      for (let at = 0.12; at < length; at += 0.38) ribs.push(box(0.07, 3.4, 0.12, at, -1.65, -side * 0.13));
      for (const y of [-0.3, -1.1, -1.9, -2.7]) ribs.push(box(length, 0.09, 0.14, length / 2, y, -side * 0.13));
      add(merge([box(length, 3.5, 0.1, length / 2, -1.65, 0), ...ribs]), m.gate, leaf);
      add(box(length, 0.07, 0.42, length / 2, 0.14, 0, 0.015), m.grate, leaf);
      const posts = [0.1, 0.72, 1.36, 2].map((at) => tube(0.02, 0.62, at, 0.46, side * 0.18));
      add(merge([...posts, tube(0.022, length, length / 2, 0.77, side * 0.18, 'x'), tube(0.09, 0.5, 0, 0.2, 0)]), m.steel, leaf);
      return { leaf, side, lower: x > 0 };
    }),
  );
}

function hullShape(): THREE.Shape {
  const hull = new THREE.Shape();
  hull.moveTo(-1.95, -0.66);
  hull.lineTo(1.05, -0.72);
  hull.quadraticCurveTo(1.85, -0.6, 2.15, 0);
  hull.quadraticCurveTo(1.85, 0.6, 1.05, 0.72);
  hull.lineTo(-1.95, 0.66);
  hull.quadraticCurveTo(-2.1, 0, -1.95, -0.66);
  return hull;
}

function buildBoat(add: Add, m: Materials, scene: THREE.Scene): THREE.Group {
  const boat = new THREE.Group();
  scene.add(boat);
  const sides = new THREE.ExtrudeGeometry(hullShape(), { depth: 0.62, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 20 });
  add(sides.rotateX(-Math.PI / 2).translate(0, -0.35, 0), m.hull, boat);
  const deck = new THREE.ExtrudeGeometry(hullShape(), { depth: 0.02, bevelEnabled: false, curveSegments: 20 });
  add(deck.rotateX(-Math.PI / 2).scale(0.94, 1, 0.9).translate(0, 0.325, 0), m.deck, boat);
  const fittings = [
    box(2.5, 0.12, 0.07, HOLD_X, 0.4, 0.57), box(2.5, 0.12, 0.07, HOLD_X, 0.4, -0.57), box(0.07, 0.12, 1.2, -0.92, 0.4, 0), box(0.07, 0.12, 1.2, 1.56, 0.4, 0),
    tube(0.045, 0.2, 1.82, 0.44, 0.13), tube(0.045, 0.2, 1.82, 0.44, -0.13), tube(0.2, 0.05, -1.75, 0.38, 0),
  ];
  add(merge(fittings), m.steel, boat);
  add(box(0.6, 0.5, 0.86, -1.36, 0.62, 0, 0.04), m.roof, boat);
  add(box(0.63, 0.17, 0.72, -1.36, 0.68, 0), m.glass, boat, false);
  add(box(0.72, 0.06, 0.98, -1.36, 0.9, 0, 0.02), m.roof, boat);
  // The pass lies under the cargo, so it shows once the ZEC is lifted off.
  add(box(1.9, 0.05, 0.92, HOLD_X, 0.385, 0, 0.02), m.roof, boat);
  add(new THREE.PlaneGeometry(1.8, 0.84).rotateX(-Math.PI / 2).translate(HOLD_X, 0.415, 0), m.pass, boat, false);
  return boat;
}

function buildCrate(add: Add, m: Materials, cargo: THREE.Group, index: number): THREE.Mesh {
  const parts = [box(0.72, 0.56, 0.96, 0, 0.28, 0, 0.02)];
  for (let z = -0.42; z <= 0.43; z += 0.105) parts.push(box(0.735, 0.44, 0.04, 0, 0.28, z));
  for (let x = -0.28; x <= 0.29; x += 0.093) parts.push(box(0.035, 0.03, 0.86, x, 0.565, 0));
  const crate = add(merge(parts), m.teal, cargo);
  crate.position.x = (index - 1) * 0.8;
  return crate;
}

function buildCrane(add: Add, m: Materials): { spreader: THREE.Mesh; trolley: THREE.Mesh; ropes: THREE.Mesh[] } {
  const spreader = add(merge([box(1.5, 0.08, 0.1, 0, 0, 0.36), box(1.5, 0.08, 0.1, 0, 0, -0.36), box(0.1, 0.09, 0.8, 0, 0.02, 0)]), m.steel);
  const frame = [box(0.12, 0.24, 7.7, -0.62, 0, -0.85), box(0.12, 0.24, 7.7, 0.62, 0, -0.85), box(1.36, 0.16, 0.12, 0, 0, -4.66), box(1.36, 0.16, 0.12, 0, 0, 2.96)];
  for (const z of [-2.96, 2.96]) {
    for (const lean of [-1, 1]) frame.push(box(0.12, 3.3, 0.14).rotateZ(lean * 0.17).translate(lean * 0.88, -1.62, z));
    frame.push(box(2.6, 0.16, 0.24, 0, -3.18, z, 0.03));
  }
  add(merge(frame).translate(HOLD_X, 3.2, 0), m.crane);
  const trolley = add(box(1.3, 0.12, 0.3, 0, 0, 0, 0.03), m.steel);
  const ropes = [0, 1].map(() => add(new THREE.CylinderGeometry(0.014, 0.014, 1, 6), m.dark));
  return { spreader, trolley, ropes };
}

/** Builds everything that is not water, and returns the parts that move. */
export function buildLock(scene: THREE.Scene, m: Materials) {
  const add: Add = (geometry, material, parent = scene, castShadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  buildQuays(add, m);
  buildCabin(add, m, scene);
  const cargo = new THREE.Group();
  scene.add(cargo);
  return { gates: buildGates(add, m, scene), boat: buildBoat(add, m, scene), cargo, crates: [0, 1, 2].map((i) => buildCrate(add, m, cargo, i)), ...buildCrane(add, m) };
}
