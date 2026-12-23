// Everything that stands on, over or beyond the pier. One unit is one metre.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Kit, DEG, GOLD, CREAM, CORAL, GREEN, ROSE, BLUE, samplePoints, canvasTexture, rand } from './kit.js';

const { sin, cos, PI } = Math;
const TAU = PI * 2;
const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 20);
const ball = new THREE.SphereGeometry(1, 20, 14);
const cone4 = new THREE.ConeGeometry(1, 1, 4).rotateY(PI / 4);
const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const std = (color, o = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, ...o });

export function makeMaterials() {
  return {
    gold: std('#e8a63a', { metalness: 1, roughness: 0.24 }),
    bigGold: std('#f0a838', { metalness: 1, roughness: 0.3 }),
    white: std('#fff1dc'),
    coral: std('#f4502f', { roughness: 0.35 }),
    green: std('#0c5a4c', { roughness: 0.35 }),
    rose: std('#d9748a'),
    brick: std('#96402c', { roughness: 0.85 }),
    slate: std('#3a3f55', { roughness: 0.8 }),
    wood: std('#8a6a58', { roughness: 0.9 }),
    stone: std('#9d93b8', { roughness: 0.8 }),
    window: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc873').multiplyScalar(1.5) }),
    glass: std('#bfe9ff', { roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.45 }),
  };
}

/* ---------- Sky ---------- */
export function makeSky(shared) {
  const u = {
    uTime: shared.uTime,
    uTop: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uLow: { value: new THREE.Color() },
    uStars: { value: 0 },
    uSun: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(2400, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: u,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vD;
        uniform vec3 uTop, uMid, uLow; uniform float uStars, uSun, uTime;
        float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        void main() {
          vec3 d = normalize(vD);
          float h = max(d.y, 0.);
          vec3 c = mix(uLow, uMid, smoothstep(0., .22, h));
          c = mix(c, uTop, smoothstep(.12, .62, h));
          // Stars
          vec3 q = d * 190.; vec3 id = floor(q);
          float r = hash(id);
          float s = smoothstep(.45, .0, length(fract(q) - .5)) * step(.985, r);
          c += s * uStars * (.6 + .4 * sin(uTime * 2. + r * 900.)) * smoothstep(.02, .3, h) * vec3(1., .93, .85);
          // Sunrise: a disc on the horizon throwing a slow wheel of rays
          vec2 p = vec2(atan(d.x, -d.z), d.y - uSun * .16 + .06);
          float r2 = length(p), a = atan(p.y, p.x);
          float ray = smoothstep(-.15, .35, sin(a * 18. + uTime * .12));
          float front = step(0., -d.z);
          c += front * uSun * vec3(1., .55, .22) * exp(-r2 * 3.2) * (.45 + .4 * ray);
          c = mix(c, vec3(2.1, 1.35, .62), front * uSun * smoothstep(.118, .112, r2));
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.renderOrder = -10;
  return { mesh, u };
}

/* ---------- Sea ---------- */
export function makeSea(shared, sky, size) {
  const sea = new Reflector(new THREE.PlaneGeometry(4800, 4800), {
    textureWidth: size,
    textureHeight: size,
    clipBias: 0.02,
    multisample: 0,
    shader: {
      name: 'Sea',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 }, uLow: { value: new THREE.Color() }, uTop: { value: new THREE.Color() } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vP;
        void main(){ vUv = textureMatrix * vec4(position,1.); vP = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform float uTime; uniform vec3 uLow, uTop; varying vec4 vUv; varying vec3 vP;
        vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1,311.7)), dot(p, vec2(269.5,183.3))); return -1. + 2. * fract(sin(p) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f);
          return mix(mix(dot(h2(i), f), dot(h2(i+vec2(1,0)), f-vec2(1,0)), u.x), mix(dot(h2(i+vec2(0,1)), f-vec2(0,1)), dot(h2(i+vec2(1)), f-vec2(1)), u.x), u.y); }
        void main() {
          float dist = length(vP - cameraPosition);
          vec2 w = vP.xz;
          float a = n(w * .11 + uTime * vec2(.35, .22)) + .6 * n(w * vec2(.32, .5) - uTime * vec2(.3, .5));
          float b = n(w * .13 - uTime * vec2(.2, .4) + 7.) + .5 * n(w * .62 + uTime * .7);
          float amp = .075 * exp(-dist * .0025) + .008;
          vec2 uv = vUv.xy / vUv.w + vec2(a * .45, b * 1.5) * amp;
          // Stretch reflections towards the viewer, as rippled water does
          vec3 r = texture2D(tDiffuse, uv).rgb * .4 + texture2D(tDiffuse, uv + vec2(0., amp * .5)).rgb * .3 + texture2D(tDiffuse, uv - vec2(0., amp * .6)).rgb * .3;
          float view = normalize(cameraPosition - vP).y;
          float fres = .28 + .72 * pow(1. - clamp(view, 0., 1.), 3.);
          vec3 deep = uTop * .35 + vec3(.0, .018, .03);
          vec3 c = mix(deep, r, fres);
          c = mix(c, uLow, smoothstep(700., 2300., dist));
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  sea.rotation.x = -PI / 2;
  const u = sea.material.uniforms;
  u.uTime = shared.uTime;
  u.uLow = sky.u.uLow;
  u.uTop = sky.u.uTop;
  // Points are sized in pixels, so tell them about the smaller target while it renders.
  const draw = sea.onBeforeRender;
  let skip = 0;
  sea.every = 1;
  sea.onBeforeRender = (r, s, c) => {
    if (skip++ % sea.every) return;
    const h = shared.uHeight.value;
    shared.uHeight.value = sea.getRenderTarget().height;
    draw.call(sea, r, s, c);
    shared.uHeight.value = h;
  };
  return sea;
}

/* ---------- Pier: deck, lamps, booths, sign and the four year arches ---------- */
const signFont = (px) => `800 ${px}px Jost`;

function letters(kit, text, { x = 0, y, z, height, width, color, delay = 0, mode = 0, size = 0.42, step = 7, facing = 1 }) {
  const w = Math.ceil(text.length * 78 + 60);
  const pts = samplePoints(
    (c, cw, ch) => {
      c.font = signFont(104);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.letterSpacing = '7px';
      c.fillText(text, cw / 2, ch / 2 + 4);
    },
    w, 100, step, height,
  );
  // Squeeze to the board if the word runs wide
  const k = Math.min(1, width / 2 / Math.max(...pts.map((p) => Math.abs(p[0]))));
  for (const p of pts) (p[0] *= k), (p[1] *= Math.max(k, 0.82));
  for (const [px, py] of pts) kit.bulb(x + px * facing, y + py, z, color, size, mode, rand(), delay + (px / height) * 0.12);
}

export function makePier(M, bulbMat) {
  const k = new Kit();
  const FRONT = 90;
  const BACK = -150;
  const len = FRONT - BACK;
  const mid = (FRONT + BACK) / 2;
  const lit = (z) => 0.4 + (FRONT - z) * 0.011; // the lights come on in a wave down the pier

  const planks = canvasTexture(256, 1024, (c, w, h) => {
    for (let y = 0; y < h; y += 16) {
      c.fillStyle = `hsl(${rand(12, 24)} ${rand(18, 28)}% ${rand(36, 50)}%)`;
      c.fillRect(0, y, w, 15);
      c.fillStyle = '#20122a';
      c.fillRect(0, y + 15, w, 1);
      c.fillRect(rand(w), y, 2, 15);
    }
  });
  planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
  planks.repeat.set(1, 13);
  const deckMat = std('#ffffff', { map: planks, roughness: 0.75 });
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(22, len), deckMat);
  deck.rotation.x = -PI / 2;
  deck.position.set(0, 4.02, mid);

  k.put(M.wood, box, 0, 3.4, mid, 0, 0, 0, 22, 1.2, len);
  for (let z = FRONT - 2; z > BACK; z -= 12)
    for (const x of [-9.5, 0, 9.5]) k.put(M.wood, cyl, x, 0, z, 0, 0, 0, 0.45, 8, 0.45);
  for (const s of [-1, 1]) {
    k.put(M.white, box, s * 10.8, 5.3, mid, 0, 0, 0, 0.16, 0.16, len);
    k.put(M.white, box, s * 10.8, 4.7, mid, 0, 0, 0, 0.1, 0.1, len);
    for (let z = FRONT; z >= BACK; z -= 3) {
      k.put(M.white, box, s * 10.8, 4.7, z, 0, 0, 0, 0.16, 1.5, 0.16);
      k.bulb(s * 10.8, 5.6, z, CREAM, 0.34, 1, z / 12, lit(z));
      k.bulb(s * 11.05, 3.4, z + 1.5, CORAL, 0.34, 1, z / 12, lit(z));
    }
  }

  // Curved lamp posts, like the ones on the Rehoboth boardwalk, with strings of lights between them
  const arm = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([[0, 0, 0], [0, 7, 0], [-0.7, 8.6, 0], [-3, 9.2, 0]].map((p) => new THREE.Vector3(...p))), 16, 0.13, 6);
  for (let z = FRONT - 10, i = 0; z > BACK; z -= 16, i++)
    for (const s of [-1, 1]) {
      k.put(M.green, arm, s * 10.3, 4, z, 0, s < 0 ? PI : 0, 0);
      k.put(M.white, ball, s * 7.3, 13.1, z, 0, 0, 0, 0.5, 0.3, 0.5);
      k.bulb(s * 7.3, 12.8, z, GOLD, 1, 0, 0, lit(z));
      const z2 = z - 16;
      for (let t = 0; t < 1; t += 0.06) {
        const x = s * (7.3 - 14.6 * t);
        k.bulb(x, 13.1 - sin(t * PI) * 2.3, z + (z2 - z) * t, [GOLD, CORAL, GREEN, ROSE][Math.round(t / 0.06) % 4], 0.42, 2, rand(), lit(z));
      }
      // White slatted benches
      if (i % 2) {
        k.put(M.white, box, s * 9.6, 4.75, z - 5, 0, 0, 0, 1.1, 0.12, 4);
        k.put(M.white, box, s * 10.1, 5.3, z - 5, 0, 0, 0, 0.12, 0.9, 4);
        for (const d of [-1.7, 1.7]) k.put(M.white, box, s * 9.6, 4.35, z - 5 + d, 0, 0, 0, 1, 0.8, 0.14);
      }
    }

  // Striped booths
  const stripes = canvasTexture(256, 32, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#fff1dc' : '#f4502f';
      c.fillRect((i * w) / 8, 0, w / 8 + 1, h);
    }
  });
  const stripes2 = canvasTexture(256, 32, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#fff1dc' : '#0f6b5a';
      c.fillRect((i * w) / 8, 0, w / 8 + 1, h);
    }
  });
  const tent = [std('#fff', { map: stripes }), std('#fff', { map: stripes2 })];
  const roof = new THREE.ConeGeometry(2.7, 2.2, 8, 1, true);
  [77, 53, 31, 9, -72, -92, -114, -136].forEach((z, i) => {
    for (const s of [-1, 1]) {
      const t = tent[(i + (s > 0)) % 2];
      k.put(M.white, cyl, s * 8.2, 4.7, z, 0, 0, 0, 1.9, 1.3, 1.9);
      for (let a = 0; a < 4; a++) k.put(M.gold, cyl, s * 8.2 + 1.9 * cos(a * 1.57 + 0.78), 6, z + 1.9 * sin(a * 1.57 + 0.78), 0, 0, 0, 0.07, 3, 0.07);
      k.put(t, roof, s * 8.2, 8.4, z);
      k.put(M.gold, ball, s * 8.2, 9.6, z, 0, 0, 0, 0.22);
      for (let a = 0; a < 14; a++) k.bulb(s * 8.2 + 2.7 * cos((a / 14) * TAU), 7.3, z + 2.7 * sin((a / 14) * TAU), a % 2 ? GOLD : CREAM, 0.38, 1, a / 7, lit(z));
      k.bulb(s * 8.2, 6.4, z, GOLD, 1.3, 0, 0, lit(z));
    }
  });

  // Entrance sign
  const sy = 22;
  const sz = 90;
  const board = new THREE.Shape();
  board.moveTo(-38, -9);
  board.lineTo(38, -9);
  board.quadraticCurveTo(43, 0, 38, 8);
  board.quadraticCurveTo(18, 10, 10, 14);
  board.quadraticCurveTo(0, 21, -10, 14);
  board.quadraticCurveTo(-18, 10, -38, 8);
  board.quadraticCurveTo(-43, 0, -38, -9);
  const edge = board.getSpacedPoints(150);
  k.put(M.green, new THREE.ExtrudeGeometry(board, { depth: 1, bevelEnabled: false, curveSegments: 20 }), 0, sy, sz - 1);
  k.put(M.gold, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge.slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0)), true), 300, 0.5, 8, true), 0, sy, sz);
  edge.forEach((p, i) => k.bulb(p.x, sy + p.y, sz + 0.6, GOLD, 0.95, 1, i / 6, 0.2));
  letters(k, 'HUDSON JONES', { y: sy + 3.4, z: sz + 0.5, height: 9.6, width: 66, color: CREAM, size: 0.66, delay: 0.7 });
  letters(k, 'JAYWORK & FISHER', { y: sy - 4.6, z: sz + 0.5, height: 8.2, width: 72, color: GOLD, size: 0.6, delay: 1.1 });
  // A star of bulbs in the crest
  for (let a = 0; a < 16; a++)
    for (let r = 0; r < 5; r++) k.bulb((r * 0.75 + 0.3) * cos((a / 16) * TAU), sy + 13.2 + (r * 0.75 + 0.3) * sin((a / 16) * TAU), sz + 0.5, r % 2 ? CORAL : GOLD, 0.7, 1, r / 5, 0.4);
  for (const x of [-32, -13, 13, 32]) k.put(M.gold, cyl, x, 7, sz - 0.6, 0, 0, 0, 0.6, 15, 0.6);

  // The firm's history, one arch per date
  const arches = [[64, '1956', GOLD], [42, '1960', ROSE], [20, '1977', GREEN], [-2, 'TODAY', CORAL]];
  for (const [z, label, color] of arches) {
    for (let j = 0; j < 3; j++) {
      const r = 6.4 + j * 0.75;
      k.put(j === 1 ? M.gold : M.coral, new THREE.TorusGeometry(r, 0.2, 8, 40, PI), 0, 8, z);
      for (const s of [-1, 1]) k.put(j === 1 ? M.gold : M.coral, cyl, s * r, 6, z, 0, 0, 0, 0.2, 4, 0.2);
      for (let a = 0; a <= 34; a++) k.bulb(r * cos((a / 34) * PI), 8 + r * sin((a / 34) * PI), z + 0.3, j === 1 ? CREAM : color, 0.5, 1, a / 8.5 + j * 0.33, lit(z));
    }
    const w = label.length * 3.4 + 2.5;
    k.put(M.green, box, 0, 18.6, z - 0.3, 0, 0, 0, w, 6, 0.4);
    k.put(M.gold, box, 0, 18.6, z - 0.4, 0, 0, 0, w + 0.7, 6.7, 0.3);
    letters(k, label, { y: 18.6, z: z + 0.1, height: 6.6, width: w - 2.6, color: CREAM, size: 0.4, delay: lit(z) });
    for (let i = 0; i < 30; i++) {
      const t = (i / 30) * 2 * (w + 6);
      const [px, py] = t < w ? [t - w / 2, 3] : t < w + 6 ? [w / 2, 3 - (t - w)] : t < 2 * w + 6 ? [w / 2 - (t - w - 6), -3] : [-w / 2, -3 + (t - 2 * w - 6)];
      k.bulb(px, 18.6 + py, z + 0.1, color, 0.6, 1, i / 5, lit(z));
    }
  }

  // Side decks for the carousel and the wheel
  for (const [x, z, r] of [[40, -50, 21], [-60, -110, 20]]) {
    k.put(M.wood, cyl, x, 3.4, z, 0, 0, 0, r, 1.2, r);
    k.put(M.wood, box, x / 2, 3.4, z, 0, 0, 0, Math.abs(x), 1.2, 9);
    for (let a = 0; a < 60; a++) k.bulb(x + r * cos((a / 60) * TAU), 4.4, z + r * sin((a / 60) * TAU), CREAM, 0.4, 1, a / 10, lit(z));
    for (let a = 0; a < 10; a++) k.put(M.wood, cyl, x + r * 0.85 * cos((a / 10) * TAU), 0, z + r * 0.85 * sin((a / 10) * TAU), 0, 0, 0, 0.5, 8, 0.5);
  }
  const g = k.build(bulbMat);
  g.add(deck);
  return g;
}

/* ---------- Roller coaster ---------- */
export function makeCoaster(M, bulbMat) {
  const pts = [[70, 8, -95], [95, 20, -88], [128, 52, -110], [150, 58, -140], [150, 14, -168], [128, 36, -192], [104, 12, -205], [84, 30, -190], [72, 10, -165], [96, 26, -140], [84, 9, -118]];
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), true, 'centripetal');
  const k = new Kit();
  const n = 260;
  const side = new THREE.Vector3();
  const L = [];
  const R = [];
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt(i / n);
    const t = curve.getTangentAt(i / n);
    side.set(-t.z, 0, t.x).normalize();
    const a = p.clone().addScaledVector(side, 1);
    const b = p.clone().addScaledVector(side, -1);
    L.push(a);
    R.push(b);
    k.bulb(a.x, a.y - 0.4, a.z, i % 2 ? ROSE : GOLD, 0.62, 1, i / 9, 1.6 + i * 0.004);
    if (i % 2 === 0) k.bar(M.white, a.toArray(), b.toArray(), 0.1, 4);
    if (i % 6 === 0) {
      k.bar(M.white, [a.x, a.y, a.z], [a.x + side.x * 2, 0, a.z + side.z * 2], 0.2, 5);
      k.bar(M.white, [b.x, b.y, b.z], [b.x - side.x * 2, 0, b.z - side.z * 2], 0.2, 5);
    }
  }
  for (const rail of [L, R]) k.put(M.coral, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail, true), 500, 0.22, 5, true));
  const group = k.build(bulbMat);

  const cars = [];
  for (let i = 0; i < 6; i++) {
    const c = new Kit();
    c.put(i ? M.green : M.coral, box, 0, 1, 0, 0, 0, 0, 2.2, 1.2, 3).put(M.gold, box, 0, 1.7, 0, 0, 0, 0, 2.4, 0.2, 3.2);
    if (!i) c.put(M.gold, ball, 0, 1.2, 1.7, 0, 0, 0, 1, 0.7, 0.8).bulb(0, 1.3, 2.7, CREAM, 2.4);
    c.bulb(1.2, 1.2, 0, GOLD, 0.8).bulb(-1.2, 1.2, 0, GOLD, 0.8);
    const g = c.build(bulbMat);
    group.add(g);
    cars.push(g);
  }
  let u = 0;
  const q = new THREE.Vector3();
  group.tick = (dt) => {
    const y = curve.getPointAt(u % 1).y;
    u += (dt * Math.sqrt(Math.max(40, (66 - y) * 19))) / curve.getLength();
    cars.forEach((c, i) => {
      const t = (((u - i * 0.0072) % 1) + 1) % 1;
      curve.getPointAt(t, c.position);
      c.lookAt(q.copy(c.position).add(curve.getTangentAt(t)));
    });
  };
  group.tick(0);
  return group;
}

/* ---------- Carousel: one gilded figure for each practice area ---------- */
const FIGURES = {
  'real-estate': (k, M) => {
    k.put(M.white, box, 0, 1.1, 0, 0, 0, 0, 2.8, 2.2, 2.2).put(M.coral, cone4, 0, 3, 0, 0, 0, 0, 2.5, 1.6, 2.1);
    k.put(M.brick, box, 0.9, 3.2, 0, 0, 0, 0, 0.4, 1.4, 0.4).put(M.green, box, 0, 0.75, 1.12, 0, 0, 0, 0.7, 1.4, 0.1);
    for (const x of [-0.95, 0.95]) k.put(M.window, box, x, 1.3, 1.12, 0, 0, 0, 0.55, 0.7, 0.1);
  },
  'landlord-tenant-law': (k, M) => {
    k.put(M.gold, new THREE.TorusGeometry(0.95, 0.27, 12, 30), 0, 3, 0).put(M.gold, cyl, 0, 1, 0, 0, 0, 0, 0.24, 2.4, 0.24);
    k.put(M.gold, box, 0.55, 0.2, 0, 0, 0, 0, 0.9, 0.4, 0.3).put(M.gold, box, 0.45, 0.85, 0, 0, 0, 0, 0.7, 0.35, 0.3).put(M.coral, ball, 0, 3, 0, 0, 0, 0, 0.45);
  },
  'trusts-wills-estates': (k, M) => {
    k.put(M.white, box, 0, 1.7, 0, -0.12, 0, 0, 2.2, 2.6, 0.12);
    for (const y of [0.35, 3.1]) k.put(M.white, cyl, 0, y, 0.1, 0, 0, PI / 2, 0.35, 2.4, 0.35);
    for (const y of [0.35, 3.1]) for (const s of [-1, 1]) k.put(M.gold, ball, s * 1.35, y, 0.1, 0, 0, 0, 0.3);
    for (let i = 0; i < 4; i++) k.put(M.slate, box, 0, 2.6 - i * 0.35, 0.16, -0.12, 0, 0, 1.6, 0.07, 0.05);
    k.put(M.coral, cyl, 0.6, 1, 0.3, PI / 2, 0, 0, 0.34, 0.14, 0.34);
  },
  'alcoholic-beverage-licensing': (k, M) => {
    k.put(M.glass, lathe([[0.12, 1.5], [1.6, 3.4]])).put(M.gold, lathe([[0, 0], [1, 0.05], [0.14, 0.25], [0.1, 1.5]]));
    k.put(M.coral, lathe([[0.02, 1.55], [1.2, 2.95], [0, 2.95]])).put(M.green, ball, 0.35, 3.15, 0, 0, 0, 0, 0.35).put(M.gold, cyl, 0.5, 3.3, 0, 0, 0, -0.9, 0.05, 2.6, 0.05);
  },
  'business-law': (k, M) => {
    k.put(M.brick, box, 0, 1.3, 0, 0, 0, 0, 3.2, 2.2, 1).put(M.gold, box, 0, 1.5, 0, 0, 0, 0, 3.26, 0.14, 1.06);
    k.put(M.gold, new THREE.TorusGeometry(0.55, 0.13, 8, 20, PI), 0, 2.4, 0);
    for (const x of [-0.9, 0.9]) k.put(M.gold, box, x, 1.5, 0.5, 0, 0, 0, 0.4, 0.5, 0.14);
  },
  'civil-litigation': (k, M) => {
    k.put(M.brick, cyl, 0, 2.6, 0, 0, 0, PI / 2 - 0.5, 0.75, 2.2, 0.75);
    for (const s of [-1, 1]) k.put(M.gold, cyl, s * 0.95 * cos(0.5), 2.6 - s * 0.95 * sin(0.5), 0, 0, 0, PI / 2 - 0.5, 0.82, 0.3, 0.82);
    k.put(M.brick, cyl, -0.75, 1.3, 0, 0, 0, -0.5, 0.16, 2.8, 0.16).put(M.gold, cyl, 0.3, 0.15, 0, 0, 0, 0, 1.2, 0.35, 1.2);
  },
  'condominium-homeowners-association-law': (k, M) => {
    for (const [x, h] of [[-0.85, 3], [0.55, 4]]) {
      k.put(M.white, box, x, h / 2, 0, 0, 0, 0, 1.25, h, 1.4).put(M.gold, box, x, h + 0.08, 0, 0, 0, 0, 1.45, 0.16, 1.6);
      for (let y = 0.5; y < h - 0.2; y += 0.6) for (const w of [-0.32, 0.32]) k.put(M.window, box, x + w, y, 0.71, 0, 0, 0, 0.32, 0.34, 0.06);
    }
  },
  'corporations-llcs': (k, M) => {
    k.put(M.slate, lathe([[0, 0.5], [1.9, 0.45], [2, 0.6], [1.15, 0.7], [1.1, 2.2], [1.3, 3.2], [0, 3.2]])).put(M.coral, lathe([[1.18, 0.72], [1.18, 1.25]]));
    k.put(M.gold, box, 0, 1, 1.18, 0, 0, 0, 0.6, 0.5, 0.1);
  },
  'domestic-law': (k, M) => {
    const ring = new THREE.TorusGeometry(1.05, 0.2, 14, 40);
    k.put(M.gold, ring, -0.6, 1.5, 0, 0, 0.45, 0).put(M.gold, ring, 0.6, 1.9, 0, 0, -0.45, 0).put(M.glass, new THREE.OctahedronGeometry(0.5), 0.6, 3.35, 0);
  },
  'municipal-law': (k, M) => {
    k.put(M.white, box, 0, 0.15, 0, 0, 0, 0, 3.5, 0.3, 2.2).put(M.white, box, 0, 1.1, -0.2, 0, 0, 0, 3, 1.6, 1.4).put(M.white, box, 0, 2, 0, 0, 0, 0, 3.3, 0.25, 2);
    for (let i = 0; i < 5; i++) k.put(M.white, cyl, -1.3 + i * 0.65, 1.1, 0.8, 0, 0, 0, 0.13, 1.6, 0.13);
    k.put(M.white, cyl, 0, 2.4, 0, 0, 0, 0, 0.8, 0.6, 0.8).put(M.gold, new THREE.SphereGeometry(0.85, 20, 10, 0, TAU, 0, PI / 2), 0, 2.7, 0).put(M.gold, cyl, 0, 3.9, 0, 0, 0, 0, 0.05, 0.9, 0.05);
  },
  'personal-injury': (k, M) => {
    for (let i = 0; i < 8; i++) k.put(i % 2 ? M.white : M.coral, new THREE.TorusGeometry(1.25, 0.42, 14, 10, TAU / 8), 0, 1.8, 0, 0, 0, (i * TAU) / 8);
    k.put(M.gold, new THREE.TorusGeometry(1.8, 0.07, 6, 40), 0, 1.8, 0);
  },
  'registered-agent-service-of-process': (k, M) => {
    k.put(M.wood, cyl, 0, 0.7, 0, 0, 0, 0, 0.16, 1.6, 0.16).put(M.green, box, 0, 1.9, 0, 0, 0, 0, 2.8, 1, 1.4);
    k.put(M.green, new THREE.CylinderGeometry(0.7, 0.7, 2.8, 20, 1, false, 0, PI), 0, 2.4, 0, -PI / 2, 0, PI / 2);
    k.put(M.coral, box, 0.9, 2.9, 0.78, 0, 0, 0, 0.12, 1.4, 0.1).put(M.coral, box, 0.6, 3.4, 0.78, 0, 0, 0, 0.6, 0.4, 0.1).put(M.white, box, -0.8, 2.2, 0.75, 0, 0, 0.15, 1.1, 0.7, 0.06);
  },
  'zoning-subdivision': (k, M) => {
    const c = [M.green, M.coral, M.white, M.gold, M.rose, M.green, M.white, M.coral, M.gold];
    for (let i = 0; i < 9; i++) k.put(c[i], box, ((i % 3) - 1) * 1.1, 0.3 + (i % 4) * 0.12, (Math.floor(i / 3) - 1) * 0.9, 0, 0, 0, 1, 0.6 + (i % 4) * 0.25, 0.8);
    k.put(M.coral, ball, 0, 3.1, 0, 0, 0, 0, 0.75).put(M.coral, new THREE.ConeGeometry(0.68, 1.6, 20), 0, 2.1, 0, PI, 0, 0).put(M.white, ball, 0, 3.15, 0.5, 0, 0, 0, 0.36);
  },
};

export function makeCarousel(M, bulbMat, slugs) {
  const root = new THREE.Group();
  root.position.set(40, 4, -50);
  const R = 13;
  const k = new Kit();
  k.put(M.green, cyl, 0, 0.6, 0, 0, 0, 0, 15.5, 1.2, 15.5).put(M.gold, new THREE.TorusGeometry(15.5, 0.25, 8, 80), 0, 1.2, 0, PI / 2);
  k.put(M.gold, lathe([[4.6, 1.2], [4.8, 2], [3.4, 3], [3.2, 8], [3.6, 9], [5, 10.5]], 14));
  for (let a = 0; a < 48; a++) k.bulb(15.6 * cos((a / 48) * TAU), 0.7, 15.6 * sin((a / 48) * TAU), a % 2 ? CORAL : GOLD, 0.6, 1, a / 6, 1.4);
  for (let a = 0; a < 14; a++) for (let y = 0; y < 6; y++) k.bulb(3.6 * cos((a / 14) * TAU), 3.2 + y, 3.6 * sin((a / 14) * TAU), CREAM, 0.42, 1, y / 6 + a / 7, 1.4);

  // Striped canopy with a scalloped edge
  const n = 26;
  const top = [[3, 19], [8, 15.6], [16, 12.6]];
  const mats = [M.coral, M.white];
  for (let i = 0; i < n; i++) {
    const seg = new THREE.LatheGeometry(top.map(([x, y]) => new THREE.Vector2(x, y)), 2, (i * TAU) / n, TAU / n);
    k.put(mats[i % 2], seg);
    const a = ((i + 0.5) * TAU) / n;
    k.put(i % 2 ? M.green : M.gold, new THREE.CircleGeometry(1.95, 12, PI, PI), 16 * sin(a), 12.6, 16 * cos(a), 0, a, 0);
    k.bar(M.gold, [3 * sin(a - TAU / n / 2), 19, 3 * cos(a - TAU / n / 2)], [16 * sin(a - TAU / n / 2), 12.65, 16 * cos(a - TAU / n / 2)], 0.09, 5);
    for (let r = 1; r < 6; r++) k.bulb((3 + r * 2.4) * sin(a), 19.4 - r * 1.2, (3 + r * 2.4) * cos(a), GOLD, 0.55, 1, r / 5, 1.4);
    k.bulb(16.2 * sin(a), 12.6, 16.2 * cos(a), CREAM, 1, 1, i / 2, 1.4).bulb(16.2 * sin(a), 10.7, 16.2 * cos(a), CORAL, 0.6, 2, rand(), 1.4);
  }
  k.put(M.gold, new THREE.TorusGeometry(16, 0.28, 8, 80), 0, 12.6, 0, PI / 2);
  k.put(M.green, cyl, 0, 19.6, 0, 0, 0, 0, 3.2, 1.6, 3.2).put(M.gold, lathe([[3.4, 20.4], [2.6, 22], [0.6, 23.4], [0.3, 25], [0, 26]]));
  k.bulb(0, 26.4, 0, CREAM, 3.4, 2, 0, 1.4);
  root.add(k.build(bulbMat));

  const spin = new THREE.Group();
  root.add(spin);
  const horses = slugs.map((slug, i) => {
    const h = new Kit();
    FIGURES[slug](h, M);
    h.put(M.gold, cyl, 0, -0.1, 0, 0, 0, 0, 1.5, 0.2, 1.5);
    for (let a = 0; a < 12; a++) h.bulb(1.6 * cos((a / 12) * TAU), -0.1, 1.6 * sin((a / 12) * TAU), GOLD, 0.34, 1, a / 4, 1.5);
    const g = h.build(bulbMat);
    const b = (i / slugs.length) * TAU;
    g.position.set(R * sin(b), 3, R * cos(b));
    g.rotation.y = b;
    g.userData = { pick: 'practice', index: i };
    spin.add(g);
    const pole = new THREE.Mesh(cyl, M.gold);
    pole.position.set((R - 1.7) * sin(b), 6.8, (R - 1.7) * cos(b));
    pole.scale.set(0.14, 11.4, 0.14);
    spin.add(pole);
    return g;
  });
  const grow = slugs.map(() => 0);
  return {
    root,
    horses,
    angleFor: (i, cam) => Math.atan2(cam.x - root.position.x, cam.z - root.position.z) - (i / slugs.length) * TAU,
    tick(angle, sel, time, dt) {
      spin.rotation.y = angle;
      horses.forEach((g, i) => {
        grow[i] += ((i === sel ? 1 : 0) - grow[i]) * (1 - Math.exp(-dt * 4));
        g.scale.setScalar(1.05 + grow[i] * 0.5);
        g.position.y = 3.3 + sin(time * 1.3 + i * 1.7) * 0.8 * (1 - grow[i] * 0.7) + grow[i] * 0.5;
      });
    },
  };
}

/* ---------- Observation wheel: one gondola for each attorney ---------- */
export function makeWheel(M, bulbMat, photos) {
  const root = new THREE.Group();
  root.position.set(-60, 42, -110);
  root.rotation.y = Math.atan2(74, 62);
  const R = 30;
  const n = photos.length;
  const legs = new Kit();
  for (const z of [-4, 4]) for (const s of [-1, 1]) {
    legs.bar(M.coral, [s * 17, -38, z * 1.6], [0, 0, z], 0.8, 8);
    for (let i = 1; i < 24; i++) legs.bulb(s * 17 * (i / 24), -38 * (i / 24), z * (1 + 0.6 * (i / 24)) + 0.9, GOLD, 0.8, 1, i / 6, 1.8);
  }
  root.add(legs.build(bulbMat));

  const k = new Kit();
  for (const z of [-2.2, 2.2]) {
    k.put(M.gold, new THREE.TorusGeometry(R, 0.4, 8, 90), 0, 0, z).put(M.white, new THREE.TorusGeometry(R - 3, 0.22, 6, 90), 0, 0, z);
    k.put(M.white, new THREE.TorusGeometry(11, 0.22, 6, 60), 0, 0, z);
  }
  k.put(M.gold, cyl, 0, 0, 0, PI / 2, 0, 0, 3.2, 7, 3.2).put(M.coral, cyl, 0, 0, 3.6, PI / 2, 0, 0, 2.4, 0.4, 2.4);
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU;
    for (const z of [-2.2, 2.2]) k.bar(M.white, [3 * cos(a), 3 * sin(a), z], [R * cos(a), R * sin(a), z], 0.14, 5);
    for (let r = 5; r < R - 1; r += 1.7) k.bulb(r * cos(a), r * sin(a), 2.6, [CORAL, GOLD, GREEN, ROSE, BLUE][Math.floor(r / 5.4) % 5], 0.75, 1, r / 13, 1.8 + r * 0.03);
  }
  for (let i = 0; i < 130; i++) {
    const a = (i / 130) * TAU;
    k.bulb(R * cos(a), R * sin(a), 2.8, i % 2 ? CREAM : GOLD, 1.1, 1, i / 10, 2.4);
    if (i % 2) k.bulb((R - 3) * cos(a), (R - 3) * sin(a), 2.6, CORAL, 0.8, 1, -i / 10, 2.4);
  }
  for (let a = 0; a < 3; a++) for (let i = 0; i < 8 + a * 6; i++) k.bulb((0.6 + a * 0.9) * cos((i / (8 + a * 6)) * TAU), (0.6 + a * 0.9) * sin((i / (8 + a * 6)) * TAU), 4, a % 2 ? CREAM : GOLD, 0.8, 1, a / 3, 1.9);
  const spin = k.build(bulbMat);
  root.add(spin);

  const loader = new THREE.TextureLoader();
  const pods = photos.map((src, i) => {
    const p = new Kit();
    p.put(M.gold, new THREE.TorusGeometry(4.7, 0.42, 10, 48)).put(M.green, new THREE.CylinderGeometry(4.6, 4.6, 0.8, 40), 0, 0, -0.5, PI / 2);
    p.put(M.coral, new THREE.ConeGeometry(3.4, 1.8, 16), 0, 5.6, -0.2).put(M.gold, ball, 0, 6.7, -0.2, 0, 0, 0, 0.4);
    for (let a = 0; a < 26; a++) p.bulb(5.2 * cos((a / 26) * TAU), 5.2 * sin((a / 26) * TAU), 0.4, a % 2 ? CREAM : GOLD, 0.72, 1, a / 6.5, 2.4);
    const g = p.build(bulbMat);
    const mat = new THREE.MeshBasicMaterial({ color: '#2a2150' });
    loader.load(src, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      const { width: w, height: h } = t.image;
      // Square crop from the top, where the faces are
      if (h > w) t.repeat.set(1, w / h), t.offset.set(0, 1 - w / h);
      mat.map = t;
      mat.color.setScalar(0.92);
      mat.needsUpdate = true;
      root.userData.dirty = true;
    });
    const face = new THREE.Mesh(new THREE.CircleGeometry(4.6, 48), mat);
    face.position.z = 0.05;
    g.add(face);
    g.userData = { pick: 'attorney', index: i };
    root.add(g);
    return g;
  });
  const grow = pods.map(() => 0);
  return {
    root,
    pods,
    angleFor: (i) => PI / 2 - (i / n) * TAU,
    tick(angle, sel, time, dt) {
      spin.rotation.z = angle;
      pods.forEach((g, i) => {
        grow[i] += ((i === sel ? 1 : 0) - grow[i]) * (1 - Math.exp(-dt * 4));
        const a = angle + (i / n) * TAU;
        g.position.set(R * cos(a), R * sin(a), 3.6 + grow[i] * 3);
        g.rotation.z = sin(time * 0.9 + i) * 0.05;
        g.scale.setScalar(1 + grow[i] * 0.55);
      });
    },
  };
}

/* ---------- Biplane and banner ---------- */
export function makePlane(M, bulbMat) {
  const root = new THREE.Group();
  const k = new Kit(); // nose points along -x
  k.put(M.coral, lathe([[0, 0], [1, 0.4], [1.35, 2], [1.2, 5], [0.3, 11], [0, 11.2]], 18), -5, 0, 0, 0, 0, -PI / 2);
  k.put(M.white, box, -2.6, 2.4, 0, 0, 0, 0, 2.4, 0.2, 17).put(M.white, box, -2.2, -0.9, 0, 0, 0, 0, 2.4, 0.2, 15);
  for (const z of [-6, -2, 2, 6]) k.bar(M.gold, [-3, -0.9, z], [-3.4, 2.4, z], 0.09).bar(M.gold, [-1.6, -0.9, z], [-1.8, 2.4, z], 0.09);
  k.put(M.coral, box, 5.2, 0.4, 0, 0, 0, 0, 1.4, 0.16, 5).put(M.coral, box, 5.4, 1.3, 0, 0, 0, -0.2, 1.4, 2, 0.16);
  k.put(M.gold, ball, -5.3, 0, 0, 0, 0, 0, 0.6).put(M.slate, ball, -0.4, 1.3, 0, 0, 0, 0, 0.8);
  k.bar(M.gold, [-3.2, -1, 1], [-3.4, -2.6, 1.6]).bar(M.gold, [-3.2, -1, -1], [-3.4, -2.6, -1.6]);
  for (const s of [-1, 1]) k.put(M.slate, cyl, -3.4, -2.8, s * 1.6, PI / 2, 0, 0, 0.7, 0.3, 0.7);
  for (let i = 0; i < 15; i++) k.bulb(-3.8, 2.4, -8.4 + i * 1.2, i % 2 ? GOLD : CREAM, 0.7, 1, i / 5).bulb(-3.4, -0.9, -7.4 + i * 1.05, GREEN, 0.6, 1, i / 5);
  const plane = k.build(bulbMat);
  plane.scale.setScalar(1.25);
  plane.rotation.set(0.28, 0.42, 0);
  const prop = new THREE.Mesh(new THREE.CircleGeometry(2.4, 30), new THREE.MeshBasicMaterial({ color: '#ffe9c4', transparent: true, opacity: 0.18, side: THREE.DoubleSide }));
  prop.rotation.y = PI / 2;
  prop.position.x = -5.7;
  plane.add(prop);
  root.add(plane);

  const H = 12;
  const geo = new THREE.PlaneGeometry(1, H, 90, 1);
  const base = geo.attributes.position.array.slice();
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
  const banner = new THREE.Mesh(geo, mat);
  banner.frustumCulled = false;
  root.add(banner);
  const ropeGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
  const rope = new THREE.LineSegments(ropeGeo, new THREE.LineBasicMaterial({ color: '#ffe9c4' }));
  rope.frustumCulled = false;
  root.add(rope);

  const api = {
    root,
    width: 100,
    setText(text) {
      const h = 200;
      const probe = document.createElement('canvas').getContext('2d');
      probe.font = `${h * 0.56}px Ultra`;
      const w = Math.ceil(probe.measureText(text).width + 170);
      mat.map?.dispose();
      mat.map = canvasTexture(w, h, (c) => {
        c.fillStyle = '#fff3dc';
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#f4502f';
        c.fillRect(0, 0, w, 13);
        c.fillRect(0, h - 13, w, 13);
        c.fillRect(0, 0, 34, h);
        c.font = probe.font;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = '#0c5a4c';
        c.fillText(text, w / 2 + 14, h / 2 + 6);
      });
      mat.needsUpdate = true;
      api.width = (w / h) * H;
    },
    tick(time) {
      const p = geo.attributes.position.array;
      const wave = (x) => sin(x * 0.11 - time * 3.4) * (0.35 + x * 0.013);
      for (let i = 0; i < p.length; i += 3) {
        const x = (base[i] + 0.5) * api.width;
        p[i] = 20 + x;
        p[i + 1] = base[i + 1] - 1 + wave(x) * 0.7;
        p[i + 2] = sin(x * 0.14 - time * 4) * (0.5 + x * 0.02);
      }
      geo.attributes.position.needsUpdate = true;
      ropeGeo.attributes.position.array.set([6, 0.5, 0, 20, H / 2 - 1, 0, 6, 0.5, 0, 20, -H / 2 - 1, 0]);
      ropeGeo.attributes.position.needsUpdate = true;
      plane.position.y = sin(time * 1.1) * 0.8;
      plane.rotation.x = 0.28 + sin(time * 0.8) * 0.06;
    },
  };
  return api;
}

/* ---------- The scales, rising out of the sea with an office in each pan ---------- */
function doverOffice(k, M) {
  k.put(M.brick, box, 0, 6, 0, 0, 0, 0, 34, 12, 12).put(M.white, box, 0, 12.2, 0, 0, 0, 0, 35.4, 0.9, 13.4);
  const gable = new THREE.Shape([[-7, 0], [7, 0], [0, 6]].map(([x, y]) => new THREE.Vector2(x, y)));
  k.put(M.slate, new THREE.ExtrudeGeometry(gable, { depth: 35, bevelEnabled: false }), -17.5, 12.6, 0, 0, PI / 2, 0);
  for (const x of [-8, 8]) {
    k.put(M.white, box, x, 15.2, 4.4, 0, 0, 0, 4, 3.6, 4).put(M.window, box, x, 15.1, 6.45, 0, 0, 0, 2, 2.4, 0.1);
    k.put(M.slate, new THREE.ExtrudeGeometry(new THREE.Shape([[-2.6, 0], [2.6, 0], [0, 2]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 5, bevelEnabled: false }), x, 17, 1.9);
  }
  const win = (x, y) => {
    k.put(M.white, box, x, y, 6.05, 0, 0, 0, 3.2, 4.2, 0.2).put(M.window, box, x, y - 0.1, 6.2, 0, 0, 0, 2.4, 3.4, 0.1);
    k.put(M.white, box, x, y - 0.1, 6.28, 0, 0, 0, 2.4, 0.2, 0.08).put(M.white, box, x, y - 0.1, 6.28, 0, 0, 0, 0.2, 3.4, 0.08);
  };
  for (const x of [-13, -6.5, 0, 6.5, 13]) win(x, 9);
  for (const x of [-13, -6.5, 6.5, 13]) win(x, 3.2);
  k.put(M.white, box, 0, 2.9, 6.2, 0, 0, 0, 4.4, 5.8, 0.6).put(M.green, box, 0, 2.5, 6.55, 0, 0, 0, 2.4, 4.8, 0.2);
  k.put(M.white, new THREE.ExtrudeGeometry(new THREE.Shape([[-2.8, 0], [2.8, 0], [0, 1.6]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 1, bevelEnabled: false }), 0, 5.7, 6);
}
function rehobothOffice(k, M) {
  k.put(M.rose, box, 0, 4.4, 0, 0, 0, 0, 32, 7, 13).put(M.white, box, 0, 8, 0.4, 0, 0, 0, 34, 0.5, 15).put(M.brick, box, 0, 0.6, 0, 0, 0, 0, 32, 1.2, 13);
  const gable = new THREE.Shape([[-8.5, 0], [8.5, 0], [0, 7]].map(([x, y]) => new THREE.Vector2(x, y)));
  k.put(M.slate, new THREE.ExtrudeGeometry(gable, { depth: 34, bevelEnabled: false }), -17, 8.2, 0.4, 0, PI / 2, 0);
  k.put(M.rose, box, 0, 11.8, 3, 0, 0, 0, 20, 4.4, 7).put(M.white, box, 0, 14.2, 3.2, 0, 0, 0, 22, 0.5, 8.6);
  for (const x of [-7, 7]) k.put(M.white, box, x, 12, 6.55, 0, 0, 0, 3.8, 3, 0.2).put(M.window, box, x, 12, 6.7, 0, 0, 0, 3, 2.2, 0.1);
  k.put(M.green, cyl, 0, 12, 6.6, PI / 2, 0, 0, 2.4, 0.3, 1.6).put(M.gold, new THREE.TorusGeometry(1, 0.12, 6, 30), 0, 12, 6.8, 0, 0, 0, 2.4, 1.6, 1);
  k.put(M.white, box, 0, 4.5, 6.6, 0, 0, 0, 3.6, 6.6, 0.3).put(M.green, new THREE.TorusGeometry(0.7, 0.26, 8, 20), 0, 5.6, 6.9);
  for (const [x, w] of [[-9.5, 9], [9, 6]]) {
    k.put(M.white, box, x, 5, 6.55, 0, 0, 0, w + 0.8, 4.6, 0.2).put(M.window, box, x, 5, 6.7, 0, 0, 0, w, 3.8, 0.1);
    for (let i = 1; i < w / 3; i++) k.put(M.white, box, x - w / 2 + i * 3, 5, 6.8, 0, 0, 0, 0.3, 3.8, 0.1);
  }
  for (let i = 0; i < 4; i++) k.put(M.brick, box, 0, 0.3 + i * 0.35, 9.6 - i * 0.8, 0, 0, 0, 5, 0.6 + i * 0.35, 1);
}

export function makeScales(M, bulbMat) {
  const root = new THREE.Group();
  root.position.set(0, 0, -300);
  const TOP = 190;
  const ARM = 95;
  const k = new Kit();
  for (let i = 0; i < 5; i++) k.put(M.stone, cyl, 0, 2 + i * 5, 0, 0, 0, 0, 46 - i * 7, 6, 46 - i * 7);
  k.put(M.bigGold, lathe([[16, 24], [16, 28], [9, 34], [7, 42], [13, 52], [15, 60], [9, 70], [6, 80], [6, 100], [8.5, 106], [6, 112], [5, 140], [7.5, 146], [5, 152], [4.5, 176], [9, 182], [9, 186], [4, 190], [4, 197], [8, 203], [6.5, 211], [1.5, 216], [0, 228]], 48));
  for (let i = 0; i < 5; i++) for (let a = 0; a < 40; a++) {
    const r = 46.4 - i * 7;
    k.bulb(r * cos((a / 40) * TAU), 5 + i * 5, r * sin((a / 40) * TAU), i % 2 ? CORAL : GOLD, 2, 1, a / 8, 2.2);
  }
  for (let i = 0; i < 170; i++) {
    const t = i / 170;
    const y = 80 + t * 96;
    k.bulb(6.8 * cos(t * 44), y, 6.8 * sin(t * 44), CREAM, 1.7, 1, t * 14, 2.4 + t);
  }
  k.bulb(0, 229, 0, CREAM, 14, 2, 0, 3.4);
  root.add(k.build(bulbMat));

  const beam = new THREE.Group();
  beam.position.y = TOP + 6;
  root.add(beam);
  const b = new Kit();
  for (const s of [-1, 1]) {
    const v = (p) => new THREE.Vector3(...p);
    const main = new THREE.CatmullRomCurve3([[0, 0, 0], [22, 7, 0], [50, 3, 0], [76, -5, 0], [ARM, 0, 0], [ARM + 4, 7, 0], [ARM - 2, 11, 0], [ARM - 6, 7, 0]].map(([x, y, z]) => v([x * s, y, z])));
    const low = new THREE.CatmullRomCurve3([[0, -10, 0], [20, -8, 0], [48, -2, 0], [70, -4, 0]].map(([x, y, z]) => v([x * s, y, z])));
    b.put(M.bigGold, new THREE.TubeGeometry(main, 90, 2.3, 10)).put(M.bigGold, new THREE.TubeGeometry(low, 50, 1.3, 8)).put(M.bigGold, ball, s * (ARM - 6), 7, 0, 0, 0, 0, 3.4);
    main.getSpacedPoints(54).forEach((p, i) => b.bulb(p.x, p.y + 2.6, p.z + 1.2, i % 2 ? CREAM : GOLD, 2, 1, i / 9, 2.9 + i * 0.012));
    for (let i = 1; i < 7; i++) b.put(M.bigGold, new THREE.TorusGeometry(3.4 - i * 0.25, 0.6, 8, 24), s * (8 + i * 8), -2 + i * 0.4, 0);
  }
  b.put(M.bigGold, cyl, 0, 0, 0, PI / 2, 0, 0, 8, 7, 8).put(M.green, cyl, 0, 0, 3.6, PI / 2, 0, 0, 6, 0.6, 6);
  for (let a = 0; a < 20; a++) b.bulb(7 * cos((a / 20) * TAU), 7 * sin((a / 20) * TAU), 4.4, CORAL, 1.8, 1, a / 5, 2.8);
  beam.add(b.build(bulbMat));

  const DROP = 82;
  const pans = [doverOffice, rehobothOffice].map((office, i) => {
    const p = new Kit();
    p.put(M.bigGold, lathe([[0, -13], [10, -11.5], [19, -7], [25, 0], [26.5, 0.6], [26, 1.4], [24, 0.4]], 56)).put(M.bigGold, ball, 0, -15, 0, 0, 0, 0, 2.6);
    p.put(M.green, cyl, 0, -0.2, 0, 0, 0, 0, 24.6, 0.6, 24.6);
    for (const a of [90, 210, 330]) {
      const [x, z] = [25.5 * cos(a * DEG), -25.5 * sin(a * DEG)];
      p.bar(M.bigGold, [x, 0, z], [0, DROP, 0], 0.55);
      for (let t = 0.04; t < 1; t += 0.045) p.bulb(x * (1 - t), DROP * t, z * (1 - t) + 0.8, CREAM, 1.3, 1, t * 5, 3);
    }
    for (let a = 0; a < 60; a++) p.bulb(26.8 * cos((a / 60) * TAU), 0.6, 26.8 * sin((a / 60) * TAU), a % 2 ? GOLD : [CORAL, ROSE][i], 1.8, 1, a / 10, 3);
    const o = new Kit();
    office(o, M);
    const g = p.build(bulbMat);
    const og = o.build(bulbMat);
    og.position.set(0, 0.2, 2);
    g.add(og);
    g.userData = { pick: 'office', index: i };
    root.add(g);
    return g;
  });
  return {
    root,
    pans,
    /** Positive tilt lowers the left pan (Dover). */
    tick(tilt, time) {
      beam.rotation.z = tilt;
      pans.forEach((g, i) => {
        const s = i ? 1 : -1;
        g.position.set(s * ARM * cos(tilt), TOP + 6 + s * ARM * sin(tilt) - DROP, 0);
        g.rotation.y = sin(time * 0.4 + i * 2) * 0.1 - s * 0.16;
      });
    },
  };
}

/* ---------- Searchlights ---------- */
export function makeSearchlights() {
  const g = new THREE.Group();
  const geo = new THREE.ConeGeometry(26, 520, 28, 1, true).translate(0, -260, 0).rotateX(PI);
  const mats = [];
  const beams = [[-70, -200, '#ffe9c4'], [70, -200, '#ffe9c4'], [-150, -330, '#ff9d8a'], [150, -330, '#9db8ff']].map(([x, z, c], i) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color(c) }, uA: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying float vH; varying vec3 vN, vV; void main(){ vH = position.y / 520.; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uC; uniform float uA; varying float vH; varying vec3 vN, vV;
        void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); gl_FragColor = vec4(uC * f * uA * pow(1. - vH, 1.6) * .34, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    mats.push(m);
    const b = new THREE.Mesh(geo, m);
    b.position.set(x, 2, z);
    b.userData.i = i;
    g.add(b);
    return b;
  });
  g.tick = (t, a) => {
    beams.forEach((b, i) => {
      b.rotation.set(sin(t * 0.21 + i * 1.9) * 0.3 - 0.1, 0, sin(t * 0.29 + i * 2.3) * 0.5);
      mats[i].uniforms.uA.value = a;
    });
  };
  return g;
}
