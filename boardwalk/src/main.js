// The ride: ties page scroll to a camera path along the pier, and the page's lists to the attractions.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeBulbMaterial, lerp, clamp, smooth, rand } from './kit.js';
import * as W from './world.js';
import { Fireworks } from './fireworks.js';
import { Sound } from './sound.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const html = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let still = reduce.matches;

/* ---------- Lists that drive an attraction. These work with or without WebGL. ---------- */
const state = { practice: 0, attorney: 0, letter: 0, office: -1 };
const listeners = { practice: [], attorney: [], letter: [], office: [] };

function select(kind, i) {
  const links = $$(`[data-list="${kind}"] a`);
  const n = links.length;
  i = (i + n) % n;
  state[kind] = i;
  links.forEach((a, j) => (j === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  const d = links[i].dataset;
  const out = $(`[data-detail="${kind}"]`);
  $('[data-name]', out).textContent = links[i].textContent;
  $('[data-text]', out).textContent = d.text;
  const go = $('[data-go]', out);
  go.href = links[i].href;
  go.textContent = d.go;
  if (d.role) $('[data-role]', out).textContent = d.role;
  const strip = links[i].closest('ul');
  if (strip.scrollWidth > strip.clientWidth + 4)
    strip.scrollTo({ left: links[i].offsetLeft - strip.clientWidth / 2 + links[i].offsetWidth / 2, behavior: still ? 'auto' : 'smooth' });
  listeners[kind].forEach((f) => f(i));
}
for (const kind of ['practice', 'attorney']) {
  $$(`[data-list="${kind}"] a`).forEach((a, i) =>
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      select(kind, i);
    }),
  );
  select(kind, 0);
}

const letters = $$('[data-letters] > figure');
function showLetter(i) {
  state.letter = (i + letters.length) % letters.length;
  letters.forEach((l, j) => (l.hidden = j !== state.letter));
  $('[data-count]').textContent = `${state.letter + 1} of ${letters.length}`;
  listeners.letter.forEach((f) => f(state.letter));
}
showLetter(0);
$('[data-prev]').addEventListener('click', () => showLetter(state.letter - 1));
$('[data-next]').addEventListener('click', () => showLetter(state.letter + 1));

$$('[data-office]').forEach((el) => {
  const i = +el.dataset.office;
  for (const ev of ['pointerenter', 'focusin']) el.addEventListener(ev, () => (state.office = i));
  for (const ev of ['pointerleave', 'focusout']) el.addEventListener(ev, () => (state.office = -1));
});

function webgl() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

/* ---------- The world ---------- */
async function ride() {
  await Promise.all([document.fonts.load('800 40px Jost'), document.fonts.load('40px Ultra')]);

  const canvas = $('#pier');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 5200);
  const shared = { uTime: { value: 100 }, uOn: { value: 0 }, uHeight: { value: 800 }, uDay: { value: 0 } };

  const small = matchMedia('(max-width: 800px), (pointer: coarse)').matches;
  const forced = new URLSearchParams(location.search).get('quality');
  let tier = forced ? +forced : small ? 1 : 2; // 2: bloom, 1: no bloom, 0: lower resolution too

  const M = W.makeMaterials();
  const bulbMat = makeBulbMaterial(shared);
  const sky = W.makeSky(shared);
  scene.add(sky.mesh);

  // Reflections for the gold: a small room of warm lamps under a violet sky
  {
    const room = new THREE.Scene();
    const add = (c, k, p, s) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));
      m.position.set(...p);
      m.scale.set(...s);
      room.add(m);
    };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), new THREE.MeshBasicMaterial({ color: '#4a3578', side: THREE.BackSide }));
    room.add(dome);
    add('#ff8a4c', 3.2, [0, -6, 34], [40, 5, 4]);
    add('#ffd08a', 9, [18, 16, 20], [6, 4, 4]);
    add('#ffb45e', 7, [-22, 10, 18], [3, 9, 3]);
    add('#ff5a7a', 4, [-30, 0, -10], [4, 12, 8]);
    add('#fff0d0', 10, [0, 34, 6], [10, 2, 6]);
    add('#2a1a4a', 1, [0, -34, 0], [40, 14, 40]);
    add('#46d0b0', 2, [30, -2, -16], [3, 10, 6]);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(room, 0.03).texture;
    scene.environmentIntensity = 0.75;
    pm.dispose();
  }
  const hemi = new THREE.HemisphereLight('#a99cff', '#ff9a62', 0.9);
  const key = new THREE.DirectionalLight('#ffb27a', 1.6);
  key.position.set(-60, 60, 160);
  scene.add(hemi, key);
  for (const [x, y, z, c, i, d] of [[40, 12, -26, '#ffcf8a', 900, 70], [-30, 26, -80, '#ffb27a', 1400, 90], [0, 22, 104, '#ffd59a', 700, 60]]) {
    const l = new THREE.PointLight(c, i, d, 1.7);
    l.position.set(x, y, z);
    scene.add(l);
  }

  const practiceSlugs = $$('[data-list="practice"] a').map((a) => a.dataset.slug);
  const photos = $$('[data-list="attorney"] a').map((a) => a.dataset.photo);
  const pier = W.makePier(M, bulbMat);
  const coaster = W.makeCoaster(M, bulbMat);
  const carousel = W.makeCarousel(M, bulbMat, practiceSlugs);
  const wheel = W.makeWheel(M, bulbMat, photos);
  const plane = W.makePlane(M, bulbMat);
  const scales = W.makeScales(M, bulbMat);
  const lights = W.makeSearchlights();
  const sea = W.makeSea(shared, sky, small ? 512 : 1024);
  const fw = new Fireworks(shared, $('#delaware-outline').getAttribute('d'));
  scene.add(sea, pier, coaster, carousel.root, wheel.root, plane.root, scales.root, lights, fw.mesh);

  /* ---------- Camera stations: one per [data-stop] element ---------- */
  // p: position, t: target, w: metres that must fit across the clear part of the screen
  // (near: how far in front of the target that width is measured),
  // side: where the text sits on wide screens, sky: palette key, show: fireworks per second
  const STOPS = {
    hero: { p: [-10, 7, 218], p2: [-4, 9, 190], t: [0, 44, -40], w: 92, near: 130, side: 'left', shift: 0.13, sky: 0, show: 0.75 },
    y1956: { p: [0, 8.4, 88], p2: [0, 8.8, 81], t: [0, 13.2, 64], w: 21, side: 'left', shift: 0.17, sky: 0.7, show: 0.3 },
    y1960: { p: [0, 8.8, 66], p2: [0, 8.8, 59], t: [0, 13.2, 42], w: 21, side: 'left', shift: 0.17, sky: 0.9, show: 0.3 },
    y1977: { p: [0, 8.8, 44], p2: [0, 8.8, 37], t: [0, 13.2, 20], w: 21, side: 'left', shift: 0.17, sky: 1, show: 0.3 },
    today: { p: [0, 8.8, 22], p2: [0, 8.8, 15], t: [0, 13.2, -2], w: 21, side: 'left', shift: 0.17, sky: 1, show: 0.3 },
    practice: { p: [3, 13, -16], p2: [2, 15, -24], t: [40, 12.5, -50], w: 35, side: 'left', shift: 0.2, sky: 1.2, show: 0.25 },
    attorney: { p: [16, 34, -46], p2: [20, 40, -52], t: [-60, 46, -110], w: 88, side: 'left', shift: 0.2, sky: 1.5, show: 0.35 },
    letter: { p: [4, 30, -96], p2: [0, 36, -104], t: [128, 78, -160], w: 140, side: 'bottom', shift: 0, sky: 2, show: 0.6 },
    office: { p: [0, 96, -6], p2: [0, 108, -22], t: [0, 122, -300], w: 320, side: 'bottom', shift: 0, sky: 3, show: 0.5 },
  };
  const SKIES = [
    // top, middle, horizon, stars, sun
    ['#0e0a3c', '#5a2688', '#f2603c', 0.35, 0],
    ['#070a34', '#271a6e', '#a02f78', 0.9, 0],
    ['#040728', '#121a62', '#4a2a90', 1.2, 0],
    ['#1f2076', '#c84a80', '#ff9a48', 0.12, 1],
  ].map(([a, b, c, s, u]) => ({ a: new THREE.Color(a), b: new THREE.Color(b), c: new THREE.Color(c), s, u }));

  const stops = $$('[data-stop]').map((el) => ({ el, ...STOPS[el.dataset.stop], name: el.dataset.stop }));
  for (const s of stops) for (const k of ['p', 'p2', 't']) s[k] = new THREE.Vector3(...s[k]);

  let vw = 1;
  let vh = 1;
  let composer = null;
  let bloom = null;
  function measure() {
    const y = window.scrollY;
    for (const s of stops) {
      const r = s.el.getBoundingClientRect();
      s.from = r.top + y;
      s.to = Math.max(s.from, s.from + r.height - vh);
    }
  }
  function resize() {
    vw = html.clientWidth;
    vh = canvas.clientHeight;
    const cap = [0.8, small ? 1.6 : 1.25, 1.5][tier];
    const dpr = Math.min(devicePixelRatio || 1, cap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(vw, vh, false);
    shared.uHeight.value = vh * dpr;
    if (tier === 2) {
      if (!composer) {
        const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
        composer = new EffectComposer(renderer, rt);
        composer.addPass(new RenderPass(scene, camera));
        bloom = new UnrealBloomPass(new THREE.Vector2(vw / 2, vh / 2), 0.26, 0.55, 1);
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
      }
      composer.setPixelRatio(dpr);
      composer.setSize(vw, vh);
    } else if (composer) {
      composer.dispose();
      composer = null;
    }
    measure();
    dirty = true;
  }

  const portrait = () => vw / vh < 0.95;
  const tmp = new THREE.Vector3();
  // Moves back along the sight line until the subject fits the clear part of the screen
  function fit(s, pos) {
    const tan = Math.tan((camera.fov * Math.PI) / 360) * 2 * (vw / vh);
    const share = portrait() || s.side === 'bottom' ? 0.94 : 0.58;
    const d = tmp.subVectors(pos, s.t).length();
    const need = s.w / (tan * share) + (s.near || 0);
    if (need > d) pos.copy(s.t).addScaledVector(tmp.normalize(), need);
    pos.y = Math.max(pos.y, 6.5);
    return pos;
  }

  const view = { pos: new THREE.Vector3(), tgt: new THREE.Vector3(), sx: 0, sy: 0, sky: 0, show: 0, left: 1, bottom: 0, idx: 0, sink: 0 };
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  function pose(scroll) {
    let i = 0;
    while (i < stops.length - 1 && scroll >= stops[i + 1].from) i++;
    if (still) while (i < stops.length - 1 && scroll > (stops[i].to + stops[i + 1].from) / 2) i++;
    const s = stops[i];
    const n = stops[i + 1];
    const inside = still ? 0.5 : clamp((scroll - s.from) / Math.max(1, s.to - s.from));
    fit(s, A.lerpVectors(s.p, s.p2, inside));
    let m = 0;
    if (n && !still && scroll > s.to) {
      m = clamp((scroll - s.to) / (n.from - s.to));
      fit(n, B.copy(n.p));
      const e = smooth(m);
      A.lerp(B, e);
      view.tgt.lerpVectors(s.t, n.t, e);
    } else view.tgt.copy(s.t);
    view.pos.copy(A);
    const mix = (f) => (n ? lerp(f(s), f(n), smooth(m)) : f(s));
    const pt = portrait();
    view.sx = pt ? 0 : mix((q) => q.shift);
    view.sy = mix((q) => (pt ? (q.name === 'hero' ? 0.2 : 0.23) : q.name === 'office' ? 0.085 : q.side === 'bottom' ? 0.24 : 0));
    view.sky = mix((q) => q.sky);
    view.show = mix((q) => q.show);
    view.left = pt ? 0 : mix((q) => +(q.side === 'left'));
    view.bottom = pt ? 1 : mix((q) => +(q.side === 'bottom'));
    view.idx = m > 0.5 ? i + 1 : i;
  }

  function paintSky() {
    const i = Math.min(SKIES.length - 2, Math.floor(view.sky));
    const f = view.sky - i;
    const [p, q] = [SKIES[i], SKIES[i + 1]];
    sky.u.uTop.value.lerpColors(p.a, q.a, f);
    sky.u.uMid.value.lerpColors(p.b, q.b, f);
    sky.u.uLow.value.lerpColors(p.c, q.c, f);
    sky.u.uStars.value = lerp(p.s, q.s, f);
    const sun = (sky.u.uSun.value = lerp(p.u, q.u, smooth(f)));
    shared.uDay.value = sun;
    hemi.intensity = lerp(0.9, 1.7, sun);
    key.intensity = lerp(1.6, 2.4, sun);
  }

  /* ---------- Attractions ---------- */
  const spin = { practice: 0, attorney: 0 };
  const goal = { practice: 0, attorney: 0 };
  const near = (from, to, turns = 0) => {
    const T = Math.PI * 2;
    return from + ((((to - from) % T) + T * 1.5) % T) - Math.PI + turns * T;
  };
  const aim = {
    practice: () => carousel.angleFor(state.practice, stops.find((s) => s.name === 'practice').p2),
    attorney: () => wheel.angleFor(state.attorney),
  };
  for (const k of ['practice', 'attorney']) {
    spin[k] = goal[k] = aim[k]();
    listeners[k].push(() => {
      goal[k] = near(goal[k], aim[k]());
      if (still) spin[k] = goal[k];
      dirty = true;
    });
  }

  let planeX = 260;
  let planeGoal = 0;
  const bannerText = () => letters[state.letter].dataset.banner;
  plane.setText(bannerText());
  listeners.letter.push(() => {
    if (still) plane.setText(bannerText());
    else planeGoal = -1; // fly off, then come back with the new banner
    dirty = true;
  });
  const letterStop = stops.find((s) => s.name === 'letter');
  plane.root.position.copy(letterStop.t);
  plane.root.lookAt(letterStop.p2);
  const planeBase = letterStop.t.clone();
  const planeRight = new THREE.Vector3(1, 0, 0).applyQuaternion(plane.root.quaternion);

  let tilt = 0;
  let entered = -1;
  function enter(i) {
    const name = stops[i].name;
    entered = i;
    if (still) {
      frozenShow();
      return;
    }
    if (name === 'practice' || name === 'attorney') goal[name] += Math.PI * 2;
    if (name === 'letter') planeX = 260;
    if (name === 'office') show(12, ['delaware', 'scales', 'amp', 'year']);
  }

  /* ---------- Fireworks ---------- */
  const right = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  function skySpot(ux, uy, dist) {
    // ux, uy in screen fractions from the centre
    const h = Math.tan((camera.fov * Math.PI) / 360) * dist;
    return new THREE.Vector3((ux - view.sx) * 2 * h * camera.aspect, (uy - view.sy) * 2 * h, -dist).applyMatrix4(camera.matrixWorld);
  }
  function burst(o = {}) {
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    const d = o.dist ?? rand(230, 420);
    // Keep them on the open side of the screen, high up
    const x = o.x ?? (view.left > 0.5 ? rand(-0.08, 0.46) : rand(-0.44, 0.44));
    const y = o.y ?? rand(0.14, 0.42);
    const at = skySpot(x, y, d);
    if (o.x === undefined) at.y = Math.max(at.y, 62);
    fw.launch(at, right, { scale: (d / 330) * (portrait() ? 0.62 : 1), ...o });
  }
  function show(n, shapes = []) {
    if (still) return frozenShow();
    shapes.forEach((kind, i) => burst({ kind, delay: 0.3 + i * 2.6, x: portrait() ? 0 : view.left > 0.5 ? 0.2 : (i % 2 ? 1 : -1) * 0.24, y: 0.27, dist: 330 }));
    for (let i = 0; i < n; i++) burst({ delay: rand(0, 5) });
  }
  function frozenShow() {
    fw.clear();
    applyCamera();
    for (let i = 0; i < 4; i++) burst({ still: true, kind: ['peony', 'ring', 'willow', 'double'][i], x: (view.left > 0.5 ? 0.0 : -0.38) + i * (view.left > 0.5 ? 0.14 : 0.25), y: 0.26 + (i % 2) * 0.12, dist: 330 });
    dirty = true;
  }

  const sound = new Sound();
  fw.onBang = (delay, scale) => sound.boom(delay, scale);

  /* ---------- Frame ---------- */
  let dirty = true;
  let last = performance.now();
  let scroll = window.scrollY;
  let nextShow = 2.6;
  let began = false;
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };

  function applyCamera() {
    camera.fov = portrait() ? 56 : 45;
    camera.aspect = vw / vh;
    camera.position.copy(view.pos);
    if (!still) {
      camera.position.y += Math.sin(shared.uTime.value * 0.5) * 0.25 + mouse.sy * 1.2;
      camera.position.x += mouse.sx * 1.6;
    }
    camera.lookAt(view.tgt);
    camera.setViewOffset(vw, vh, -view.sx * vw, view.sy * vh, vw, vh);
    camera.updateMatrixWorld();
  }

  const scrim = $('.scrims').style;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    last = now;
    if (document.hidden) return;
    const target = window.scrollY;
    if (wheel.root.userData.dirty) {
      wheel.root.userData.dirty = false;
      dirty = true; // a portrait finished loading
    }
    if (still && !dirty && target === scroll) return;
    const dt = Math.min(raw, 0.05);
    dirty = false;

    if (still) {
      scroll = target;
      shared.uOn.value = 99;
    } else {
      shared.uTime.value += dt;
      shared.uOn.value += dt;
      scroll += (target - scroll) * (1 - Math.exp(-raw * 5));
      if (Math.abs(target - scroll) < 0.3) scroll = target;
      mouse.sx += (mouse.x - mouse.sx) * (1 - Math.exp(-dt * 2.5));
      mouse.sy += (mouse.y - mouse.sy) * (1 - Math.exp(-dt * 2.5));
    }
    const time = shared.uTime.value;
    pose(scroll);
    applyCamera();
    paintSky();
    scrim.setProperty('--left', view.left.toFixed(3));
    scrim.setProperty('--bottom', view.bottom.toFixed(3));
    if (view.idx !== entered) enter(view.idx);

    const ease = still ? 1 : 1 - Math.exp(-dt * 1.7);
    for (const k of ['practice', 'attorney']) spin[k] += (goal[k] - spin[k]) * ease;
    const step = still ? 9 : dt;
    carousel.tick(spin.practice, state.practice, time, step);
    wheel.tick(spin.attorney, state.attorney, time, step);
    if (!still) coaster.tick(dt);
    // On wide screens the wheel would stand behind the Dover address, so it bows out into the sea
    view.sink += ((stops[view.idx].name === 'office' && !portrait() ? 1 : 0) - view.sink) * ease;
    wheel.root.position.y = 42 - 95 * view.sink;
    wheel.root.visible = view.sink < 0.98;
    lights.tick(time, 1 - shared.uDay.value * 0.8);

    // Banner plane: centred on wide screens, passing by again and again on narrow ones
    const total = plane.width + 34;
    if (still) planeX = 0;
    else if (planeGoal < 0) {
      planeX -= dt * (170 + Math.abs(planeX) * 0.8);
      if (planeX < -total - 60) {
        plane.setText(bannerText());
        planeX = 210;
        planeGoal = 0;
      }
    } else if (portrait() && stops[view.idx].name === 'letter') {
      planeX -= dt * (planeX > 60 ? 80 : 17);
      if (planeX < -total / 2 - 60) planeX = total / 2 + 60;
    } else planeX += (planeGoal - planeX) * (1 - Math.exp(-dt * 1.5));
    plane.root.visible = view.idx === stops.indexOf(letterStop) || view.idx === stops.indexOf(letterStop) - 1;
    const fitScale = still && portrait() ? Math.min(1, 100 / total) : 1;
    plane.root.scale.setScalar(fitScale);
    plane.root.position.copy(planeBase).addScaledVector(planeRight, planeX - (total / 2 - 14) * fitScale);
    plane.root.position.y += still ? 0 : Math.sin(time * 0.7) * 1.4;
    plane.tick(time);

    const want = [0.115, -0.115][state.office] ?? (still ? 0 : Math.sin(time * 0.55) * 0.03);
    tilt += (want - tilt) * (still ? 1 : 1 - Math.exp(-dt * 1.8));
    scales.tick(tilt, time);

    if (!still && (nextShow -= dt) < 0) {
      if (!began) {
        began = true;
        show(5, ['year', 'amp']);
        nextShow = 5;
      } else {
        burst(rand() < 0.1 ? { kind: ['year', 'amp', 'delaware', 'scales'][Math.floor(rand(4))] } : {});
        nextShow = rand(0.5, 1.5) / Math.max(view.show, 0.1);
      }
    }

    if (composer) composer.render(dt);
    else renderer.render(scene, camera);
    if (!html.classList.contains('lit')) html.classList.add('lit');
    pace(raw);
  }

  // Step quality down if this device can't keep up
  let slow = 0;
  let seen = 0;
  function pace(raw) {
    if (forced || still || raw > 0.4 || ++seen < 40) return;
    slow = slow * 0.96 + raw * 0.04;
    if (seen > 110 && slow > 0.027 && tier > 0) {
      tier--;
      seen = slow = 0;
      sea.every = tier ? 1 : 2;
      resize();
    }
  }

  /* ---------- Input ---------- */
  const ray = new THREE.Raycaster();
  const pickables = [...carousel.horses, ...wheel.pods, ...scales.pans];
  const interactive = 'a, button, .panel, header, footer';
  addEventListener('pointermove', (e) => {
    mouse.x = (e.clientX / vw) * 2 - 1;
    mouse.y = 1 - (e.clientY / vh) * 2;
  }, { passive: true });
  document.addEventListener('click', (e) => {
    if (e.target.closest(interactive) || String(getSelection())) return;
    const nx = e.clientX / vw - 0.5;
    const ny = 0.5 - e.clientY / vh;
    ray.setFromCamera(new THREE.Vector2(nx * 2, ny * 2), camera);
    const hit = ray.intersectObjects(pickables, true).find((h) => h.object.isMesh);
    let o = hit?.object;
    while (o && !o.userData.pick) o = o.parent;
    const here = stops[view.idx].name;
    if (o && o.userData.pick === here && here !== 'office') return select(here, o.userData.index);
    if (still) return;
    const at = ray.ray.at(330, new THREE.Vector3());
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    if (at.y > 12) fw.launch(at, right, { scale: portrait() ? 0.62 : 1 });
  });

  const band = $('[data-sound]');
  band.hidden = false;
  band.addEventListener('click', () => {
    if (sound.on) sound.stop();
    else sound.start();
    band.setAttribute('aria-pressed', sound.on);
    band.textContent = sound.on ? 'Stop the band' : 'Strike up the band';
  });
  const motion = $('[data-motion]');
  motion.hidden = false;
  function setStill(v) {
    still = v;
    html.classList.toggle('still', v);
    motion.textContent = v ? 'Play motion' : 'Pause motion';
    entered = -1;
    if (!v) fw.clear();
    dirty = true;
  }
  motion.addEventListener('click', () => setStill(!still));
  reduce.addEventListener('change', () => setStill(reduce.matches));
  setStill(still);
  $('[data-fire]').hidden = false;
  $('[data-fire]').addEventListener('click', () => show(14, ['delaware', 'year', 'scales', 'amp']));

  addEventListener('resize', resize);
  new ResizeObserver(measure).observe(document.body);
  canvas.addEventListener('webglcontextlost', () => html.classList.remove('lit'));
  resize();
  if (tier === 2) sparkler();
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
}

/* ---------- The pointer is a sparkler ---------- */
function sparkler() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const c = $('#sparkler');
  const x = c.getContext('2d');
  const size = () => {
    c.width = innerWidth;
    c.height = innerHeight;
  };
  size();
  addEventListener('resize', size);
  const sparks = [];
  let px = -99;
  let py = -99;
  let running = false;
  let lastMove = 0;
  addEventListener('pointermove', (e) => {
    if (still) return;
    const d = Math.min(9, 1 + Math.hypot(e.clientX - px, e.clientY - py) / 7);
    px = e.clientX;
    py = e.clientY;
    lastMove = performance.now();
    for (let i = 0; i < d; i++) spark();
    if (!running) {
      running = true;
      requestAnimationFrame(draw);
    }
  }, { passive: true });
  const spark = () => {
    const a = rand(Math.PI * 2);
    const v = rand(0.6, 4);
    sparks.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6, l: 1, k: rand(0.03, 0.07) });
  };
  function draw() {
    x.clearRect(0, 0, c.width, c.height);
    if (performance.now() - lastMove < 900) spark(), spark();
    x.lineWidth = 1.5;
    for (let i = sparks.length; i--; ) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.09;
      if ((s.l -= s.k) <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      x.strokeStyle = `rgba(255,${Math.round(150 + 95 * s.l)},${Math.round(200 * s.l * s.l)},${s.l})`;
      x.beginPath();
      x.moveTo(s.x, s.y);
      x.lineTo(s.x - s.vx * 3, s.y - s.vy * 3);
      x.stroke();
    }
    if (sparks.length) requestAnimationFrame(draw);
    else {
      running = false;
      x.clearRect(0, 0, c.width, c.height);
    }
  }
}

if (webgl()) {
  html.classList.add('ride');
  ride().catch((e) => {
    console.error(e);
    html.classList.remove('ride', 'lit');
  });
}
