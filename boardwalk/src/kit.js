// Small helpers for building the pier out of primitives.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const DEG = Math.PI / 180;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (t) => t * t * (3 - 2 * t);
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

/** Collects primitives and merges everything that shares a material into one mesh. */
export class Kit {
  constructor() {
    this.parts = new Map();
    this.bulbs = [];
    this.obj = new THREE.Object3D();
  }
  put(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const o = this.obj;
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.scale.set(sx, sy, sz);
    o.updateMatrix();
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(o.matrix);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    return this;
  }
  /** A straight bar between two points. */
  bar(mat, a, b, r = 0.2, seg = 6) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const d = vb.clone().sub(va);
    const g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    g.applyQuaternion(q);
    const m = va.add(vb).multiplyScalar(0.5);
    return this.put(mat, g, m.x, m.y, m.z);
  }
  /** mode: 0 steady, 1 chasing, 2 twinkling */
  bulb(x, y, z, color = GOLD, size = 1, mode = 0, phase = 0, delay = 0) {
    this.bulbs.push([x, y, z, color, size, mode, phase, delay]);
    return this;
  }
  build(bulbMaterial) {
    const group = new THREE.Group();
    for (const [mat, geos] of this.parts) group.add(new THREE.Mesh(mergeGeometries(geos, false), mat));
    if (this.bulbs.length) group.add(bulbPoints(this.bulbs, bulbMaterial));
    return group;
  }
}

export const GOLD = new THREE.Color('#ffb03a');
export const CREAM = new THREE.Color('#ffdca0');
export const CORAL = new THREE.Color('#ff5a3c');
export const GREEN = new THREE.Color('#2fd6a8');
export const ROSE = new THREE.Color('#ff7fb0');
export const BLUE = new THREE.Color('#7fb4ff');

function bulbPoints(list, material) {
  const n = list.length;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const dat = new Float32Array(n * 4);
  list.forEach(([x, y, z, c, size, mode, phase, delay], i) => {
    pos.set([x, y, z], i * 3);
    col.set([c.r, c.g, c.b], i * 3);
    dat.set([size, mode, phase, delay], i * 4);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aData', new THREE.BufferAttribute(dat, 4));
  const p = new THREE.Points(g, material);
  p.renderOrder = 5;
  return p;
}

const glow = /* glsl */ `
  float d = length(gl_PointCoord - .5) * 2.;
  if (d > 1.) discard;
  float core = smoothstep(.34, .16, d);
  float halo = pow(1. - d, 2.6);
`;

export function makeBulbMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aColor; attribute vec4 aData;
      uniform float uTime, uOn, uHeight, uDay;
      varying vec3 vC;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mv;
        float on = smoothstep(0., .12, uOn - aData.w);
        float b = 1.;
        if (aData.y > 1.5) b = .55 + .45 * sin(uTime * 2.4 + aData.z * 6.2831);
        else if (aData.y > .5) b = .22 + .78 * smoothstep(.35, .75, .5 + .5 * sin(aData.z * 6.2831 - uTime * 5.));
        vC = aColor * b * on * mix(1., .55, uDay);
        float px = aData.x * 2.6 * projectionMatrix[1][1] * uHeight * .5 / -mv.z;
        // Far bulbs keep a minimum size and dim instead of flickering out.
        vC *= clamp(px / 1.6, .25, 1.);
        gl_PointSize = on > 0. ? clamp(px, 1.6, 220.) : 0.;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC;
      void main() {
        ${glow}
        gl_FragColor = vec4(vC * halo * .34 + mix(vC, vec3(dot(vC, vec3(.4))), .35) * core * 1.15, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Points inside the shape a draw callback paints, centred, in units of `height`. */
export function samplePoints(draw, w, h, step, height, jitter = 0) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = x.strokeStyle = '#fff';
  draw(x, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const out = [];
  const k = height / h;
  for (let j = step / 2; j < h; j += step)
    for (let i = step / 2; i < w; i += step)
      if (d[(Math.floor(j) * w + Math.floor(i)) * 4 + 3] > 130)
        out.push([(i - w / 2) * k + rand(-jitter, jitter), (h / 2 - j) * k + rand(-jitter, jitter)]);
  return out;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export { glow };
