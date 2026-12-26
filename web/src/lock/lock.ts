import * as THREE from 'three';
import { buildLock, createMaterials, GATE, HALF, HOLD_X } from './build.ts';
import { waterMaterial, type WaterClock } from './water.ts';

/** Water levels: the Zcash side stands high, the BNB Chain side low. */
const HIGH = -0.8;
const LOW = -2;

/** Where the boat's stage sits in the canvas, in pixels, and the camera's angle in degrees. */
export interface View {
  px: number;
  py: number;
  unit: number;
  pitch: number;
  yaw?: number;
  x: number;
  z: number;
}

export interface LockOptions {
  view: (width: number, height: number, t: number) => View;
  /** How far the boat starts before the lock, and how far it goes past it. */
  start: number;
  end: number;
}

export interface Lock {
  /** `t` runs 0 to 4: enter, lift the cargo off, lower the water, leave. */
  state: { t: number; crates: number };
  /** Prints the pass that lies on the boat. */
  name: (pass: string) => void;
  draw: () => void;
  play: (on: boolean) => void;
}

const clamp = (value: number, min = 0, max = 1): number => Math.min(max, Math.max(min, value));
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const radians = (degrees: number): number => (degrees * Math.PI) / 180;
/** 0 before `from`, 1 after `to`, eased in between. */
const span = (t: number, from: number, to: number): number => {
  const k = clamp((t - from) / (to - from));
  return k * k * (3 - 2 * k);
};

function studio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene();
  const sky = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 p;void main(){float h=p.y*.5+.5;vec3 c=mix(vec3(.34,.35,.35),vec3(1.05,1.08,1.1),smoothstep(.35,.95,h));c*=.82+.3*sin(p.x*5.+p.z*3.)*sin(p.z*4.-p.x);gl_FragColor=vec4(c,1.);}',
  });
  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 4.9), side: THREE.DoubleSide }));
  lamp.position.set(-13, 5, -9);
  lamp.lookAt(0, 0, 0);
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), sky), lamp);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02);
  generator.dispose();
  return texture;
}

function passTexture(): { texture: THREE.Texture; print: (name: string) => void } {
  const canvas = Object.assign(document.createElement('canvas'), { width: 720, height: 336 });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const print = (name: string): void => {
    const g = canvas.getContext('2d');
    if (!g) return;
    g.fillStyle = '#f4f3ee';
    g.fillRect(0, 0, 720, 336);
    g.strokeStyle = g.fillStyle = '#1b2021';
    g.lineWidth = 7;
    g.setLineDash([]);
    g.strokeRect(20, 20, 680, 296);
    g.setLineDash([13, 11]);
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(560, 22);
    g.lineTo(560, 314);
    g.stroke();
    g.font = '700 126px "Radio Canada Big Variable"';
    g.fillText('PASS', 52, 176);
    g.font = '600 52px "Radio Canada Big Variable"';
    g.fillText(name, 56, 262);
    for (let i = 0; i < 9; i++) g.fillRect(592, 60 + i * 24, 76, i % 3 ? 9 : 15);
    texture.needsUpdate = true;
  };
  return { texture, print };
}

function createSun(scene: THREE.Scene): THREE.DirectionalLight {
  const sun = new THREE.DirectionalLight('#fffcf6', 2.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 10, bottom: -10, near: 1, far: 50 });
  scene.add(sun, sun.target, new THREE.HemisphereLight('#eef4f6', '#8d8b84', 0.55));
  return sun;
}

/** Opaque water is Zcash, clear water is BNB Chain, and the chamber turns from one into the other. */
function createWater(scene: THREE.Scene, clock: WaterClock) {
  const deep = new THREE.Color('#27343a');
  const clear = new THREE.Color('#9fb1b0');
  const pound = (from: number, to: number, half: number, color: THREE.Color, options: THREE.MeshStandardMaterialParameters) => {
    const material = waterMaterial(color, options, clock);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(to - from, half * 2).rotateX(-Math.PI / 2).translate((from + to) / 2, 0, 0), material);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return { mesh, material };
  };
  pound(-40, -GATE - 0.35, 3.4, deep, {}).mesh.position.y = HIGH;
  pound(GATE - 0.35, 40, 3.4, clear, { transparent: true, opacity: 0.5 }).mesh.position.y = LOW;
  const chamber = pound(-GATE - 0.35, GATE - 0.35, HALF, deep, { transparent: true });
  return (level: number, cleared: number): void => {
    chamber.mesh.position.y = level;
    chamber.material.color.copy(deep).lerp(clear, cleared);
    chamber.material.opacity = mix(1, 0.5, cleared);
  };
}

/** The crane takes the cargo to the quay: the ZEC stays on the Zcash side. */
function poseCrane(parts: ReturnType<typeof buildLock>, t: number, level: number): void {
  const aboard = t < 1.22;
  const deckY = level + 0.5;
  const quayY = 0.1;
  const z = mix(0, -3.85, span(t, 1.44, 1.72));
  const y = aboard ? parts.boat.position.y + 0.42 : mix(mix(deckY, 1.75, span(t, 1.22, 1.46)), quayY, span(t, 1.72, 1.88));
  parts.cargo.position.set(aboard ? parts.boat.position.x + HOLD_X : HOLD_X, y, z);
  const lowering = mix(2.5, deckY + 0.66, span(t, 1.02, 1.2));
  const hook = aboard ? lowering : t < 1.9 ? y + 0.64 : mix(quayY + 0.64, 2.5, span(t, 1.9, 2.02));
  parts.spreader.position.set(HOLD_X, hook, z);
  parts.trolley.position.set(HOLD_X, 3.36, z);
  parts.ropes.forEach((rope, i) => {
    rope.scale.y = 3.3 - hook;
    rope.position.set(HOLD_X + (i ? 0.3 : -0.3), (3.3 + hook) / 2, z);
  });
}

/** Draws one canal lock. It only runs while it is playing and on screen. */
export function createLock(canvas: HTMLCanvasElement, { view, start, end }: LockOptions): Lock {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  scene.environmentIntensity = 0.5;
  scene.background = new THREE.Color('#c4c7c6');
  const sun = createSun(scene);
  const pass = passTexture();
  pass.print('Day pass');
  const parts = buildLock(scene, createMaterials(pass.texture));
  parts.boat.position.x = start;
  const clock: WaterClock = { uT: { value: 0 }, uBoat: { value: new THREE.Vector4(start, 0, 0, 0) } };
  const fillChamber = createWater(scene, clock);
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  const state = { t: 0, crates: 1 };
  let width = 1;
  let height = 1;
  let speed = 0;
  let playing = false;
  let visible = true;
  let request = 0;
  let last = 0;

  const pose = (dt: number): void => {
    const { t } = state;
    const x = mix(start, 0, span(t, 0, 0.86)) + end * span(t, 3, 4);
    if (dt > 0) speed += (clamp((x - parts.boat.position.x) / dt / 2.4, -1, 1) - speed) * Math.min(1, dt * 4);
    const time = clock.uT.value;
    const level = mix(HIGH, LOW, span(t, 2.02, 2.68));
    const bob = Math.sin(time * 1.3) * 0.018;
    parts.boat.position.set(x, (x > GATE + 1 ? LOW : level) + 0.08 + bob, 0);
    parts.boat.rotation.set(Math.sin(time * 0.9) * 0.012, 0, bob * 0.3);
    clock.uBoat.value.set(x, 0, speed, 0);
    fillChamber(level, span(t, 2.2, 2.7));
    const upperOpen = 1 - span(t, 0.78, 1);
    const lowerOpen = span(t, 2.7, 3.02);
    for (const { leaf, side, lower } of parts.gates) leaf.rotation.y = side * mix(1.93, Math.PI - 0.045, lower ? lowerOpen : upperOpen);
    poseCrane(parts, t, level);
    parts.crates.forEach((crate, i) => (crate.visible = state.crates > 1 || i === 1));
  };

  const place = (): void => {
    const { px, py, unit, pitch, yaw = 0, x, z } = view(width, height, state.t);
    const distance = height / (2 * Math.tan(radians(camera.fov) / 2) * unit);
    const flat = distance * Math.cos(radians(pitch));
    camera.aspect = width / height;
    camera.near = Math.max(1, distance - 30);
    camera.far = distance + 50;
    camera.position.set(x + flat * Math.sin(radians(yaw)), distance * Math.sin(radians(pitch)), z + flat * Math.cos(radians(yaw)));
    camera.lookAt(x, 0, z);
    camera.setViewOffset(width, height, width / 2 - px, height / 2 - py, width, height);
    sun.position.set(x - 9, 17, z - 8.5);
    sun.target.position.set(x, 0, 0);
  };

  const frame = (now: number): void => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    clock.uT.value += dt;
    pose(dt);
    place();
    renderer.render(scene, camera);
  };
  const draw = (): void => frame(performance.now());
  const loop = (now: number): void => {
    frame(now);
    request = playing && visible ? requestAnimationFrame(loop) : 0;
  };
  const wake = (): void => {
    if (!playing || !visible || request) return;
    last = performance.now();
    request = requestAnimationFrame(loop);
  };
  const resize = (): void => {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    ({ width, height } = box);
    renderer.setPixelRatio(Math.min(devicePixelRatio, width < 700 ? 2 : 1.6));
    renderer.setSize(width, height, false);
    draw();
  };

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((changes) => {
    visible = changes.at(-1)?.isIntersecting ?? false;
    wake();
  }, { rootMargin: '80px' }).observe(canvas);
  resize();
  return {
    state,
    name: pass.print,
    draw,
    play: (on) => {
      playing = on;
      wake();
    },
  };
}
