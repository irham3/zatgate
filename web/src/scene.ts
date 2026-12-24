import * as THREE from 'three';
import type { Viewer } from './viewers.ts';

/** One stretch of water. `hi` and `lo` are its levels before and after draining, `clear` how see-through it is at each. */
export interface Pound { x0: number; x1: number; hi: number; lo: number; bed: number; clear: readonly [number, number] }
/** The chains' own logos, painted on what each chain holds in the scene. */
export interface Logos { zcash: HTMLImageElement; bnb: HTMLImageElement }
export interface CanalOptions {
  pounds: readonly Pound[];
  boatLength?: number;
  /** A moored boat stays on the Zcash side and `state.minted` brings the pass to it. */
  moored?: boolean;
  style?: { keeperAt?: number; landAt?: number; trees?: number; portholes?: number };
}
/** `ground` is the page pixel where the lowest bed must appear; `reach` is the visible width in scene units. */
export interface View { width: number; height: number; ground: number; reach: number; close?: boolean; offsetX?: number; yaw?: number; pitch?: number }
export type Spot = 'zcash' | 'bnb' | 'payment' | 'pass' | 'merchant' | 'contract' | 'public';
type Pen = CanvasRenderingContext2D;

/** Reads a list entry that the scene itself put there. */
function at<T>(list: readonly T[], index: number): T {
  const found = list[index];
  if (found === undefined) throw new Error(`No entry ${index}`);
  return found;
}

export const COLOR = {
  sky: '#fbe6bd', skyTop: '#f7cf93', ink: '#14263d', earth: '#5a1c14', brick: '#b5432c', brickDark: '#8e3020',
  cream: '#fff3dc', stone: '#ead9b8', red: '#e4512f', grass: '#a9b65c', grassDark: '#7d9147', timber: '#2a2a33',
  opaque: '#12304d', opaqueLight: '#2c5a80', clear: '#3fc0b8', clearLight: '#a8ece0', pebble: '#e9c98f',
};
const FRONT = 2;
const BACK = -2;
const clamp = THREE.MathUtils.clamp;
const ease = (x: number) => x * x * (3 - 2 * x);
/** 0 before a, 1 after b, smooth between. */
const ramp = (x: number, a: number, b: number) => ease(clamp((x - a) / (b - a), 0, 1));

function pen(canvas: HTMLCanvasElement): Pen {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas');
  return context;
}

function canvasTexture(width: number, height: number, draw: (g: Pen, w: number, h: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(pen(canvas), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A fixed sequence, so the same canal is drawn every time. */
function sequence(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const brickTexture = () =>
  canvasTexture(512, 512, (g, w, h) => {
    const random = sequence(7);
    g.fillStyle = '#d98a68';
    g.fillRect(0, 0, w, h);
    const tones = ['#b5432c', '#a93b27', '#c24e34', '#9c3423', '#bb5038'];
    for (let row = 0; row < 16; row++) {
      for (let col = -1; col < 8; col++) {
        g.fillStyle = at(tones, Math.floor(random() * tones.length));
        g.fillRect(col * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 28);
        g.fillStyle = 'rgb(255 240 210 / 0.08)';
        g.fillRect(col * 64 + (row % 2) * 32 + 2, row * 32 + 2, 60, 6);
      }
    }
  });

const grassTexture = () =>
  canvasTexture(256, 256, (g, w, h) => {
    const random = sequence(21);
    g.fillStyle = COLOR.grass;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      g.fillStyle = random() > 0.5 ? '#98a94f' : '#bac468';
      g.fillRect(random() * w, random() * h, 2, 3 + random() * 7);
    }
  });

const plankTexture = () =>
  canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#33323c';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = i % 2 ? '#2a2a33' : '#3b3a45';
      g.fillRect(i * 43, 0, 41, h);
    }
    g.fillStyle = '#e9dcc0';
    g.fillRect(0, 26, w, 14);
    g.fillRect(0, h - 40, w, 14);
  });

const WATER_VERTEX = `
varying vec3 vWorld; varying vec2 vUv; uniform float uTime;
void main() {
  vUv = uv; vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz; gl_Position = projectionMatrix * viewMatrix * world;
}`;
const SURFACE_FRAGMENT = `
varying vec3 vWorld; uniform float uTime; uniform float uClear; uniform float uFlow;
uniform vec3 uDeep; uniform vec3 uDeepLight; uniform vec3 uShallow; uniform vec3 uShallowLight; uniform vec3 uBoat;
float band(vec2 p, float t) {
  float a = sin(p.x * 1.7 + sin(p.y * 2.3 + t) * 1.2 + t * 0.8);
  float b = sin(p.y * 6.5 + sin(p.x * 0.9 - t * 0.6) * 2.1);
  return a * 0.45 + b * 0.75;
}
void main() {
  vec2 p = vWorld.xz; p.x -= uTime * uFlow;
  float w = band(p, uTime * 0.9);
  float glint = smoothstep(0.86, 0.93, w);
  float soft = smoothstep(0.2, 0.9, w) * 0.35;
  vec2 d = (vWorld.xz - uBoat.xy) * vec2(0.55, 1.35);
  float ring = smoothstep(0.93, 1.0, sin(length(d) * 6.0 - uTime * 2.6)) * smoothstep(3.6, 1.6, length(d)) * uBoat.z;
  vec3 base = mix(uDeep, uShallow, uClear); vec3 light = mix(uDeepLight, uShallowLight, uClear);
  vec3 color = mix(base, light, clamp(glint + soft + ring * 0.8, 0.0, 1.0));
  gl_FragColor = vec4(color, mix(1.0, 0.62, uClear) + glint * 0.2);
  #include <colorspace_fragment>
}`;
const FACE_FRAGMENT = `
varying vec3 vWorld; varying vec2 vUv; uniform float uTime; uniform float uClear;
uniform vec3 uDeep; uniform vec3 uDeepLight; uniform vec3 uShallow; uniform vec3 uShallowLight;
void main() {
  float ray = smoothstep(0.55, 1.0, sin((vWorld.x + vUv.y * 1.6) * 1.9 + uTime * 0.35)) * vUv.y;
  float line = smoothstep(0.955, 0.965, vUv.y + sin(vWorld.x * 2.4 + uTime * 1.6) * 0.006);
  vec3 base = mix(uDeep * (0.72 + 0.28 * vUv.y), mix(uShallow * 0.82, uShallow, vUv.y), uClear);
  vec3 light = mix(uDeepLight, uShallowLight, uClear);
  vec3 color = mix(base, light, max(ray * mix(0.12, 0.45, uClear), line));
  gl_FragColor = vec4(color, max(mix(1.0, 0.42, uClear), line));
  #include <colorspace_fragment>
}`;

const waterUniforms = () => ({
  uTime: { value: 0 }, uClear: { value: 0 }, uFlow: { value: 0.16 }, uBoat: { value: new THREE.Vector3() },
  uDeep: { value: new THREE.Color(COLOR.opaque) }, uDeepLight: { value: new THREE.Color(COLOR.opaqueLight) },
  uShallow: { value: new THREE.Color(COLOR.clear) }, uShallowLight: { value: new THREE.Color(COLOR.clearLight) },
});

/** A canal in section. Between two pounds stands one gate; `state.travel` puts the boat at that pound, fractions are mid-move. */
export function createCanal(canvas: HTMLCanvasElement, logos: Logos, { pounds, boatLength = 6.2, moored = false, style = {} }: CanalOptions) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 400);

  scene.add(new THREE.HemisphereLight('#fff4da', '#c98f6a', 2.1));
  const sun = new THREE.DirectionalLight('#ffe9c4', 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  const textures = { brick: brickTexture(), grass: grassTexture(), plank: plankTexture() };
  const flat = (color: string) => new THREE.MeshLambertMaterial({ color });
  const tiled = (texture: THREE.Texture, w: number, h: number, scale: number) => {
    const map = texture.clone();
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(w / scale, h / scale);
    return new THREE.MeshLambertMaterial({ map });
  };
  const add = <M extends THREE.Material | THREE.Material[]>(geometry: THREE.BufferGeometry, material: M, x: number, y: number, z: number, parent: THREE.Object3D = scene, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = shadow;
    parent.add(mesh);
    return mesh;
  };
  /** A box given by its limits, brick on the sides and `top` on top. */
  const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, top: THREE.Material, bricks = true) => {
    const w = x1 - x0;
    const h = y1 - y0;
    const d = z1 - z0;
    const faces = bricks
      ? [tiled(textures.brick, d, h, 3), tiled(textures.brick, d, h, 3), top, top, tiled(textures.brick, w, h, 3), tiled(textures.brick, w, h, 3)]
      : top;
    return add(new THREE.BoxGeometry(w, h, d), faces, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  };

  const ground = new THREE.MeshBasicMaterial({ color: COLOR.earth });
  const stone = flat(COLOR.stone);
  const random = sequence(11);
  const last = pounds.length - 1;
  const firstPound = at(pounds, 0);
  const lastPound = at(pounds, last);
  const waters: { surface: THREE.Mesh; face: THREE.Mesh; uniforms: ReturnType<typeof waterUniforms>; pound: Pound }[] = [];
  const gates: { hinge: THREE.Group; wheel: THREE.Group }[] = [];

  pounds.forEach((pound, k) => {
    const { x0, x1, bed } = pound;
    const bank = pound.hi + 0.85;
    const left = k === 0 ? x0 - 40 : x0;
    const right = k === last ? x1 + 40 : x1;
    // Earth below the bed. Its front face has the page colour, so page text can sit under it.
    add(new THREE.BoxGeometry(right - left, 40, FRONT - BACK), [ground, ground, flat(COLOR.pebble), ground, ground, ground], (left + right) / 2, bed - 20, 0, scene, false).receiveShadow = true;
    for (let x = left < -30 ? x0 - 6 : left; x < (right > 60 ? x1 + 6 : right) - 0.1; x += 0.72) {
      add(new THREE.BoxGeometry(0.66, 0.3, 0.2), flat(random() > 0.4 ? COLOR.brick : COLOR.brickDark), x + 0.36, bed - 0.15, FRONT + 0.02, scene, false);
    }
    // Back wall with its coping, then the bank behind it.
    block(left, right, bed, bank - 0.22, BACK - 0.7, BACK, stone);
    block(left, right, bank - 0.22, bank, BACK - 1.0, BACK + 0.12, stone, false);
    block(left, right, bed - 4, bank - 0.04, BACK - 34, BACK - 0.9, tiled(textures.grass, right - left, 33, 5));
    add(new THREE.PlaneGeometry(right - left, 1.5), flat('#e7c792'), (left + right) / 2, bank - 0.03, BACK - 2.1, scene, false).rotation.x = -Math.PI / 2;

    const uniforms = waterUniforms();
    const material = (fragmentShader: string) => new THREE.ShaderMaterial({ vertexShader: WATER_VERTEX, fragmentShader, uniforms, transparent: true, depthWrite: false });
    const surface = add(new THREE.PlaneGeometry(right - left, FRONT - BACK), material(SURFACE_FRAGMENT), (left + right) / 2, 0, 0, scene, false);
    surface.rotation.x = -Math.PI / 2;
    surface.renderOrder = 1;
    const face = add(new THREE.PlaneGeometry(right - left, 1), material(FACE_FRAGMENT), (left + right) / 2, 0, FRONT + 0.01, scene, false);
    face.renderOrder = 2;
    waters.push({ surface, face, uniforms, pound });

    // Life on a clear bed.
    if (pound.clear[1] > 0.5) {
      for (let i = 0; i < 46; i++) {
        const size = 0.08 + random() * 0.2;
        const pebble = add(new THREE.DodecahedronGeometry(size), flat(at(['#d9a86c', '#f4dfb4', '#c98a5a', '#b9c1a5'], i % 4)), x0 + random() * (Math.min(right, x1 + 8) - x0), bed + size * 0.4, BACK + 0.3 + random() * 3.6);
        pebble.scale.y = 0.6;
      }
    }
  });

  for (let k = 0; k < last; k++) {
    const up = at(pounds, k);
    const down = at(pounds, k + 1);
    const x = up.x1;
    const y0 = down.bed;
    const y1 = up.hi + 0.42;
    const hinge = new THREE.Group();
    hinge.position.set(x, 0, BACK);
    const depth = FRONT - BACK;
    const plank = tiled(textures.plank, depth, y1 - y0, 2.2);
    const timber = flat(COLOR.timber);
    add(new THREE.BoxGeometry(0.3, y1 - y0, depth), [plank, plank, timber, timber, timber, timber], 0, (y0 + y1) / 2, depth / 2, hinge);
    add(new THREE.BoxGeometry(0.36, 0.34, 5.4), timber, 0, y1 + 0.75, -1.5, hinge);
    add(new THREE.BoxGeometry(0.38, 0.36, 1.1), flat(COLOR.cream), 0, y1 + 0.75, -3.9, hinge);
    add(new THREE.BoxGeometry(0.24, 0.8, 0.24), timber, 0, y1 + 0.3, 0.25, hinge);
    add(new THREE.BoxGeometry(0.1, 0.5, 2.6), flat(COLOR.cream), 0.1, y1 + 0.55, 2.5, hinge);
    scene.add(hinge);
    // Paddle gear: the post and wheel the keeper turns.
    const wheel = new THREE.Group();
    wheel.position.set(x - 1.2, up.hi + 2.1, BACK - 0.45);
    add(new THREE.TorusGeometry(0.42, 0.07, 8, 28), flat(COLOR.red), 0, 0, 0, wheel);
    for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.8, 0.06, 0.06), flat(COLOR.red), 0, 0, 0, wheel).rotation.z = (i * Math.PI) / 3;
    scene.add(wheel);
    add(new THREE.BoxGeometry(0.22, 1.35, 0.22), flat(COLOR.cream), x - 1.2, up.hi + 1.45, BACK - 0.6);
    gates.push({ hinge, wheel });
  }

  // Trees, hills, clouds, ducks: everything that says it is a place.
  const crowns: THREE.Mesh[] = [];
  const topBank = firstPound.hi + 0.85;
  const leafy = [flat('#8aa04c'), flat('#6f8a45'), flat('#c7b954'), flat('#e08a45')];
  const bankAt = (x: number) => (pounds.find((p) => x < p.x1) ?? lastPound).hi + 0.85;
  for (let i = 0; i < 30; i++) {
    const x = firstPound.x0 - 14 + i * ((lastPound.x1 - firstPound.x0 + 30) / 30) + random() * 1.4;
    const z = BACK - 9 - random() * 14;
    const y = bankAt(x);
    const size = style.trees ?? 1;
    const height = (1.5 + random() * 1.5) * size;
    add(new THREE.CylinderGeometry(0.1, 0.16, height, 6), flat('#7a4a33'), x, y + height / 2, z);
    const poplar = random() > 0.55;
    const crown = add(new THREE.IcosahedronGeometry((poplar ? 0.85 : 1.25) * size, 1), at(leafy, Math.floor(random() * 4)).clone(), x, y + height + (poplar ? 1.1 : 0.6) * size, z);
    crown.material.flatShading = true;
    crown.scale.set(1, poplar ? 2.1 : 0.95, 1);
    crown.userData.sway = random() * 6;
    crowns.push(crown);
  }
  for (const [i, color] of ['#cfc07c', '#dcc48c', '#ecd3a2'].entries()) {
    const shape = new THREE.Shape();
    shape.moveTo(-90, -40);
    for (let x = -90; x <= 110; x += 3) shape.lineTo(x, Math.sin(x * 0.09 + i * 2.1) * 1.7 + Math.sin(x * 0.21 + i) * 0.7 + i * 1.6);
    shape.lineTo(110, -40);
    add(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color }), 0, topBank - 0.6, -38 - i * 14, scene, false);
  }
  const ducks: { duck: THREE.Group; home: Pound; x: number; z: number; phase: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const duck = new THREE.Group();
    const body = add(new THREE.SphereGeometry(0.2, 12, 8), flat(i % 2 ? '#fff6e4' : '#8a5a3c'), 0, 0.08, 0, duck);
    body.scale.set(1.45, 0.75, 0.85);
    add(new THREE.SphereGeometry(0.12, 10, 8), flat(i % 2 ? '#fff6e4' : '#2f6b57'), 0.24, 0.3, 0, duck);
    add(new THREE.ConeGeometry(0.05, 0.14, 6), flat('#f0a030'), 0.39, 0.29, 0, duck).rotation.z = -Math.PI / 2;
    const home = i < 2 ? firstPound : lastPound;
    ducks.push({ duck, home, x: i < 2 ? home.x1 - 1.6 - i * 0.8 : home.x1 - 1 - (i - 2) * 0.9, z: 1.15 - (i % 2) * 0.55, phase: i * 1.7 });
    scene.add(duck);
  }

  // Reeds on the front edge of the clear pound.
  const reeds = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const reed = add(new THREE.CylinderGeometry(0.015, 0.03, 1.5 + random(), 4), flat('#6d8b3f'), lastPound.x1 + 0.4 + random() * 2.4, lastPound.lo + 0.1, BACK + 0.2 + random() * 0.5, reeds);
    reed.rotation.z = (random() - 0.5) * 0.3;
    if (i % 3 === 0) add(new THREE.CapsuleGeometry(0.06, 0.24, 3, 8), flat('#8a4a2b'), reed.position.x, reed.position.y + 0.95, reed.position.z, reeds);
  }
  scene.add(reeds);

  // ---- people
  const person = (coat: string, hat: string, trousers = COLOR.ink) => {
    const group = new THREE.Group();
    for (const side of [-0.11, 0.11]) add(new THREE.CapsuleGeometry(0.09, 0.5, 3, 8), flat(trousers), side, 0.34, 0, group);
    add(new THREE.CapsuleGeometry(0.23, 0.46, 4, 12), flat(coat), 0, 0.98, 0, group);
    add(new THREE.SphereGeometry(0.18, 16, 12), flat('#d79a72'), 0, 1.55, 0, group);
    add(new THREE.CylinderGeometry(0.17, 0.2, 0.16, 14), flat(hat), 0, 1.7, 0, group);
    add(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 14), flat(hat), 0, 1.63, 0.03, group);
    const arm = new THREE.Group();
    arm.position.set(0.26, 1.2, 0);
    add(new THREE.CapsuleGeometry(0.07, 0.46, 3, 8), flat(coat), 0, -0.25, 0, arm);
    group.add(arm);
    return { group, arm };
  };

  // ---- the boat
  const boat = new THREE.Group();
  const L = boatLength;
  const half = L / 2;
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-half, -0.55);
  hullShape.lineTo(half - 0.9, -0.55);
  hullShape.quadraticCurveTo(half - 0.1, -0.45, half + 0.25, 0.62);
  hullShape.lineTo(half - 0.8, 0.42);
  hullShape.lineTo(-half + 0.9, 0.36);
  hullShape.lineTo(-half - 0.2, 0.5);
  hullShape.closePath();
  const hullGeometry = new THREE.ExtrudeGeometry(hullShape, { depth: 1.7, bevelEnabled: false, curveSegments: 8 });
  hullGeometry.translate(0, 0, -0.85);
  const hullPosition = hullGeometry.getAttribute('position');
  for (let i = 0; i < hullPosition.count; i++) {
    const over = clamp((hullPosition.getX(i) - (half - 1.3)) / 1.55, 0, 1);
    hullPosition.setZ(i, hullPosition.getZ(i) * (1 - over * over * 0.88));
  }
  hullGeometry.computeVertexNormals();
  add(hullGeometry, flat(COLOR.ink), 0, 0, 0, boat);
  add(new THREE.BoxGeometry(L - 1.4, 0.1, 1.76), flat(COLOR.red), -0.3, 0.3, 0, boat);

  const cabinLength = L * 0.5;
  const cabinX = -half + 0.95 + cabinLength / 2;
  let board = { name: 'ZATGATE', small: '' };
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 2048;
  boardCanvas.height = Math.round((2048 * 0.98) / cabinLength);
  const boardTexture = new THREE.CanvasTexture(boardCanvas);
  boardTexture.colorSpace = THREE.SRGBColorSpace;
  boardTexture.anisotropy = 8;
  function paintBoard() {
    const g = pen(boardCanvas);
    const w = boardCanvas.width;
    const h = boardCanvas.height;
    g.fillStyle = COLOR.ink;
    g.fillRect(0, 0, w, h);
    g.fillStyle = COLOR.red;
    g.fillRect(h * 0.09, h * 0.09, w - h * 0.18, h * 0.82);
    g.strokeStyle = '#ffd98a';
    g.lineWidth = h * 0.022;
    g.strokeRect(h * 0.16, h * 0.16, w - h * 0.32, h * 0.68);
    const portholes = style.portholes ?? 2;
    for (let i = 0; i < portholes; i++) {
      const cx = i === 0 ? h * 0.62 : w - h * 0.62;
      g.fillStyle = '#ffd98a';
      g.beginPath(); g.arc(cx, h / 2, h * 0.25, 0, 7); g.fill();
      g.fillStyle = '#12304d';
      g.beginPath(); g.arc(cx, h / 2, h * 0.19, 0, 7); g.fill();
      g.fillStyle = 'rgb(255 255 255 / 0.35)';
      g.beginPath(); g.moveTo(cx - h * 0.12, h * 0.56); g.lineTo(cx + h * 0.04, h * 0.34); g.lineTo(cx + h * 0.11, h * 0.37); g.lineTo(cx - h * 0.05, h * 0.62); g.fill();
    }
    const room = w - (portholes ? h * 2.0 : h * 0.6);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const lettering = (text: string, size: number, family: string, y: number) => {
      let px = size;
      g.font = `${px}px ${family}`;
      const measured = g.measureText(text).width;
      if (measured > room) px *= room / measured;
      g.font = `${px}px ${family}`;
      g.fillStyle = '#5a1c14';
      g.fillText(text, w / 2 + px * 0.06, y + px * 0.07);
      g.fillStyle = '#fff3dc';
      g.fillText(text, w / 2, y);
    };
    lettering(board.name, h * (board.small ? 0.36 : 0.46), 'Bevan, serif', h * (board.small ? 0.39 : 0.52));
    if (board.small) lettering(board.small, h * 0.2, '"Atkinson Hyperlegible Mono", monospace', h * 0.67);
    boardTexture.needsUpdate = true;
  }
  paintBoard();
  const navy = flat(COLOR.ink);
  const painted = new THREE.MeshLambertMaterial({ map: boardTexture });
  add(new THREE.BoxGeometry(cabinLength, 0.95, 1.4), [navy, flat(COLOR.red), navy, navy, painted, navy], cabinX, 0.83, 0, boat);
  add(new THREE.BoxGeometry(cabinLength + 0.3, 0.09, 1.56), flat(COLOR.cream), cabinX, 1.34, 0, boat);
  add(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 12), navy, cabinX - cabinLength * 0.32, 1.6, -0.3, boat);
  add(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 12), flat('#ffd98a'), cabinX - cabinLength * 0.32, 1.78, -0.3, boat);
  add(new THREE.TorusGeometry(0.22, 0.07, 8, 20), flat(COLOR.cream), cabinX + cabinLength * 0.22, 1.45, 0.2, boat).rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const x = cabinX - 0.1 + i * 0.24;
    add(new THREE.CylinderGeometry(0.09, 0.07, 0.14, 8), flat('#c9603c'), x, 1.45, -0.35, boat);
    add(new THREE.IcosahedronGeometry(0.11, 0), flat(at(['#ffd04d', '#f37d6b', '#fff3dc'], i)), x, 1.59, -0.35, boat);
  }
  const tiller = add(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), flat('#ffd98a'), -half + 0.15, 0.95, 0, boat);
  tiller.rotation.z = 1.15;
  const you = person('#2f7f86', '#fff3dc');
  you.group.position.set(-half + 0.45, 0.32, 0.1);
  you.group.rotation.y = 0.5;
  boat.add(you.group);

  // The hold: a crate of ZEC, a sealed memo, and a canvas cover.
  const holdX = cabinX + cabinLength / 2 + (half - 0.7 - (cabinX + cabinLength / 2)) / 2;
  const holdLength = half - 0.9 - (cabinX + cabinLength / 2);
  add(new THREE.BoxGeometry(holdLength, 0.12, 1.3), flat('#6d4030'), holdX, 0.36, 0, boat);
  const zec = new THREE.Group();
  add(new THREE.BoxGeometry(0.74, 0.6, 0.8), flat('#f2b63c'), 0, 0.3, 0, zec);
  for (const y of [0.08, 0.52]) add(new THREE.BoxGeometry(0.8, 0.1, 0.86), flat('#b97a1f'), 0, y, 0, zec);
  const mark = canvasTexture(280, 168, (g, w, h) => {
    g.fillStyle = COLOR.ink; g.fillRect(0, 0, w, h);
    g.drawImage(logos.zcash, (w - 136) / 2, (h - 136) / 2, 136, 136);
  });
  add(new THREE.PlaneGeometry(0.7, 0.42), new THREE.MeshBasicMaterial({ map: mark }), 0, 0.3, 0.405, zec, false);
  const spare = [1, 2].map((i) => {
    const crate = new THREE.Group();
    for (const part of zec.children.slice()) crate.add(part.clone());
    crate.position.set(i === 1 ? -0.03 : 0.05, i * 0.6, 0);
    return crate;
  });
  zec.add(...spare);
  boat.add(zec);
  const memo = new THREE.Group();
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.72, 14), flat(COLOR.cream), 0, 0.17, 0, memo).rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 14), flat(COLOR.red), 0, 0.17, 0.1, memo).rotation.x = Math.PI / 2;
  boat.add(memo);
  const pass = new THREE.Group();
  add(new THREE.BoxGeometry(1.24, 0.8, 0.12), flat(COLOR.ink), 0, 0.4, 0, pass);
  const passFace = canvasTexture(310, 200, (g) => {
    g.fillStyle = COLOR.cream; g.fillRect(0, 0, 310, 200);
    g.fillStyle = COLOR.ink; g.fillRect(0, 0, 310, 112);
    g.drawImage(logos.bnb, 109, 10, 92, 92);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = COLOR.ink; g.font = '76px Bevan, serif'; g.fillText('PASS', 155, 160, 284);
  });
  add(new THREE.PlaneGeometry(1.16, 0.74), new THREE.MeshBasicMaterial({ map: passFace }), 0, 0.4, 0.066, pass, false);
  boat.add(pass);
  const tarpShape = new THREE.CylinderGeometry(0.78, 0.78, 1, 20, 1, false, 0, Math.PI);
  tarpShape.rotateZ(Math.PI / 2);
  const tarpMap = canvasTexture(256, 64, (g) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? COLOR.cream : '#2c5a80'; g.fillRect(0, i * 8, 256, 8); }
  });
  const tarp = new THREE.Mesh(tarpShape, new THREE.MeshLambertMaterial({ map: tarpMap, side: THREE.DoubleSide }));
  tarp.castShadow = true;
  boat.add(tarp);
  scene.add(boat);
  const smoke = Array.from({ length: 5 }, () => add(new THREE.IcosahedronGeometry(0.14, 1), new THREE.MeshLambertMaterial({ color: '#fff8ea', transparent: true }), 0, 0, 0, scene, false));

  // The contract's booth: it holds the pass until the merchant reports the payment.
  const boothX = lastPound.x0 + 2.3;
  const booth = new THREE.Group();
  booth.position.set(boothX, bankAt(boothX), BACK - 1.25);
  add(new THREE.BoxGeometry(2.1, 0.8, 0.8), flat(COLOR.ink), 0, 0.4, 0, booth);
  add(new THREE.BoxGeometry(2.3, 0.1, 1), flat(COLOR.cream), 0, 0.85, 0, booth);
  const boothSign = canvasTexture(192, 192, (g, w, h) => {
    g.fillStyle = COLOR.ink; g.fillRect(0, 0, w, h);
    g.drawImage(logos.bnb, 16, 16, w - 32, h - 32);
  });
  add(new THREE.PlaneGeometry(0.78, 0.78), new THREE.MeshBasicMaterial({ map: boothSign }), 0, 0.4, 0.405, booth, false);
  for (const x of [-1, 1]) add(new THREE.BoxGeometry(0.1, 1.5, 0.1), flat(COLOR.cream), x, 1.6, -0.3, booth);
  for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.4, 0.09, 1.3), flat(i % 2 ? COLOR.cream : '#ffd04d'), -1 + i * 0.4, 2.36, 0, booth).rotation.x = 0.3;
  scene.add(booth);

  // The keeper, their cottage and quay stand at the gate the merchant works.
  const keeperGate = Math.min(style.keeperAt ?? 0, last - 1);
  const keeperX = at(pounds, keeperGate).x1 + 1.5;
  const keeperY = bankAt(keeperX);
  const keeper = person(COLOR.ink, COLOR.red, '#4a3a35');
  keeper.group.position.set(keeperX, keeperY, BACK - 1.4);
  const lantern = add(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffe27a' }), 0, -0.62, 0.1, keeper.arm, false);
  scene.add(keeper.group);
  const cottage = new THREE.Group();
  cottage.position.set(keeperX + 3.4, keeperY, BACK - 5);
  add(new THREE.BoxGeometry(4.2, 2.3, 2.6), flat('#fff3dc'), 0, 1.15, 0, cottage);
  const roof = add(new THREE.CylinderGeometry(0.02, 1.95, 1.5, 4, 1), flat('#a63a26'), 0, 3.05, 0, cottage);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.75, 1, 1.12);
  roof.geometry = roof.geometry.toNonIndexed();
  roof.geometry.computeVertexNormals();
  add(new THREE.BoxGeometry(0.5, 1.4, 0.5), flat(COLOR.brick), 1.1, 3.4, 0, cottage);
  add(new THREE.BoxGeometry(0.75, 1.5, 0.08), flat(COLOR.red), -0.2, 0.75, 1.32, cottage);
  for (const x of [-1.4, 1.2]) {
    add(new THREE.BoxGeometry(0.86, 0.8, 0.06), flat('#2c5a80'), x, 1.25, 1.31, cottage);
    add(new THREE.BoxGeometry(0.96, 0.08, 0.12), flat(COLOR.cream), x, 0.82, 1.34, cottage);
    add(new THREE.BoxGeometry(0.06, 0.8, 0.08), flat(COLOR.cream), x, 1.25, 1.34, cottage);
  }
  scene.add(cottage);

  const crowd = new THREE.Group();
  const onlookers = ([['#e9a23b', '#14263d'], ['#8c4a5e', '#fff3dc'], ['#5b7a4a', '#a63a26']] as const).map(([coat, hat], i) => {
    const figure = person(coat, hat);
    figure.group.position.set(i * 0.85, 0, -(i % 2) * 0.5);
    figure.group.rotation.y = -0.25 + i * 0.2;
    crowd.add(figure.group);
    return figure;
  });
  crowd.position.set((lastPound.x0 + lastPound.x1) / 2 + 2, bankAt(lastPound.x0 + 1), BACK - 1.5);
  scene.add(crowd);

  // ---- state
  const state: { crates: number; travel: number; cover: number; minted: number; viewer: Viewer; time: number } = { crates: 1, travel: 0, cover: 0, minted: 0, viewer: 'buyer', time: 0 };
  const centre = (k: number) => (k === 0 ? firstPound.x1 - half - 1.1 : k === last ? lastPound.x0 + half + 0.9 : (at(pounds, k).x0 + at(pounds, k).x1) / 2);
  const quay = new THREE.Vector3(keeperX - 0.2, keeperY, BACK - 0.55);

  /** Water levels, gate angles and the boat for a given travel value. */
  function layout() {
    const s = clamp(state.travel, 0, last);
    const k = Math.min(Math.floor(s), last - 1);
    const f = s - k;
    const drains = k > 0;
    const drain = drains ? ramp(f, 0, 0.42) : 0;
    const open = ramp(f, drains ? 0.4 : 0.02, drains ? 0.55 : 0.25) * (1 - ramp(f, 0.88, 1));
    const move = ramp(f, drains ? 0.5 : 0.2, 0.92);
    const levels = pounds.map((p, i) => (i === 0 ? p.hi : i === last ? p.lo : i < k ? p.lo : i === k ? THREE.MathUtils.lerp(p.hi, p.lo, drain) : p.hi));
    waters.forEach((water, i) => {
      const { hi, lo, bed, clear } = water.pound;
      const level = at(levels, i);
      water.surface.position.y = level;
      water.face.scale.y = level - bed;
      water.face.position.y = (level + bed) / 2;
      water.uniforms.uClear.value = hi === lo ? clear[1] : THREE.MathUtils.lerp(clear[0], clear[1], (hi - level) / (hi - lo));
    });
    gates.forEach(({ hinge, wheel }, i) => {
      hinge.rotation.y = i === k ? -open * 1.45 : 0;
      wheel.rotation.z = i === k ? (drain + open) * 9 : 0;
    });
    const x = THREE.MathUtils.lerp(centre(k), centre(k + 1), move);
    const y = THREE.MathUtils.lerp(at(levels, k), at(levels, k + 1), ramp(move, 0.4, 0.6));
    return { x, y, s, moving: move > 0 && move < 1 };
  }

  function draw() {
    const t = state.time;
    const { x, y, s, moving } = layout();
    for (const { uniforms } of waters) {
      uniforms.uTime.value = t;
      uniforms.uBoat.value.set(x, 0, moving ? 1 : 0.45);
    }
    boat.position.set(x, y + 0.12 + Math.sin(t * 1.3) * 0.025, 0.1);
    boat.rotation.z = Math.sin(t * 0.9) * 0.006;
    boat.rotation.x = Math.sin(t * 1.1) * 0.012;

    // The keeper's crane: ZEC is landed on the Zcash side, the pass is loaded below.
    const lift = moored ? state.minted : ramp(s, style.landAt ?? 1.02, (style.landAt ?? 1.02) + 0.3);
    const inHold = new THREE.Vector3(holdX - holdLength * 0.2, 0.42, 0);
    const target = quay.clone().sub(boat.position);
    zec.position.lerpVectors(inHold, target, ramp(lift, 0.15, 0.85));
    zec.position.y += Math.sin(lift * Math.PI) * 1.5;
    spare.forEach((crate, i) => { crate.visible = state.crates > i + 1; });
    memo.position.set(holdX + holdLength * 0.26, 0.42, 0);
    const minted = moored ? state.minted : ramp(s, last - 0.42, last - 0.22);
    const counter = booth.position.clone().sub(boat.position);
    counter.y += 0.9;
    pass.position.lerpVectors(counter, new THREE.Vector3(holdX - holdLength * 0.1, 0.42, 0.1), minted);
    pass.position.y += Math.sin(minted * Math.PI) * 1.3;
    pass.visible = !moored || minted > 0;
    const cover = Math.max(state.cover * (1 - lift), 0.06);
    tarp.position.set(cabinX + cabinLength / 2 + 0.05 + (holdLength * cover) / 2, 0.42, 0);
    tarp.scale.set(holdLength * cover, state.crates > 1 ? 2.8 : 1, 1);

    keeper.arm.rotation.x = -1.1 + Math.sin(t * 1.6) * 0.08;
    keeper.group.rotation.y = 0.2 + Math.atan2(x - keeperX, 3) * 0.7;
    lantern.scale.setScalar(state.viewer === 'merchant' ? 1.7 + Math.sin(t * 5) * 0.12 : 0.9);
    const hop = (figure: ReturnType<typeof person>, reader: Viewer, base: number, phase: number) => {
      const active = state.viewer === reader;
      figure.group.position.y = base + (active ? Math.abs(Math.sin(t * 2.6 + phase)) * 0.1 : 0);
      if (figure !== keeper) figure.arm.rotation.z = active ? 2.4 + Math.sin(t * 6) * 0.3 : 0.12;
    };
    hop(you, 'buyer', 0.32, 0);
    hop(keeper, 'merchant', keeperY, 0);
    onlookers.forEach((figure, i) => hop(figure, 'public', 0, i));
    for (const { duck, home, x: dx, z, phase } of ducks) {
      const drift = Math.sin(t * 0.22 + phase);
      duck.position.set(dx + drift * 0.8, home === firstPound ? home.hi : home.lo, z);
      duck.rotation.y = Math.cos(t * 0.22 + phase) > 0 ? 0 : Math.PI;
      duck.rotation.z = Math.sin(t * 2 + phase) * 0.05;
    }
    smoke.forEach((puff, i) => {
      const age = (t * 0.28 + i / 5) % 1;
      puff.position.set(boat.position.x + cabinX - cabinLength * 0.32 - age * 0.9, boat.position.y + 1.95 + age * 1.9, -0.2 - age * 0.3);
      puff.scale.setScalar(0.5 + age * 1.8);
      puff.material.opacity = (1 - age) * 0.75;
    });
    for (const crown of crowns) crown.rotation.z = Math.sin(t * 0.8 + crown.userData.sway) * 0.025;
    aim(x, y);
    renderer.render(scene, camera);
  }

  // ---- camera
  let view: View = { width: 1, height: 1, ground: 1, reach: 1 };
  const point = new THREE.Vector3();
  function aim(boatX: number, boatY: number) {
    const { width, height, ground: groundPx, reach, close = false, offsetX = 0, yaw = -0.2, pitch = 0.2 } = view;
    const midX = close ? boatX : (firstPound.x1 + lastPound.x0) / 2;
    const distance = reach / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (width / height));
    const midY = close ? boatY : (firstPound.hi + lastPound.bed) / 2;
    camera.aspect = width / height;
    camera.position.set(midX + Math.sin(yaw) * distance, midY + Math.sin(pitch) * distance, Math.cos(yaw) * Math.cos(pitch) * distance);
    camera.lookAt(midX, midY, 0);
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    point.set(midX, close ? boatY - 1.3 : lastPound.bed - 0.32, FRONT).project(camera);
    const offsetY = ((1 - point.y) / 2) * height - groundPx;
    camera.setViewOffset(width, height, offsetX, offsetY, width, height);
    camera.updateMatrixWorld();
    sun.position.set(midX - 9, midY + 17, 15);
    sun.target.position.set(midX, midY, 0);
    const box = Math.max(reach * 0.75, 12);
    if (sun.shadow.camera.right !== box) {
      Object.assign(sun.shadow.camera, { left: -box, right: box, top: 16, bottom: -16, near: 1, far: 60 });
      sun.shadow.camera.updateProjectionMatrix();
    }
  }

  const spots = {
    merchant: { object: keeper.group, above: 2.05 },
    public: { object: at(onlookers, 1).group, above: 2.05 },
    contract: { object: booth, above: 2.6 },
    payment: { object: zec, above: 0.75 },
    pass: { object: pass, above: 0.95 },
  };

  return {
    state,
    draw,
    width: () => view.width,
    resize(next: View) {
      view = next;
      renderer.setSize(view.width, view.height, false);
      draw();
    },
    paint(next: { name: string; small: string }) {
      board = next;
      paintBoard();
    },
    /** Page position of a named object, above its head or on its water. */
    locate(name: Spot) {
      if (name === 'zcash') point.set(firstPound.x1 - 4.2, firstPound.hi - 0.2, FRONT);
      else if (name === 'bnb') point.set(lastPound.x0 + 5.6, lastPound.lo - 0.2, FRONT);
      else {
        const { object, above } = spots[name];
        object.getWorldPosition(point);
        point.y += above;
      }
      point.project(camera);
      return { x: ((point.x + 1) / 2) * view.width, y: ((1 - point.y) / 2) * view.height };
    },
  };
}

export type Canal = ReturnType<typeof createCanal>;
