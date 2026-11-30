// Procedural 3D green sea turtle (no model files).
// Local axes: +X forward (head), +Y left, +Z up out of the shell (towards the camera).
import * as THREE from 'three';

/* ---------- helpers ---------- */
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {                       // smooth value noise
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1, y * 2.1) * .3 + noise(x * 4.3, y * 4.3) * .15;
const hsl = (h, s, l) => { const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return [f(0), f(8), f(4)]; };

/* ---------- Shell: scutes with growth rays, mottling and dark seams ---------- */
function shellTextures() {
  const W = 1024, H = 512, rand = rng(7);
  const seeds = [];
  [[.66, 0], [.34, 0], [.02, 0], [-.3, 0], [-.6, 0]].forEach(p => seeds.push(p));
  [[.47, .44], [.17, .57], [-.15, .56], [-.45, .42]].forEach(([x, y]) => { seeds.push([x, y]); seeds.push([x, -y]); });
  for (let k = 0; k < 26; k++) { const a = (k / 26) * Math.PI * 2; seeds.push([Math.cos(a) * .95, Math.sin(a) * .95]); }
  const tints = seeds.map(() => ({ h: 27 + rand() * 14, s: .42 + rand() * .16, l: .16 + rand() * .08, ph: rand() * 6.28, n: 4 + Math.floor(rand() * 3) }));

  const color = document.createElement('canvas'); color.width = W; color.height = H;
  const bump = document.createElement('canvas'); bump.width = W; bump.height = H;
  const c = color.getContext('2d'), b = bump.getContext('2d');
  const ci = c.createImageData(W, H), bi = b.createImageData(W, H);
  for (let py = 0; py < H; py++) {
    const theta = (py / H) * Math.PI;
    for (let px = 0; px < W; px++) {
      const i = (py * W + px) * 4, phi = (px / W) * Math.PI * 2;
      if (theta > Math.PI / 2) { ci.data.set([214, 196, 140, 255], i); bi.data.set([128, 128, 128, 255], i); continue; }
      const r = theta / (Math.PI / 2);
      const x = -Math.cos(phi) * r, y = -Math.sin(phi) * r;
      let d1 = 9, d2 = 9, id = 0;
      for (let s = 0; s < seeds.length; s++) {
        const dx = x - seeds[s][0], dy = (y - seeds[s][1]) * 1.05, d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; d1 = d; id = s; } else if (d < d2) d2 = d;
      }
      const edge = Math.sqrt(d2) - Math.sqrt(d1), t = tints[id];
      // Growth rays radiate from just behind each scute's centre.
      const ox = seeds[id][0] - .06, ang = Math.atan2(y - seeds[id][1], x - ox);
      const warp = fbm(x * 6 + id, y * 6) * 2.4;
      const ray = Math.max(0, Math.sin(ang * t.n + t.ph + warp)) ** 4 * Math.min(1, Math.sqrt(d1) * 5);
      const mott = (fbm(x * 9 + 3, y * 9) - .5) * .09;
      const rings = Math.sin(Math.sqrt(d1) * 85) > .75 ? -.025 : 0;
      let [R, G, B] = hsl(t.h + ray * 10, t.s + ray * .1, Math.max(.05, t.l + ray * .2 + mott + rings));
      const seam = Math.min(1, edge / .04);
      const rim = 1 - Math.max(0, r - .78) * 1.6;
      const k = (.35 + .65 * seam) * rim;
      ci.data[i] = R * 255 * k; ci.data[i + 1] = G * 255 * k; ci.data[i + 2] = B * 255 * k * .92; ci.data[i + 3] = 255;
      const hgt = 60 + seam * 150 + (1 - Math.min(1, Math.sqrt(d1) * 3)) * 35 + ray * 8 + mott * 120;
      bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = Math.max(0, Math.min(255, hgt)); bi.data[i + 3] = 255;
    }
  }
  c.putImageData(ci, 0, 0); b.putImageData(bi, 0, 0);
  const map = new THREE.CanvasTexture(color); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return { map, bumpMap: new THREE.CanvasTexture(bump) };
}

/* ---------- Skin: polygonal scales, dark centres with pale borders ---------- */
function scaleTexture({ cells, seed, edgePx, dark, pale, size = 256 }) {
  const S = size, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(S, S), rand = rng(seed);
  const pts = Array.from({ length: cells }, () => [rand() * S, rand() * S, .8 + rand() * .3]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d1 = 1e9, d2 = 1e9, id = 0;
    for (let p = 0; p < pts.length; p++) for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const dx = x - pts[p][0] - ox, dy = y - pts[p][1] - oy, d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; id = p; } else if (d < d2) d2 = d;
    }
    const e = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) / edgePx), v = pts[id][2] * (.9 + fbm(x * .05, y * .05) * .2);
    const m = (1 - e) ** 1.6, i = (y * S + x) * 4;
    for (let ch = 0; ch < 3; ch++) img.data[i + ch] = (dark[ch] * v) * (1 - m) + pale[ch] * m;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

/* ---------- Head shape: blunt rounded snout, flatter crown ---------- */
const HEAD = { L: .48, W: .3, H: .2, at: new THREE.Vector3(1.12, 0, .04) };
function headPoint(x, y, z) {   // unit-sphere point -> body space
  if (x > 0) { const t = x; y *= 1 - .5 * t ** 1.4; z *= 1 - .22 * t; }   // wedge-shaped, tapering to the snout
  if (x > .62) x = .62 + (x - .62) * .72;                    // blunt the snout
  z *= z > 0 ? .9 : 1.05;
  return new THREE.Vector3(x * HEAD.L, y * HEAD.W, z * HEAD.H).add(HEAD.at);
}
function headGeometry() {
  const g = new THREE.SphereGeometry(1, 64, 48), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    p.setXYZ(i, ...headPoint(v.x, v.y, v.z).sub(HEAD.at).toArray());
  }
  g.computeVertexNormals();
  return g;
}
const onHead = (x, y, z, push = 1) => { const n = new THREE.Vector3(x, y, z).normalize(); return headPoint(n.x * push, n.y * push, n.z * push); };

function shellGeometry() {
  const g = new THREE.SphereGeometry(1, 128, 64); g.rotateX(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (x < 0) y *= 1 - .2 * Math.pow(-x, 1.6);              // tapered, heart-shaped rear
    if (x > .55) y *= 1 - .12 * ((x - .55) / .45) ** 2;
    if (x < -.85) x *= 1.04;
    if (z > 0) z *= 1 + .14 * Math.max(0, 1 - Math.abs(y) * 2.2); // central keel
    else z *= .45;                                              // flat plastron
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

function flipperGeometry(front) {
  const s = new THREE.Shape();
  if (front) {
    s.moveTo(.13, 0);
    s.bezierCurveTo(.26, .42, .14, .98, -.5, 1.42);
    s.bezierCurveTo(-.47, 1.0, -.3, .42, -.17, 0);
  } else {
    s.moveTo(.06, 0);
    s.bezierCurveTo(.18, .26, .08, .52, -.16, .56);
    s.bezierCurveTo(-.36, .46, -.24, .16, -.1, 0);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: true, bevelThickness: .035, bevelSize: .03, bevelSegments: 5, curveSegments: 40 });
  g.translate(0, 0, -.015);
  const p = g.attributes.position, reach = front ? 1.5 : .6;
  for (let i = 0; i < p.count; i++) {                         // thinner toward the tip
    const r = Math.hypot(p.getX(i), p.getY(i)) / reach;
    p.setZ(i, p.getZ(i) * (1 - .7 * Math.min(1, r)));
  }
  g.computeVertexNormals();
  return g;
}

export function createTurtle() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);

  const { map, bumpMap } = shellTextures();
  const shellMat = new THREE.MeshPhysicalMaterial({ map, bumpMap, bumpScale: 1.1, roughness: .55, clearcoat: .45, clearcoatRoughness: .35, sheen: .25, sheenColor: new THREE.Color('#a8d8c4') });
  const plates = scaleTexture({ cells: 26, seed: 11, edgePx: 2.4, dark: [74, 60, 38], pale: [158, 140, 96] });
  const smallScales = scaleTexture({ cells: 120, seed: 21, edgePx: 2, dark: [60, 52, 36], pale: [150, 136, 96] }); smallScales.repeat.set(2.2, 2.2);
  const flipPlates = scaleTexture({ cells: 48, seed: 5, edgePx: 2.2, dark: [56, 47, 31], pale: [150, 134, 92] }); flipPlates.repeat.set(1.4, 1.4);
  const skin = (m) => new THREE.MeshPhysicalMaterial({ map: m, bumpMap: m, bumpScale: .6, roughness: .62, clearcoat: .3, clearcoatRoughness: .5, side: THREE.DoubleSide });
  const headMat = skin(plates), neckMat = skin(smallScales), flipMat = skin(flipPlates);

  const shell = new THREE.Mesh(shellGeometry(), shellMat); shell.scale.set(1.04, .82, .38); body.add(shell);

  const neck = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), neckMat); neck.scale.set(.34, .25, .15); neck.position.set(.84, 0, -.01); body.add(neck);

  const headGroup = new THREE.Group(); body.add(headGroup);
  const head = new THREE.Mesh(headGeometry(), headMat); head.position.copy(HEAD.at); headGroup.add(head);

  // Eyes: glossy dark eyeballs set in lidded sockets, with a hint of amber iris.
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: '#120a05', roughness: .04, clearcoat: 1, clearcoatRoughness: .02 });
  const irisMat = new THREE.MeshPhysicalMaterial({ color: '#5a3612', roughness: .2, clearcoat: 1 });
  const lidMat = skin(smallScales);
  for (const sgn of [1, -1]) {
    const c = onHead(.2, .62 * sgn, .66, .9);                 // high on the sides: visible from above
    const out = c.clone().sub(HEAD.at).normalize();
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.072, 32, 24), eyeMat); eye.position.copy(c); headGroup.add(eye);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(.042, 24, 16), irisMat); iris.position.copy(c).addScaledVector(out, .04); iris.scale.set(1, 1, .5); iris.lookAt(c.clone().addScaledVector(out, 1)); headGroup.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(.024, 16, 12), eyeMat); pupil.position.copy(c).addScaledVector(out, .062); headGroup.add(pupil);
    const lid = new THREE.Mesh(new THREE.TorusGeometry(.074, .017, 16, 40), lidMat); lid.position.copy(c).addScaledVector(out, .022); lid.lookAt(c.clone().addScaledVector(out, 1)); lid.scale.set(1.15, .85, 1); headGroup.add(lid);
  }
  // Nostrils on top of the snout, and a mouth line along the beak.
  const darkMat = new THREE.MeshStandardMaterial({ color: '#0d0905', roughness: .6 });
  for (const sgn of [1, -1]) {
    const n = onHead(.97, .1 * sgn, .24, .985);
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(.02, 16, 12), darkMat); nostril.position.copy(n); nostril.scale.set(1.2, .8, .55); headGroup.add(nostril);
    const pts = [[.99, 0, -.1], [.9, .3, -.2], [.72, .6, -.28], [.5, .8, -.3]].map(([x, y, z]) => onHead(x, y * sgn, z, 1.012));
    const mouth = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .007, 6), darkMat); headGroup.add(mouth);
  }

  // Pivot the head at the neck so glances turn the head, not swing it.
  const NECK_X = .8;
  for (const ch of headGroup.children) ch.position.x -= NECK_X;
  headGroup.position.x = NECK_X;

  const tail = new THREE.Mesh(new THREE.ConeGeometry(.08, .32, 16), neckMat); tail.rotation.z = Math.PI / 2; tail.position.set(-1.08, 0, -.03); body.add(tail);

  const flippers = [];
  const fGeo = flipperGeometry(true), rGeo = flipperGeometry(false);
  for (const sgn of [1, -1]) {
    const f = new THREE.Group(); f.position.set(.5, .6 * sgn, -.03); f.scale.y = sgn;
    f.add(new THREE.Mesh(fGeo, flipMat)); body.add(f); flippers.push({ g: f, sgn, front: true });
    const r = new THREE.Group(); r.position.set(-.66, .42 * sgn, -.03); r.scale.y = sgn;
    r.add(new THREE.Mesh(rGeo, flipMat)); body.add(r); flippers.push({ g: r, sgn, front: false });
  }

  let phase = 0, look = 0;
  function animate(dt, effort, t = 0) {
    phase += dt * (2.0 + effort * 3.2);
    const amp = .45 + effort * .35;
    for (const f of flippers) {
      if (f.front) {
        f.g.rotation.x = f.sgn * Math.sin(phase) * amp;              // flap
        f.g.rotation.z = f.sgn * (Math.sin(phase - .9) * .32 + .12); // sweep back on the power stroke
      } else {
        f.g.rotation.x = f.sgn * Math.sin(phase + 1.2) * .22;
        f.g.rotation.z = f.sgn * (.85 + Math.sin(phase + 1.2) * .15);
      }
    }
    look += dt;
    headGroup.rotation.z = Math.sin(look * .55) * .12 + Math.sin(phase * .5) * .03;   // slow glance left/right
    headGroup.rotation.y = Math.sin(look * .4) * .05;
  }
  return { root, body, animate, span: 3.3, tailLocal: new THREE.Vector3(-1.25, 0, 0) };
}
