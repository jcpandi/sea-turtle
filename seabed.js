// Footer reef: realistic photo background + swaying kelp and seagrass cutouts + light rays and bubbles.
// Layout lives in styles.css (.k1–.k4 kelp, .g1–.g5 seagrass); this only builds the layers.
const plants = [
  // [class, image, back layer?, flipped?, sway seconds, sway angle]
  ['k2', 'kelp', true,  true,  7.5, 2.2],
  ['k4', 'kelp', true,  false, 8.2, 2.0],
  ['k1', 'kelp', false, false, 6.4, 2.8],
  ['k3', 'kelp', false, true,  6.9, 2.6],
  ['g1', 'seagrass', false, false, 3.6, 4.5],
  ['g2', 'seagrass', true,  true,  4.1, 4.0],
  ['g3', 'seagrass', false, true,  3.3, 5.0],
  ['g4', 'seagrass', true,  false, 4.4, 4.0],
  ['g5', 'seagrass', false, true,  3.8, 4.6],
];
const bubbles = [[18, 6, 9], [33, 4, 7], [61, 5, 10], [72, 3, 8], [86, 6, 11]];

const seabed = document.createElement('div');
seabed.className = 'seabed';
seabed.setAttribute('aria-hidden', 'true');
seabed.innerHTML =
  `<div class="rays"><i></i><i></i><i></i><i></i><i></i></div>` +
  plants.map(([cls, img, back, flip, t, a], i) =>
    `<div class="plant ${cls}${back ? ' back' : ''}${flip ? ' flip' : ''}" style="--t:${t}s;--d:-${(i * 1.7) % 6}s;--a:${a}deg">` +
    `<img src="assets/${img}.webp" alt="" decoding="async" loading="lazy" /></div>`).join('') +
  bubbles.map(([left, size, t], i) =>
    `<span class="reef-bubble" style="left:${left}%;width:${size}px;height:${size}px;--t:${t}s;--d:-${i * 2.3}s"></span>`).join('');
document.querySelector('.footer')?.prepend(seabed);
