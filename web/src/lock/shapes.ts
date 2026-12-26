import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function box(w: number, h: number, d: number, x = 0, y = 0, z = 0, radius = 0): THREE.BufferGeometry {
  return (radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d)).translate(x, y, z);
}

export function tube(radius: number, length: number, x: number, y: number, z: number, axis: 'x' | 'y' = 'y'): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 12);
  if (axis === 'x') geometry.rotateZ(Math.PI / 2);
  return geometry.translate(x, y, z);
}

export const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));

/** Texture coordinates taken from position, so concrete joints line up across every block. */
export function worldUV(geometry: THREE.BufferGeometry, scale: number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [ax, ay, az] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    const flat = ay >= ax && ay >= az;
    const facing = az >= ax;
    uv[2 * i] = (flat || facing ? x : z) / scale;
    uv[2 * i + 1] = (flat ? z : y) / scale;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}
