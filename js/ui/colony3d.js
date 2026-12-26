/**
 * One colony, up close: a dome of cells on agar, in three dimensions, under a single
 * key light, with the agar falling away behind it.
 *
 * A colony is a clone. Every cell in it came from one cell, so the whole dome is the
 * same genotype, and the antibiotic has to beat all of it at once. Drag to look at it
 * from the side.
 */

import { createScene } from './scene3d.js';

/* the colonies: radius, height, position, and whether it is the one the caption follows */
const DOMES = [
  { x: -0.95, z: 0.42, r: 0.30, h: 0.24, tone: [236, 231, 214] },
  { x: -0.42, z: -0.30, r: 0.23, h: 0.19, tone: [240, 235, 219] },
  { x: 0.02, z: 0.30, r: 0.40, h: 0.34, tone: [240, 219, 168], lead: true },
  { x: 0.62, z: -0.34, r: 0.26, h: 0.21, tone: [238, 233, 216] },
  { x: 1.12, z: 0.38, r: 0.18, h: 0.14, tone: [240, 235, 219] },
  { x: 0.40, z: 0.72, r: 0.13, h: 0.10, tone: [240, 235, 219] }
];

const SATS = [
  [-1.30, -0.55, 0.045], [-1.16, 0.02, 0.035], [-0.72, -0.72, 0.05],
  [-0.55, 0.62, 0.038], [-0.20, -0.66, 0.042], [0.24, -0.60, 0.05],
  [0.30, 0.72, 0.036], [0.72, 0.28, 0.044], [0.86, -0.66, 0.038],
  [1.28, -0.10, 0.05], [1.34, 0.62, 0.04], [-0.05, 0.02, 0.03],
  [1.05, 0.02, 0.032], [-1.05, -0.24, 0.03], [0.05, -0.10, 0.028]
];

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
}

export function createColony3D(canvas, opts = {}) {
  const scene = createScene(canvas, {
    yaw: opts.yaw ?? -0.34,
    pitch: opts.pitch ?? 0.62,
    distance: opts.distance ?? 3.5,
    fov: opts.fov ?? 1.15,
    vy: opts.vy ?? 0.52,
    autoSpin: opts.autoSpin ?? 0.03
  });

  let visible = true;
  let raf = null;
  let lastKey = '';

  const SLICES = 13;

  function ring(cx, y, cz, r, n = 26) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push(scene.project([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]));
    }
    return pts;
  }

  function draw() {
    const { w, h } = scene.size;
    const key = `${w}x${h}|${scene.cam.yaw.toFixed(4)}|${scene.cam.pitch.toFixed(4)}|${scene.cam.distance.toFixed(3)}`;
    if (key === lastKey) return;
    lastKey = key;

    const ctx = canvas.getContext('2d');

    /* the ground: agar, lit from the top left, falling into shadow at the edges */
    ctx.clearRect(0, 0, w, h);
    const dark = !!opts.dark;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, dark ? '#11171d' : '#fbf9f3');
    bg.addColorStop(1, dark ? '#070a0e' : '#e6e1d3');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* the agar, as a ground colour with a soft falloff at the edges: a gradient across a
       plane this big put the whole visible area at the light end and washed the domes out */
    const corners = [
      scene.project([-9, 0, -7]), scene.project([9, 0, -7]),
      scene.project([9, 0, 7]), scene.project([-9, 0, 7])
    ];
    if (corners.every(Boolean)) {
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.fillStyle = dark ? '#2a2f33' : '#ded6bd';
      ctx.fill();
      const cx = w / 2;
      const cy = h * 0.54;
      const vg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.12, cx, cy, Math.max(w, h) * 0.78);
      vg.addColorStop(0, dark ? 'rgba(120,140,155,.10)' : 'rgba(255,253,244,.55)');
      vg.addColorStop(0.45, dark ? 'rgba(120,140,155,.02)' : 'rgba(255,253,244,.10)');
      vg.addColorStop(1, 'rgba(70,64,50,.20)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    /* the agar surface: a faint dusting, so the domes have something to sit on */
    for (let i = 0; i < 90; i++) {
      const px = -2.2 + ((i * 37) % 220) / 50;
      const pz = -1.6 + ((i * 71) % 160) / 50;
      const p = scene.project([px, 0.001, pz]);
      if (!p) continue;
      ctx.fillStyle = `rgba(120,112,96,${0.05 + (i % 3) * 0.02})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    const order = [...DOMES].sort((a, b) => {
      const pa = scene.project([a.x, 0, a.z]);
      const pb = scene.project([b.x, 0, b.z]);
      return (pb?.z ?? 0) - (pa?.z ?? 0);
    });

    for (const s of SATS) {
      const [sx, sz, sr] = s;
      const base = ring(sx, 0.004, sz, sr * 1.1, 14);
      if (base.some((p) => !p)) continue;
      ctx.beginPath();
      ctx.moveTo(base[0].x, base[0].y);
      for (let i = 1; i < base.length; i++) ctx.lineTo(base[i].x, base[i].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(40,44,44,.13)';
      ctx.fill();
      const top = scene.project([sx, sr * 0.7, sz]);
      if (!top) continue;
      const rad = Math.max(1.6, sr * top.f * 0.95);
      const g = ctx.createRadialGradient(top.x - rad * 0.3, top.y - rad * 0.4, rad * 0.1, top.x, top.y, rad);
      g.addColorStop(0, '#f2eee2');
      g.addColorStop(0.6, '#ddd6c4');
      g.addColorStop(1, '#bdb5a0');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(top.x, top.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const d of order) {
      /* contact shadow first: the dome is on the agar, not above it */
      /* pushed away from the key light, which comes from the upper left: a shadow
         directly under a dome reads as a drawn ellipse, one offset reads as contact */
      const base = ring(d.x + d.r * 0.16, 0.003, d.z + d.r * 0.16, d.r * 1.06, 30);
      if (base.some((p) => !p)) continue;
      ctx.beginPath();
      ctx.moveTo(base[0].x, base[0].y);
      for (let i = 1; i < base.length; i++) ctx.lineTo(base[i].x, base[i].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(18,22,24,.34)';
      ctx.fill();

      /* the dome, as horizontal slices from the agar up to the crown. One gradient,
         drawn across the whole dome, is reused for every slice: because the slices nest,
         that gives a single terminator running round the dome instead of a flat disc. */
      const litP = scene.project([d.x - d.r * 0.85, 0, d.z - d.r * 0.85]);
      const darkP = scene.project([d.x + d.r * 0.95, 0, d.z + d.r * 0.95]);
      const g = litP && darkP
        ? ctx.createLinearGradient(litP.x, litP.y, darkP.x, darkP.y)
        : null;
      if (g) {
        g.addColorStop(0, `rgb(${mix(d.tone, [255, 255, 255], 0.50).join(',')})`);
        g.addColorStop(0.34, `rgb(${mix(d.tone, [255, 255, 255], 0.04).join(',')})`);
        g.addColorStop(0.72, `rgb(${mix(d.tone, [60, 54, 44], 0.42).join(',')})`);
        g.addColorStop(1, `rgb(${mix(d.tone, [42, 38, 32], 0.66).join(',')})`);
      }
      for (let s = 0; s < SLICES; s++) {
        const phi = (s / (SLICES - 1)) * (Math.PI / 2) * 0.96;
        const rr = d.r * Math.cos(phi);
        const yy = d.h * Math.sin(phi);
        const pts = ring(d.x, yy, d.z, Math.max(0.004, rr), 30);
        if (pts.some((p) => !p)) continue;
        const fill = g || `rgb(${d.tone.join(',')})`;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = fill;
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }

      /* specular: one soft highlight where the key light lands */
      const crown = scene.project([d.x - d.r * 0.30, d.h * 0.86, d.z - d.r * 0.28]);
      if (crown) {
        const rad = Math.max(2, d.r * 6 * crown.f);
        const g = ctx.createRadialGradient(crown.x, crown.y, 1, crown.x, crown.y, rad);
        g.addColorStop(0, 'rgba(255,255,255,.24)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(crown.x, crown.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      if (d.lead) {
        /* the colony the caption is about, marked on the agar rather than with a label
           pasted over the dome */
        const outer = ring(d.x, 0.002, d.z, d.r * 1.32, 40);
        if (outer.every(Boolean)) {
          ctx.beginPath();
          ctx.moveTo(outer[0].x, outer[0].y);
          for (let i = 1; i < outer.length; i++) ctx.lineTo(outer[i].x, outer[i].y);
          ctx.closePath();
          ctx.strokeStyle = 'rgba(226,178,96,.85)';
          ctx.lineWidth = 1.3;
          ctx.setLineDash([4, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
          /* a dashed ring with no words is a mystery: it names itself now */
          /* the words sat to the right of the ring, over a pale dome, at 1.85:1. They go
             to the left edge of the ring, on the dark ground, with a halo behind them. */
          const lab = scene.project([d.x - d.r * 1.5, 0.004, d.z + d.r * 1.15]);
          if (lab) {
            ctx.font = '12px ui-monospace, Menlo, monospace';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.lineWidth = 3.5;
            ctx.strokeStyle = 'rgba(10,14,17,.92)';
            ctx.strokeText('one colony', lab.x - 8, lab.y);
            ctx.fillStyle = '#f6f3ea';
            ctx.fillText('one colony', lab.x - 8, lab.y);
            /* a leader back to the ring, so the words are attached to the colony they name
               rather than floating in the grey beside it */
            const ringEdge = scene.project([d.x - d.r * 1.30, 0.004, d.z + d.r * 0.30]);
            if (ringEdge) {
              ctx.beginPath();
              ctx.moveTo(lab.x + 1, lab.y);
              ctx.lineTo(ringEdge.x - 2, ringEdge.y);
              ctx.strokeStyle = 'rgba(226,178,96,.75)';
              ctx.lineWidth = 1.1;
              ctx.stroke();
            }
          }
        }
      }
    }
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
    raf = requestAnimationFrame(loop);
    /* the plate is a slow object: 20 fps is indistinguishable from 60 here and leaves the
       scroll free to run at its own rate */
    if (!visible || !stageOn(canvas) || now - lastDraw < 45) return;
    lastDraw = now;
    draw();
  }

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) visible = e.isIntersecting;
    }, { threshold: 0.02 });
    io.observe(canvas);
  }
  raf = requestAnimationFrame(loop);

  return {
    resetView: () => { scene.resetView(); lastKey = ''; },
    stop() { if (raf) cancelAnimationFrame(raf); }
  };
}
