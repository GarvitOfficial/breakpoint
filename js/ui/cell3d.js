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
const PUMP = { x: 0.52, z: 0.0, r: 0.235 };
const OUTER = 0.86;         // the outer membrane, a second sheet above the inner one
const PORINS = [{ x: -0.95, z: 0.22, r: 0.13 }, { x: -0.30, z: -0.30, r: 0.11 }, { x: 1.15, z: -0.22, r: 0.12 }];
const ENZYME = { x: 1.02, z: 0.34 };

/* where the drug is: outside, in the channel, expelled, and one bound to the target */
const DRUGS = [
  { x: -0.95, y: 0.92, z: 0.42, s: 0.075, spin: 0.9 },
  { x: -0.42, y: 1.12, z: -0.30, s: 0.070, spin: -0.7 },
  { x: 0.10, y: 0.86, z: 0.62, s: 0.065, spin: 0.5 },
  { x: 0.55, y: 0.30, z: 0.0, s: 0.055, spin: 0.0, inChannel: true },
  { x: 0.52, y: 0.98, z: 0.0, s: 0.062, spin: 0.3, out: true },
  { x: -0.72, y: -0.62, z: 0.18, s: 0.070, spin: 0.6, bound: true }
];

function shade(rgb, k) {
  const c = rgb.map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function createCell3D(canvas, opts = {}) {
  const scene = createScene(canvas, {
    yaw: opts.yaw ?? -0.58,
    pitch: opts.pitch ?? 0.30,
    distance: opts.distance ?? 3.35,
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
    ctx.fillStyle = '#0a0f14';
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
      box(px, 0.02, pz, 0.125, 0.86, 0.125, [226, 164, 62], quads);
    }
    /* the mouth of the channel, so the exit reads as an opening */
    box(PUMP.x, 0.46, PUMP.z, 0.34, 0.05, 0.34, [180, 120, 32], quads);

    /* the target is a membrane protein: a beta-lactam binds penicillin-binding proteins
       sitting in the inner membrane, so it stands across the sheet rather than floating
       in the cytoplasm */
    box(-0.72, 0.02, 0.18, 0.22, 0.42, 0.22, [47, 126, 114], quads);
    box(-0.50, 0.02, 0.18, 0.16, 0.34, 0.16, [47, 126, 114], quads);
    box(-1.02, 0.02, 0.18, 0.14, 0.30, 0.14, [40, 104, 96], quads);

    /* a beta-lactamase in the space between the membranes, with the drug it has cut:
       for amoxicillin this enzyme, not the pump, is what the cell actually relies on */
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      box(ENZYME.x + Math.cos(a) * 0.11, 0.52 + Math.sin(a) * 0.05, ENZYME.z + Math.sin(a) * 0.11,
        0.13, 0.13, 0.13, [196, 128, 96], quads);
    }
    /* the cut molecule: two halves drifting apart */
    box(ENZYME.x + 0.30, 0.46, ENZYME.z - 0.10, 0.09, 0.09, 0.09, [79, 158, 203], quads);
    box(ENZYME.x + 0.46, 0.40, ENZYME.z - 0.20, 0.09, 0.09, 0.09, [79, 158, 203], quads);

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

    /* the heads are drawn in the same depth order as the boxes: painted afterwards they
       hid the pump completely, which is the one thing this level has to show */
    const beads = [];
    for (let layer = 0; layer < 3; layer++) {
      /* 0 and 1 are the inner bilayer, 2 is the outer membrane */
      const y = layer === 0 ? HALF : layer === 1 ? -HALF : OUTER;
      if (layer === 2) {
        for (let ix = 0; ix < NX; ix++) {
          for (let iz = 0; iz < NZ; iz++) {
            const x = (ix - (NX - 1) / 2) * PITCH;
            const z = (iz - (NZ - 1) / 2) * PITCH;
            if (PORINS.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 0.04)) continue;
            if (Math.hypot(x - PUMP.x, z - PUMP.z) < PUMP.r + 0.03) continue;
            const p = scene.project([x, y, z]);
            if (!p) continue;
            beads.push({ p, r: HEAD * 0.85 * p.f, y, k: 0.72, depth: p.z });
          }
        }
        continue;
      }
      for (let ix = 0; ix < NX; ix++) {
        for (let iz = 0; iz < NZ; iz++) {
          const x = (ix - (NX - 1) / 2) * PITCH;
          const z = (iz - (NZ - 1) / 2) * PITCH;
          const dx = x - PUMP.x, dz = z - PUMP.z;
          if (Math.sqrt(dx * dx + dz * dz) < PUMP.r + 0.03) continue;
          const p = scene.project([x, y, z]);
          if (!p) continue;
          beads.push({ p, r: HEAD * p.f, y, k: layer === 0 ? 1 : 0.82, depth: p.z });
        }
      }
    }
    /* porins: the channels a beta-lactam actually crosses the outer membrane through */
    for (const q of PORINS) {
      const p = scene.project([q.x, OUTER, q.z]);
      if (!p) continue;
      const r = q.r * p.f;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(131,185,171,.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = 'rgba(10,15,20,.55)';
      ctx.fill();
    }

    /* one painter's list: heads and faces sorted together, so a column of the pump is
       in front of the heads behind it and behind the heads in front of it */
    const all = quads.concat(beads.map((b) => ({ bead: b, depth: b.depth })));
    all.sort((a, b) => b.depth - a.depth);
    for (const item of all) {
      if (item.bead) {
        const b = item.bead;
        const rad = Math.max(0.6, b.r);
        const g = ctx.createRadialGradient(b.p.x - rad * 0.3, b.p.y - rad * 0.35, rad * 0.12, b.p.x, b.p.y, rad);
        g.addColorStop(0, shade([150, 196, 184], 1.16 * b.k));
        g.addColorStop(0.68, shade([150, 196, 184], 0.9 * b.k));
        g.addColorStop(1, shade([150, 196, 184], 0.5 * b.k));
        ctx.beginPath();
        ctx.arc(b.p.x, b.p.y, rad, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(item.pts[0].x, item.pts[0].y);
        for (let i = 1; i < item.pts.length; i++) ctx.lineTo(item.pts[i].x, item.pts[i].y);
        ctx.closePath();
        ctx.fillStyle = item.fill;
        ctx.fill();
        if (item.stroke) { ctx.strokeStyle = item.stroke; ctx.lineWidth = item.strokeWidth || 0.6; ctx.stroke(); }
      }
    }

    /* labels, in the register of the rest of the page: small, monospace, quiet. On a phone
       column they ran off the frame and printed over each other, so below 600 CSS px the
       figure is drawn unlabelled and the caption under it carries the words. */
    const wide = (canvas.clientWidth || 0) >= 600;
    const OUT = 'rgba(246,243,234,.88)';
    const ACC = 'rgba(150,205,190,.95)';
    const F = '12px ui-monospace, Menlo, monospace';
    if (wide) {
      scene.label('outside the cell', [-1.55, 1.52, 0.0], OUT, F, 'left');
      leader([-1.10, OUTER + 0.10, 0.0], [-1.10, OUTER, 0.0]);
      scene.label('outer membrane, porins', [-1.95, OUTER + 0.34, 0.0], OUT, F, 'left');
      leader([ENZYME.x - 0.02, 0.72, ENZYME.z], [ENZYME.x, 0.58, ENZYME.z]);
      scene.label('beta-lactamase cuts the drug', [ENZYME.x + 0.10, 0.96, ENZYME.z], 'rgba(224,168,140,.95)', F, 'right');
      leader([PUMP.x + 0.26, 0.66, 0.0], [PUMP.x - 0.02, 0.52, 0.0]);
      scene.label('efflux pump: drug out', [PUMP.x + 0.30, 0.62, 0.0], ACC, F, 'left');
      /* the barrel read as a cage with a drug sitting in it: an arrow leaving the mouth
         says what the pump does, without touching the geometry */
      const mouth = scene.project([PUMP.x, 0.92, 0.0]);
      const out = scene.project([PUMP.x + 0.55, 1.18, 0.0]);
      if (mouth && out) {
        ctx.strokeStyle = 'rgba(131,185,171,.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(mouth.x, mouth.y); ctx.lineTo(out.x, out.y); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(out.x, out.y);
        ctx.lineTo(out.x - 7, out.y + 5);
        ctx.moveTo(out.x, out.y);
        ctx.lineTo(out.x - 2, out.y + 9);
        ctx.stroke();
      }
      scene.label('the drug', [-1.95, 1.30, 0.42], 'rgba(120,190,230,.95)', F, 'left');
      /* the words sit clear of the scene and a hairline points at the object, so a label
         can never be mistaken for a word floating near something else */
      leader([-1.62, -0.72, 0.30], [-0.84, 0.02, 0.20]);
      scene.label('PBP target, in the membrane', [-1.66, -0.78, 0.30], ACC, F, 'left');
    }
  }

  function leader(from, to) {
    const a = scene.project(from);
    const b = scene.project(to);
    if (!a || !b) return;
    ctx.strokeStyle = 'rgba(131,185,171,.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y + 3);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

/* A canvas stacked in the dive is still "intersecting" while its stage sits at opacity 0,
   so visibility alone is not enough: only the stage actually being looked at draws, and
   nothing draws while the tab is hidden. */
function stageOn(el) {
  if (document.hidden) return false;
  const st = el.closest ? el.closest('.dive-stage') : null;
  if (!st) return true;
  const o = parseFloat(st.style.opacity || '1');
  return !(o <= 0.02);
}

  let lastDraw = 0;
  function loop(now) {
    /* off screen, or behind another dive stage, the scene stops entirely: the camera's
       idle spin keeps changing, so without this the loop redraws a canvas nobody sees */
    if (visible && stageOn(canvas) && now - lastDraw >= 45) { lastDraw = now; draw(); }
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
