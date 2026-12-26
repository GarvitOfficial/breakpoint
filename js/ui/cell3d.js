/**
 * The bottom of the dive: one bacterium, in three dimensions.
 *
 * A cut-away through the membrane, so the whole argument of the page is visible in one
 * object: the drug arriving from outside, the bilayer it has to cross, the pump that
 * throws it back out, and the target inside that it would otherwise hit. Drag to orbit.
 *
 * The geometry is schematic on purpose. A bilayer is 4 nm thick and an efflux pump is
 * 10 nm across; at the scale where both are visible the drug molecule would be a
 * single pixel, so the drawing exaggerates sizes to show the mechanism, and the caption
 * says so.
 */

import { createScene } from './scene3d.js';

const PAPER = [10, 15, 20];

/* the lipids: a lattice of heads on each face of the bilayer */
const NX = 13;
const NZ = 6;
const PITCH = 0.175;
const HALF = 0.20;          // half the bilayer thickness, centre to head centre
const HEAD = 0.062;

/* the pump: a barrel of six columns crossing the membrane, with a channel up the middle */
const PUMP = { x: 0.55, z: 0.0, r: 0.20 };

/* where the drug is: outside, in the channel, expelled, and one bound to the target */
const DRUGS = [
  { x: -0.95, y: 0.92, z: 0.42, s: 0.075, spin: 0.9 },
  { x: -0.42, y: 1.12, z: -0.30, s: 0.070, spin: -0.7 },
  { x: 0.10, y: 0.86, z: 0.62, s: 0.065, spin: 0.5 },
  { x: 0.55, y: 0.30, z: 0.0, s: 0.055, spin: 0.0, inChannel: true },
  { x: 0.55, y: 1.34, z: 0.0, s: 0.058, spin: 0.3, out: true },
  { x: -0.72, y: -0.62, z: 0.18, s: 0.070, spin: 0.6, bound: true }
];

function shade(rgb, k) {
  const c = rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function createCell3D(canvas, opts = {}) {
  const scene = createScene(canvas, {
    yaw: opts.yaw ?? -0.58,
    pitch: opts.pitch ?? 0.34,
    distance: opts.distance ?? 3.9,
    fov: opts.fov ?? 1.02,
    vy: opts.vy ?? 0.50,
    autoSpin: opts.autoSpin ?? 0.03
  });

  const ctx = canvas.getContext('2d');
  let raf = null;
  let visible = true;
  let lastKey = '';
  let t0 = performance.now();

  /* one lit box, back faces culled by winding: the whole cell is built from these */
  function box(cx, cy, cz, sx, sy, sz, rgb, out) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2;
    const y0 = cy - sy / 2, y1 = cy + sy / 2;
    const z0 = cz - sz / 2, z1 = cz + sz / 2;
    const v = [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]
    ].map((p) => scene.project(p));
    if (v.some((p) => !p)) return out;
    const faces = [
      [4, 5, 6, 7, 1.00], [1, 0, 3, 2, 0.42],
      [5, 1, 2, 6, 0.74], [0, 4, 7, 3, 0.52],
      [7, 6, 2, 3, 1.16], [0, 1, 5, 4, 0.32]
    ];
    for (const f of faces) {
      const pts = [v[f[0]], v[f[1]], v[f[2]], v[f[3]]];
      let depth = 0;
      for (const p of pts) depth += p.z;
      out.push({ pts, depth: depth / 4, fill: shade(rgb, f[4]) });
    }
    return out;
  }

  function bead(x, y, z, r, rgb, k = 1) {
    const p = scene.project([x, y, z]);
    if (!p) return;
    const rad = Math.max(0.6, r * p.f);
    const g = ctx.createRadialGradient(p.x - rad * 0.3, p.y - rad * 0.35, rad * 0.15, p.x, p.y, rad);
    g.addColorStop(0, shade(rgb, 1.18 * k));
    g.addColorStop(0.7, shade(rgb, 0.92 * k));
    g.addColorStop(1, shade(rgb, 0.55 * k));
    ctx.beginPath();
    ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  }

  function draw() {
    const { w, h } = scene.size;
    const now = performance.now();
    const key = `${w}x${h}|${scene.cam.yaw.toFixed(4)}|${scene.cam.pitch.toFixed(4)}|${scene.cam.distance.toFixed(3)}`;
    if (key === lastKey && !visible) return;
    lastKey = key;

    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#11171d');
    bg.addColorStop(1, '#070a0e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* the ground plane of the bilayer, so the membrane reads as a sheet and not a line */
    const corners = [[-1.5, 0, -1.1], [1.5, 0, -1.1], [1.5, 0, 1.1], [-1.5, 0, 1.1]].map((p) => scene.project(p));
    if (corners.every(Boolean)) {
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.9);
      g.addColorStop(0, 'rgba(90,140,130,.20)');
      g.addColorStop(1, 'rgba(40,70,72,.10)');
      ctx.fillStyle = g;
      ctx.fill();
    }

    const quads = [];
    const time = (now - t0) / 1000;

    /* the pump: six columns around a channel, standing through the bilayer */
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      const px = PUMP.x + Math.cos(a) * PUMP.r;
      const pz = PUMP.z + Math.sin(a) * PUMP.r;
      box(px, 0, pz, 0.105, 0.62, 0.105, [214, 154, 58], quads);
    }
    /* the mouth of the channel, so the exit reads as an opening */
    box(PUMP.x, 0.34, PUMP.z, 0.30, 0.045, 0.30, [176, 116, 30], quads);

    /* the target inside: two lobes with a drug clamped between them */
    box(-0.72, -0.62, 0.18, 0.20, 0.20, 0.20, [47, 126, 114], quads);
    box(-0.50, -0.62, 0.18, 0.16, 0.16, 0.16, [47, 126, 114], quads);
    box(-1.02, -0.62, 0.18, 0.14, 0.14, 0.14, [40, 104, 96], quads);

    /* the drug molecules, one of them riding up the pump channel */
    for (const d of DRUGS) {
      const bob = d.inChannel ? Math.sin(time * 1.1) * 0.14 : Math.sin(time * 0.6 + d.x) * 0.03;
      const y = d.inChannel ? 0.30 + ((time * 0.30) % 0.8) : d.y + bob;
      const out = d.out ? 1 : 0;
      if (out) {
        /* the molecule the pump has just thrown out, fading as it leaves */
        const p = scene.project([d.x, y, d.z]);
        if (p) {
          ctx.globalAlpha = 0.55;
          box(d.x, y, d.z, d.s, d.s, d.s, [79, 158, 203], quads);
          ctx.globalAlpha = 1;
        }
        continue;
      }
      box(d.x, y, d.z, d.s, d.s, d.s, d.bound ? [122, 178, 220] : [79, 158, 203], quads);
    }

    scene.quads(quads);

    /* the bilayer heads, drawn after the boxes so the sheet reads in front of the pump foot */
    for (let layer = 0; layer < 2; layer++) {
      const y = layer === 0 ? HALF : -HALF;
      for (let ix = 0; ix < NX; ix++) {
        for (let iz = 0; iz < NZ; iz++) {
          const x = (ix - (NX - 1) / 2) * PITCH;
          const z = (iz - (NZ - 1) / 2) * PITCH;
          /* leave a hole where the pump stands */
          const dx = x - PUMP.x, dz = z - PUMP.z;
          if (Math.sqrt(dx * dx + dz * dz) < PUMP.r + 0.02) continue;
          bead(x, y, z, HEAD, [150, 196, 184], layer === 0 ? 1 : 0.86);
        }
      }
    }
    /* the tails, as short strokes between the two layers */
    ctx.strokeStyle = 'rgba(150,196,184,.28)';
    ctx.lineWidth = 1;
    for (let ix = 0; ix < NX; ix++) {
      for (let iz = 0; iz < NZ; iz++) {
        const x = (ix - (NX - 1) / 2) * PITCH;
        const z = (iz - (NZ - 1) / 2) * PITCH;
        const dx = x - PUMP.x, dz = z - PUMP.z;
        if (Math.sqrt(dx * dx + dz * dz) < PUMP.r + 0.02) continue;
        const a = scene.project([x, HALF, z]);
        const b = scene.project([x, -HALF, z]);
        if (!a || !b) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    /* labels, in the register of the rest of the page: small, monospace, quiet */
    const OUT = 'rgba(246,243,234,.66)';
    const ACC = 'rgba(131,185,171,.85)';
    scene.label('outside the cell', [-1.35, 1.42, 0.0], OUT, '10px ui-monospace, Menlo, monospace', 'left');
    scene.label('membrane bilayer', [-1.35, -0.30, 0.85], OUT, '10px ui-monospace, Menlo, monospace', 'left');
    scene.label('efflux pump', [PUMP.x + 0.30, 0.62, 0.0], ACC, '10px ui-monospace, Menlo, monospace', 'left');
    scene.label('the drug', [-0.95, 1.12, 0.42], 'rgba(79,158,203,.9)', '10px ui-monospace, Menlo, monospace', 'left');
    scene.label('its target', [-1.10, -0.92, 0.18], ACC, '10px ui-monospace, Menlo, monospace', 'left');
    scene.label('inside the cell', [1.15, -0.95, -0.2], OUT, '10px ui-monospace, Menlo, monospace', 'left');
  }

  function loop() {
    draw();
    raf = requestAnimationFrame(loop);
  }

  /* only run while the canvas is on screen */
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
    }, { threshold: 0 });
    io.observe(canvas);
  }

  scene.resize();
  loop();

  return {
    scene,
    stop() { if (raf) cancelAnimationFrame(raf); scene.stop(); },
    setView(v) { scene.setView(v); },
    resetView() { scene.resetView(); }
  };
}
