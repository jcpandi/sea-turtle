import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createTurtle } from './turtle.js';

const sections = [...document.querySelectorAll('main > .screen')];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Stops: one measured spot per section ---------- */
// Each stop = where the turtle rests (viewport px) while its section fills the screen,
// plus the scroll position at which that happens. Everything else is derived from these.
let stops = [];
function measure() {
  const vh = innerHeight, vw = innerWidth;
  let top = sections[0].parentElement.offsetTop;          // sections are stacked in normal flow
  stops = sections.map((s) => {
    const h = s.offsetHeight, spot = s.querySelector('.turtle-spot');
    const key = top + Math.max(0, h - vh) * .5;
    const size = spot.offsetWidth;
    const stop = {
      key,
      x: spot.offsetLeft + size / 2,
      y: spot.offsetTop + size / 2 + (top - key),
      size,
      heading: +spot.dataset.heading || 0,
    };
    top += h;
    return stop;
  });
  // Final stop: the turtle settles over the white sand in the footer reef and stays there.
  const maxScroll = document.documentElement.scrollHeight - vh;
  const last = stops[stops.length - 1];
  const footer = document.querySelector('.footer'), fSpot = footer?.querySelector('.turtle-spot');
  if (fSpot && maxScroll > last.key + 40) {
    const size = fSpot.offsetWidth;
    const footerTopOnScreen = footer.offsetTop - maxScroll;   // where the footer sits at the very bottom of the page
    stops.push({
      key: maxScroll,
      x: fSpot.offsetLeft + size / 2,
      y: footerTopOnScreen + fSpot.offsetTop + size / 2,
      size,
      heading: +fSpot.dataset.heading || 0,
    });
  }
}

/* ---------- Pure scroll → pose mapping (reversible, no state) ---------- */
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAngle = (a, b, t) => a + wrap(b - a) * t;
const rad = (d) => (d * Math.PI) / 180;

function segmentAt(scroll) {
  if (scroll <= stops[0].key) return { i: 0, e: 0 };
  for (let i = 0; i < stops.length - 1; i++) {
    if (scroll < stops[i + 1].key) {
      const t = (scroll - stops[i].key) / (stops[i + 1].key - stops[i].key);
      return { i, e: smoother(clamp01((t - .08) / .84)) };   // short hold at each stop
    }
  }
  return { i: stops.length - 2, e: 1 };
}
function pathPoint(i, e) {
  const a = stops[i], b = stops[i + 1];
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const arc = Math.sin(Math.PI * e) * Math.min(innerWidth, innerHeight) * .14 * (i % 2 ? 1 : -1);
  return { x: lerp(a.x, b.x, e) + (-dy / len) * arc, y: lerp(a.y, b.y, e) + (dx / len) * arc };
}
const INSPECT = new URLSearchParams(location.search).get('inspect');   // debug: park the turtle large ('head' = close-up)
function poseAt(scroll, dir) {
  if (INSPECT === 'head') { const size = Math.min(innerWidth, innerHeight) * 3; return { x: innerWidth / 2 - 1.3 * size / 3.3, y: innerHeight / 2, size, heading: 0, effort: 0 }; }
  if (INSPECT !== null) return { x: innerWidth / 2, y: innerHeight / 2, size: Math.min(innerWidth, innerHeight) * .9, heading: rad(-25), effort: 0 };
  const { i, e } = segmentAt(scroll);
  const a = stops[i], b = stops[i + 1] ?? a;
  const p = pathPoint(i, e);
  const p0 = pathPoint(i, Math.max(0, e - .02)), p1 = pathPoint(i, Math.min(1, e + .02));
  let travel = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  if (dir < 0) travel += Math.PI;                              // swim the way you are scrolling
  const moving = Math.sin(Math.PI * e) ** .6;
  const rest = lerpAngle(rad(a.heading), rad(b.heading), e);
  const size = lerp(a.size, b.size, e);
  // Keep the curved path in open water: below the nav, above the bottom edge.
  // Weighted by `moving` so the rest stops themselves are never shifted.
  const navBottom = (document.querySelector('.nav')?.getBoundingClientRect().bottom ?? 80) + 8;
  const yMin = navBottom + size * .4, yMax = innerHeight - size * .4;
  const y = p.y + (Math.min(Math.max(p.y, yMin), yMax) - p.y) * moving;
  return { x: p.x, y, size, heading: lerpAngle(rest, travel, moving * .92), effort: moving };
}

/* ---------- WebGL setup (static fallback if unavailable or reduced motion) ---------- */
const canvas = document.getElementById('turtle-canvas');
let renderer;
function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
if (!reduceMotion.matches && webglOK()) start();
else canvas.remove();

function start() {
  document.documentElement.classList.add('has-webgl');
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .55;

  const FOV = 26;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 20000);
  scene.add(new THREE.HemisphereLight('#d4f1ff', '#0b2f5c', 1.5));
  const sun = new THREE.DirectionalLight('#fff3dc', 2.8); sun.position.set(-.35, .7, 1); scene.add(sun);
  const rim = new THREE.DirectionalLight('#62d6ff', 1.6); rim.position.set(.8, -.5, .35); scene.add(rim);

  // Caustic shimmer: a light that drifts across the shell.
  const caustic = new THREE.PointLight('#bff6ff', 0, 0, 2); scene.add(caustic);

  const turtle = createTurtle();
  scene.add(turtle.root);

  // Soft contact shadow / depth haze under the turtle.
  const sh = document.createElement('canvas'); sh.width = sh.height = 128;
  const sg = sh.getContext('2d'), grd = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,12,35,.55)'); grd.addColorStop(1, 'rgba(0,12,35,0)'); sg.fillStyle = grd; sg.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false }));
  shadow.renderOrder = -1; scene.add(shadow);

  // Bubble trail from the tail (time-based ambience, independent of scroll).
  const bc = document.createElement('canvas'); bc.width = bc.height = 64;
  const bx = bc.getContext('2d'); bx.strokeStyle = 'rgba(255,255,255,.85)'; bx.lineWidth = 3; bx.beginPath(); bx.arc(32, 32, 26, 0, Math.PI * 2); bx.stroke();
  bx.fillStyle = 'rgba(255,255,255,.12)'; bx.fill(); bx.fillStyle = 'rgba(255,255,255,.7)'; bx.beginPath(); bx.arc(22, 22, 6, 0, Math.PI * 2); bx.fill();
  const bubbleTex = new THREE.CanvasTexture(bc);
  const bubbles = Array.from({ length: 28 }, () => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex, transparent: true, depthWrite: false, opacity: 0 }));
    m.visible = false; scene.add(m); return { m, life: 0, max: 1, vx: 0, vy: 0, s: 1, w: 0 };
  });
  let spawnClock = 0;

  // Pixel-space camera: 1 world unit = 1 CSS pixel at z = 0.
  let vw = 0, vh = 0;
  function resize() {
    vw = innerWidth; vh = innerHeight;
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    camera.position.set(0, 0, (vh / 2) / Math.tan(rad(FOV / 2)));
    camera.updateProjectionMatrix();
    measure();
  }
  const toWorld = (x, y) => [x - vw / 2, vh / 2 - y];

  // Rendered state chases the scroll-derived target (keeps fast jumps smooth).
  const state = { x: 0, y: 0, size: 1, heading: 0, effort: 0, ready: false };
  let lastScroll = scrollY, dir = 1, prevHeading = 0, roll = 0;
  const clock = new THREE.Clock();

  function frame() {
    const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
    const sc = scrollY;
    if (Math.abs(sc - lastScroll) > .5) dir = Math.sign(sc - lastScroll);
    lastScroll = sc;
    const target = poseAt(sc, dir);
    if (!state.ready) { Object.assign(state, target, { ready: true }); prevHeading = target.heading; }
    const k = 1 - Math.exp(-dt * 6);
    state.x = lerp(state.x, target.x, k); state.y = lerp(state.y, target.y, k);
    state.size = lerp(state.size, target.size, k);
    state.heading = lerpAngle(state.heading, target.heading, 1 - Math.exp(-dt * 5));
    const speed = Math.hypot(target.x - state.x, target.y - state.y) / Math.max(1, state.size);
    state.effort = lerp(state.effort, Math.max(target.effort, Math.min(1, speed * 1.5)), k);

    // Bank into turns, idle sway otherwise.
    const turnRate = wrap(state.heading - prevHeading) / Math.max(dt, 1e-3); prevHeading = state.heading;
    roll = lerp(roll, Math.max(-.6, Math.min(.6, turnRate * .25)), k);

    const scale = state.size / turtle.span;
    const bob = Math.sin(t * 1.4) * state.size * .03;
    const [wx, wy] = toWorld(state.x, state.y + bob);
    turtle.root.position.set(wx, wy, 0);
    turtle.root.scale.setScalar(scale);
    turtle.root.rotation.set(0, 0, -state.heading);
    turtle.body.rotation.set(roll + Math.sin(t * 1.1) * .16, Math.sin(t * .9) * .09 - .12, 0);
    turtle.animate(dt, state.effort);

    shadow.position.set(wx + state.size * .05, wy - state.size * .16, -state.size * .4);
    shadow.scale.set(state.size * 1.05, state.size * .75, 1);

    caustic.position.set(wx + Math.sin(t * .7) * state.size * .5, wy + Math.cos(t * .9) * state.size * .4, state.size * .9);
    caustic.intensity = 1.2 + Math.sin(t * 2.3) * .5;
    caustic.distance = state.size * 2.4;

    // Bubbles from the tail.
    spawnClock -= dt;
    if (spawnClock <= 0) {
      spawnClock = .45 - state.effort * .3;
      const b = bubbles.find((q) => !q.m.visible);
      if (b) {
        const tail = turtle.tailLocal.clone().applyMatrix4(turtle.root.matrixWorld);
        b.m.position.set(tail.x, tail.y, 5); b.m.visible = true; b.life = 0; b.max = 1.8 + Math.random() * 1.4;
        b.s = state.size * (.025 + Math.random() * .035); b.vx = (Math.random() - .5) * 18; b.vy = 40 + Math.random() * 50; b.w = Math.random() * 6;
      }
    }
    for (const b of bubbles) {
      if (!b.m.visible) continue;
      b.life += dt; const u = b.life / b.max;
      if (u >= 1) { b.m.visible = false; continue; }
      b.m.position.x += (b.vx + Math.sin(t * 3 + b.w) * 14) * dt; b.m.position.y += b.vy * dt;
      b.m.scale.setScalar(b.s * (1 + u * .6)); b.m.material.opacity = Math.min(1, u * 6) * (1 - u) * .9;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  resize();
  addEventListener('resize', () => { clearTimeout(resize.t); resize.t = setTimeout(resize, 120); });
  addEventListener('load', measure);
  document.fonts?.ready.then(measure);
  new ResizeObserver(() => measure()).observe(document.body);
  requestAnimationFrame(frame);

  // Debug/verification hook.
  window.__turtle = { get stops() { return stops; }, state, poseAt };
}
