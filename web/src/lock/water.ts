import * as THREE from 'three';

/** Shared by every pound: the time, and the boat as x, z and speed, for its wake. */
export interface WaterClock {
  uT: { value: number };
  uBoat: { value: THREE.Vector4 };
}

const WAVES = `
varying vec3 wp;uniform float uT;uniform vec4 uBoat;
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
float waveHeight(vec2 p){
  float h=noise2(p*vec2(1.1,1.7)+vec2(uT*.32,uT*.1))*.6+noise2(p*vec2(2.7,3.9)-vec2(uT*.5,uT*.22))*.27+noise2(p*6.+vec2(uT*.7,-uT*.6))*.05;
  vec2 b=p-uBoat.xy;float back=-b.x*sign(uBoat.z+.0001);float v=abs(uBoat.z);
  float wake=smoothstep(0.,1.2,back)*exp(-max(back,0.)*.28)*smoothstep(.35+back*.42,.05+back*.2,abs(b.y));
  h+=wake*v*.5*sin(back*7.-uT*5.+abs(b.y)*6.);
  float rim=exp(-abs(length(b/vec2(2.1,1.02))-1.)*5.);h+=rim*.22*sin(length(b)*13.-uT*3.);
  return h;}`;

const WAVE_NORMAL = `
vec2 q=wp.xz;float e=.03;float h0=waveHeight(q);
vec3 wn=normalize(vec3(-(waveHeight(q+vec2(e,0))-h0)/e*.1,1.,-(waveHeight(q+vec2(0,e))-h0)/e*.1));
normal=normalize((viewMatrix*vec4(wn,0.)).xyz);`;

// The sun would burn white patches into the water, so its reflection is capped.
const SOFT_GLARE = `
reflectedLight.directSpecular=min(reflectedLight.directSpecular*.16,vec3(.1));
reflectedLight.indirectSpecular=min(reflectedLight.indirectSpecular,vec3(.1));`;

const after = (source: string, chunk: string, code: string): string => source.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);

export function waterMaterial(color: THREE.Color, options: THREE.MeshStandardMaterialParameters, clock: WaterClock): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.2, metalness: 0, ...options });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, clock);
    shader.vertexShader = after(after(shader.vertexShader, 'common', 'varying vec3 wp;'), 'begin_vertex', 'wp=(modelMatrix*vec4(position,1.)).xyz;');
    const waves = after(after(shader.fragmentShader, 'common', WAVES), 'lights_fragment_end', SOFT_GLARE);
    shader.fragmentShader = waves.replace('#include <normal_fragment_maps>', WAVE_NORMAL);
  };
  return material;
}
