/**
 * The plate, rendered in perspective.
 *
 * A rectangular plate with a staircase of antibiotic concentration running left to
 * right. Every column is a grid cell: height is how many bacteria are there,
 * colour is the resistance class that dominates it, and the blue wash marks the
 * drug. The population starts at the low end and has to climb.
 *
 * Click anywhere to drop a fully resistant colony at that spot, and watch what the
 * same colony does on the first step and on the last.
 */

import { createScene } from './scene3d.js';
import { ZONES } from '../model/spatial.js';

const CLASS_COLORS = [
  [47, 126, 114],
  [217, 164, 65],
  [194, 90, 37],
  [168, 50, 31]
];
const DRUG = [29, 111, 165];

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
}

function classOfMask(mask) {
  return ((mask & 1) ? 1 : 0) + ((mask & 2) ? 1 : 0) + ((mask & 4) ? 1 : 0);
}

export function createDish3D(canvas, opts = {}) {
  const FLAT_CAM = { yaw: -0.02, pitch: 1.16, distance: 4.35 };
  const TALL_CAM = { yaw: -0.62, pitch: 0.52, distance: 4.9 };
  const scene = createScene(canvas, {
    yaw: opts.yaw ?? FLAT_CAM.yaw,
    pitch: opts.pitch ?? FLAT_CAM.pitch,
    distance: opts.distance ?? FLAT_CAM.distance,
    fov: opts.fov ?? 0.72,
    vy: opts.vy ?? 0.44,
    autoSpin: opts.autoSpin ?? 0
  });
  let flat = opts.flat !== false;

  let sim = null;
  let frame = 0;
  let playing = false;
  let raf = null;
  let last = performance.now();
  let onSeed = null;
  let visible = true;

  const W = 3.0;   // plate width in world units
  const D = 1.45;  // plate depth
  const HEIGHT = 0.78;
  const SPEED = 105; // ms per frame

  function setSim(s) {
    sim = s;
    frame = 0;
    playing = true;
    last = performance.now();
  }

  function setFrame(i) {
    if (!sim) return;
    frame = Math.max(0, Math.min(sim.frames.length - 1, i));
  }

  function render(now) {
    raf = requestAnimationFrame(render);
    if (!sim || !visible || !sim.frames || !sim.frames.length) return;

    const dt = now - last;
    last = now;
    if (playing) {
      frame += dt / SPEED;
      if (frame >= sim.frames.length - 1) {
        frame = sim.frames.length - 1;
        playing = false;
      }
    }

    const idx = Math.max(0, Math.min(sim.frames.length - 1, Math.floor(frame) || 0));
    const f = sim.frames[idx];
    if (!f) return;

    const cols = sim.COLS;
    const rows = sim.ROWS;
    const cw = W / cols;
    const ch = D / rows;
    const xOf = (x) => -W / 2 + (x + 0.5) * cw;
    const zOf = (y) => -D / 2 + (y + 0.5) * ch;

    scene.clear(['#fbfaf7', '#f0eee8']);

    // plate base
    const corners = [
      [-W / 2 - 0.08, -0.012, -D / 2 - 0.08],
      [W / 2 + 0.08, -0.012, -D / 2 - 0.08],
      [W / 2 + 0.08, -0.012, D / 2 + 0.08],
      [-W / 2 - 0.08, -0.012, D / 2 + 0.08]
    ].map((p) => scene.project(p));
    if (corners.every(Boolean)) {
      const ctx = canvas.getContext('2d');
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.fillStyle = '#f7f5ef';
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,20,25,.20)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // drug zones: a wash on the plate plus a divider line
    const ctx = canvas.getContext('2d');
    for (let z = 1; z < ZONES.length; z++) {
      const xStart = -W / 2 + (z / ZONES.length) * W;
      const xEnd = -W / 2 + ((z + 1) / ZONES.length) * W;
      const p1 = scene.project([xStart, -0.008, -D / 2]);
      const p2 = scene.project([xStart, -0.008, D / 2]);
      const p3 = scene.project([xEnd, -0.008, D / 2]);
      const p4 = scene.project([xEnd, -0.008, -D / 2]);
      if (p1 && p2 && p3 && p4) {
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        const strength = Math.min(0.20, 0.035 * z);
        ctx.fillStyle = `rgba(29,111,165,${strength})`;
        ctx.fill();
      }
      scene.line([xStart, 0.002, -D / 2 - 0.05], [xStart, 0.002, D / 2 + 0.05], 'rgba(29,111,165,.35)', 1);
    }

    // zone labels along the front edge
    for (let z = 0; z < ZONES.length; z++) {
      const xMid = -W / 2 + ((z + 0.5) / ZONES.length) * W;
      scene.label(`${ZONES[z]}×`, [xMid, 0, D / 2 + 0.16], '#6c7480', '10px ui-monospace, Menlo, monospace');
    }
    scene.label('antibiotic concentration', [0, 0, D / 2 + 0.36], '#8b929b', '10.5px -apple-system, system-ui, sans-serif');

    // columns
    const quads = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = y * cols + x;
        const dens = f.density[c];
        const hNorm = Math.max(0, Math.min(1, (Math.log10(dens + 1) - 2) / 8));
        if (hNorm <= 0.002) continue;
        const h = flat ? 0.012 : 0.06 + hNorm * HEIGHT;
        const wx = xOf(x);
        const wz = zOf(y);
        const col = CLASS_COLORS[classOfMask(f.dominant[c])];
        const conc = ZONES[sim.zoneOf[x]] * sim.drug.mic0;
        const drugT = Math.max(0, Math.min(0.55, conc / (sim.drug.mic0 * 24)));
        const base = mix(col, DRUG, drugT * 0.35);
        /* wide enough that the flat view still carries the population: at 0.74-1.0 the
           four bands read as one uniform colour and the data only existed behind the
           height toggle. */
        const shade = 0.45 + 0.55 * hNorm;
        const lit = mix([0, 0, 0], base, shade);
        const top = `rgb(${lit[0]},${lit[1]},${lit[2]})`;
        const side = `rgb(${Math.round(lit[0] * 0.7)},${Math.round(lit[1] * 0.7)},${Math.round(lit[2] * 0.7)})`;

        const inset = flat ? 0.34 : 0.06;
        const hw = (cw / 2) * (1 - inset);
        const hd = (ch / 2) * (1 - inset);
        const p1 = scene.project([wx - hw, h, wz - hd]);
        const p2 = scene.project([wx + hw, h, wz - hd]);
        const p3 = scene.project([wx + hw, h, wz + hd]);
        const p4 = scene.project([wx - hw, h, wz + hd]);
        if (!p1 || !p2 || !p3 || !p4) continue;
        quads.push({ pts: [p1, p2, p3, p4], depth: (p1.z + p2.z + p3.z + p4.z) / 4, fill: top });

        if (!flat) {
          const b1 = scene.project([wx - hw, 0, wz + hd]);
          const b2 = scene.project([wx + hw, 0, wz + hd]);
          if (b1 && b2) {
            quads.push({ pts: [p4, p3, b2, b1], depth: (p4.z + p3.z + b2.z + b1.z) / 4 + 0.002, fill: side });
          }
        }
      }
    }
    scene.quads(quads);

    if (opts.onFrame) opts.onFrame({ index: idx, day: sim.times[idx] / 24, done: !playing });
  }

  // click to seed
  let downX = 0;
  let downY = 0;
  let downT = 0;
  canvas.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
    downT = performance.now();
  });
  canvas.addEventListener('pointerup', (e) => {
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (moved > 6 || performance.now() - downT > 700) return;
    if (!sim || !onSeed) return;
    const rect = canvas.getBoundingClientRect();
    const hit = scene.unprojectToPlane(e.clientX - rect.left, e.clientY - rect.top, 0);
    if (!hit) return;
    const u = (hit[0] / W + 0.5) * sim.COLS;
    const v = (hit[2] / D + 0.5) * sim.ROWS;
    if (u < 0 || v < 0 || u > sim.COLS || v > sim.ROWS) return;
    onSeed({
      col: Math.min(sim.COLS - 1, Math.floor(u)),
      row: Math.min(sim.ROWS - 1, Math.floor(v)),
      tH: sim.times[Math.floor(frame)]
    });
  });

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) visible = e.isIntersecting;
    }, { threshold: 0.05 });
    io.observe(canvas);
  }

  raf = requestAnimationFrame(render);

  return {
    setFlat(v) {
      flat = v;
      scene.cam.yaw = v ? FLAT_CAM.yaw : TALL_CAM.yaw;
      scene.cam.pitch = v ? FLAT_CAM.pitch : TALL_CAM.pitch;
      scene.cam.distance = v ? FLAT_CAM.distance : TALL_CAM.distance;
    },
    isFlat() { return flat; },
    setSim,
    setFrame,
    replay() { frame = 0; playing = true; last = performance.now(); },
    onSeed(cb) { onSeed = cb; },
    resetView: () => scene.resetView(),
    get frameIndex() { return Math.floor(frame); },
    stop() { if (raf) cancelAnimationFrame(raf); }
  };
}
