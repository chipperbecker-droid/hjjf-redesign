// Fireworks: one pool of points, flown entirely on the GPU.
import * as THREE from 'three';
import { glow, rand, samplePoints } from './kit.js';

const MAX = 30000;
const PALETTE = ['#ffc45a', '#ff5a3c', '#fff1cf', '#2fd6a8', '#ff7fb0', '#8fb8ff', '#c79bff'].map((c) => new THREE.Color(c));
const DRAG = 1.5;

export class Fireworks {
  constructor(shared, delawarePath) {
    this.shared = shared;
    this.head = 0;
    this.onBang = null;
    const g = (this.geo = new THREE.BufferGeometry());
    const mk = (name, n) => {
      const a = new THREE.BufferAttribute(new Float32Array(MAX * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.pos = mk('position', 3);
    this.vel = mk('aVel', 3);
    this.col = mk('aColor', 3);
    this.dat = mk('aData', 4); // birth, life, size, gravity
    this.dat.array.fill(-1e6);
    this.mesh = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec3 aVel, aColor; attribute vec4 aData;
          uniform float uTime, uHeight, uDay;
          varying vec3 vC;
          void main() {
            float t = uTime - aData.x, l = t / aData.y;
            if (t < 0. || l > 1. || aData.y <= 0.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vC = vec3(0.); return; }
            float e = (1. - exp(-${DRAG} * t)) / ${DRAG};
            vec3 p = position + aVel * e;
            p.y -= aData.w * (t - e) / ${DRAG};
            vec4 mv = modelViewMatrix * vec4(p, 1.);
            gl_Position = projectionMatrix * mv;
            float fade = 1. - smoothstep(.45, 1., l);
            float flick = l > .5 ? .55 + .45 * sin(uTime * 34. + position.x * 91. + aVel.y * 57.) : 1.;
            vC = mix(vec3(1.4), aColor, smoothstep(0., .12, l)) * fade * flick * 1.45 * mix(1., .7, uDay);
            float px = aData.z * projectionMatrix[1][1] * uHeight * .5 / -mv.z;
            gl_PointSize = clamp(px * (.6 + .4 * fade), 1.5, 90.);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vC;
          void main() {
            ${glow}
            gl_FragColor = vec4(vC * (halo * .7 + core * 1.3), 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;

    const text = (s) =>
      samplePoints(
        (x, w, h) => {
          x.font = `${h * 0.86}px Ultra`;
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          x.fillText(s, w / 2, h / 2);
        },
        s.length > 1 ? 340 : 130, 120, s.length > 1 ? 5 : 4, 1, 0.006,
      );
    this.shapes = {
      year: text('1956'),
      amp: text('&'),
      // The state outline is about 320 x 745 units in the source path.
      delaware: samplePoints(
        (x, w, h) => {
          const p = new Path2D(delawarePath);
          x.scale(h / 745, h / 745);
          x.translate(16, 0);
          x.lineWidth = 11;
          x.stroke(p);
        },
        190, 400, 6, 1.5,
      ),
      scales: samplePoints(
        (x) => {
          x.lineWidth = 7;
          x.lineCap = 'round';
          const l = (...p) => {
            x.beginPath();
            p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
            x.stroke();
          };
          l([150, 20], [150, 215]);
          l([100, 220], [200, 220]);
          l([40, 60], [150, 42], [260, 60]);
          for (const cx of [40, 260]) {
            l([cx, 60], [cx - 34, 140]);
            l([cx, 60], [cx + 34, 140]);
            x.beginPath();
            x.arc(cx, 140, 36, 0, Math.PI);
            x.stroke();
          }
        },
        300, 240, 6, 1.1,
      ),
    };
  }

  add(p, v, c, birth, life, size, grav) {
    const i = this.head;
    this.head = (this.head + 1) % MAX;
    this.pos.array.set([p.x, p.y, p.z], i * 3);
    this.vel.array.set([v.x, v.y, v.z], i * 3);
    this.col.array.set([c.r, c.g, c.b], i * 3);
    this.dat.array.set([birth, life, size, grav], i * 4);
  }

  /** still: place the burst already open, for people who have motion turned off */
  launch(at, right, { kind, scale = 1, delay = 0, still = false } = {}) {
    const start = this.head;
    kind ??= ['peony', 'peony', 'ring', 'willow', 'double', 'palm'][Math.floor(rand(6))];
    const now = this.shared.uTime.value + delay;
    const bang = still ? now - 1.15 : now + 1.05;
    const c1 = PALETTE[Math.floor(rand(PALETTE.length))];
    const c2 = PALETTE[Math.floor(rand(PALETTE.length))];
    const v = new THREE.Vector3();
    const p = new THREE.Vector3();

    if (!still) {
      const from = at.clone().add(new THREE.Vector3(rand(-14, 14), -Math.min(at.y, 110), 0));
      for (let i = 0; i < 26; i++) {
        const f = i / 26;
        p.lerpVectors(from, at, 1 - (1 - f) ** 2);
        this.add(p, v.set(rand(-1, 1), rand(-2, 1), 0), PALETTE[0], now + f * 1.05, rand(0.35, 0.8), 1.7 * scale, 6);
      }
    }

    const shape = this.shapes[kind];
    if (shape) {
      const s = 62 * scale;
      const c = kind === 'delaware' ? PALETTE[3] : kind === 'amp' ? PALETTE[1] : PALETTE[0];
      for (const [x, y] of shape) {
        v.copy(right).multiplyScalar(x * s * DRAG).add(p.set(0, y * s * DRAG, 0));
        this.add(at, v, c, bang + rand(0.05), rand(3.8, 4.6), 3.2 * scale, 1.2);
      }
    } else {
      const n = kind === 'ring' ? 70 : kind === 'palm' ? 26 : 130;
      const sp = rand(52, 74) * scale;
      const tail = kind === 'willow' || kind === 'palm' ? 9 : 4;
      const life = kind === 'willow' ? 3.6 : kind === 'palm' ? 2.8 : 2.2;
      const grav = kind === 'willow' ? 26 : kind === 'palm' ? 22 : 13;
      const tilt = new THREE.Euler(rand(-0.9, 0.9), rand(3), 0);
      for (let i = 0; i < n; i++) {
        if (kind === 'ring') {
          const a = (i / n) * Math.PI * 2;
          v.set(Math.cos(a), Math.sin(a), 0).applyEuler(tilt).multiplyScalar(sp * 1.1);
        } else {
          v.randomDirection().multiplyScalar(sp * rand(0.86, 1.05));
          if (kind === 'double' && i % 3 === 0) v.multiplyScalar(0.5);
        }
        const c = kind === 'willow' ? PALETTE[0] : kind === 'double' && i % 3 === 0 ? c2 : c1;
        const L = life * rand(0.8, 1.1);
        for (let k = 0; k < tail; k++) this.add(at, v, c, bang + k * 0.045, L, (2.6 - (k / tail) * 1.5) * scale, grav);
      }
    }
    this.upload(start);
    if (!still) this.onBang?.(delay + 1.05, scale);
  }

  upload(start) {
    const end = this.head;
    const ranges = end >= start ? [[start, end - start]] : [[start, MAX - start], [0, end]];
    for (const a of [this.pos, this.vel, this.col, this.dat]) {
      for (const [s, n] of ranges) if (n) a.addUpdateRange(s * a.itemSize, n * a.itemSize);
      a.onUpload(() => a.clearUpdateRanges());
      a.needsUpdate = true;
    }
  }

  clear() {
    this.dat.array.fill(-1e6);
    this.dat.clearUpdateRanges();
    this.dat.needsUpdate = true;
  }
}
