/**
 * The resistance wave: the population's MIC distribution as a surface, with MIC
 * on one horizontal axis and time on the other. A susceptible population is a
 * single ridge that decays; a population under selection walks that ridge to the
 * right, one doubling at a time. This is the same data as the MIC histogram
 * panel, unrolled over the whole run.
 */

import { createScene } from './scene3d.js';

const BIN_EDGES = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const CLASS_RGB = [
  [47, 126, 114], // < 4x
  [217, 164, 65], // 4-8x
  [194, 90, 37],  // 16-32x
  [168, 50, 31]   // 64x and up
];

function classOf(fold) {
  if (fold < 4) return 0;
  if (fold < 16) return 1;
  if (fold < 64) return 2;
  return 3;
}

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
}

const PAPER = [250, 249, 246];

export function createWave(canvas, opts = {}) {
  const dark = !!opts.dark;
  const scene = createScene(canvas, {
    yaw: opts.yaw ?? -0.72,
    pitch: opts.pitch ?? 0.46,
    distance: opts.distance ?? 5.4,
    autoSpin: opts.autoSpin ?? 0.05
  });
  const BG = opts.transparent ? 'transparent' : dark ? ['#0b1218', '#0a0f14'] : ['#fdfcfa', '#f3f1ec'];
  const COMPACT = !!opts.compactLabels;
  const FOG = dark ? [11, 18, 24] : PAPER;
  const AXIS = dark ? 'rgba(255,255,255,.34)' : 'rgba(15,20,25,.35)';
  const GRID_A = dark ? 'rgba(255,255,255,.10)' : 'rgba(15,20,25,.055)';
  const GRID_B = dark ? 'rgba(255,255,255,.07)' : 'rgba(15,20,25,.045)';
  const TICK = dark ? 'rgba(255,255,255,.62)' : '#6c7480';
  const LABEL = dark ? 'rgba(255,255,255,.45)' : '#8b929b';
  const CREST = dark ? 'rgba(255,255,255,.75)' : 'rgba(15,20,25,.5)';
  const MESH = dark ? 'rgba(255,255,255,.30)' : 'rgba(255,255,255,.45)';
  let result = null;
  let samples = [];
  let running = false;
  let raf = null;
  let heightScale = 1;

  const TIME_SAMPLES = 46;
  const X_MIN = -1.55;
  const X_MAX = 1.55;
  const Z_MIN = -1.35;
  const Z_MAX = 1.35;

  function setResult(r) {
    result = r;
    samples = buildSamples(r);
    if (!running) start();
  }

  function buildSamples(r) {
    const n = r.series.timeH.length;
    const out = [];
    for (let k = 0; k < TIME_SAMPLES; k++) {
      const idx = Math.round((k / (TIME_SAMPLES - 1)) * (n - 1));
      const shares = new Array(BIN_EDGES.length).fill(0);
      for (let g = 0; g < 8; g++) {
        const frac = r.series.genotypes[g][idx] || 0;
        if (frac <= 0) continue;
        const fold = r.fold[g];
        const log2 = Math.log2(fold);
        let best = 0;
        let bestD = Infinity;
        for (let b = 0; b < BIN_EDGES.length; b++) {
          const d = Math.abs(BIN_EDGES[b] - log2);
          if (d < bestD) { bestD = d; best = b; }
        }
        shares[best] += frac;
      }
      out.push({ t: r.series.timeH[idx] / 24, shares });
    }
    return out;
  }

  const X = (bin) => X_MIN + (bin / (BIN_EDGES.length - 1)) * (X_MAX - X_MIN);
  const Z = (i) => Z_MIN + (i / (TIME_SAMPLES - 1)) * (Z_MAX - Z_MIN);
  const Y = (v) => Math.pow(Math.max(v, 0), 0.55) * 1.15 * heightScale;

  function render() {
    raf = requestAnimationFrame(render);
    if (!samples.length) return;
    scene.clear(BG);

    const { w, h } = scene.size;

    // base plane grid
    for (let i = 0; i < TIME_SAMPLES; i += 5) {
      scene.line([X_MIN, 0, Z(i)], [X_MAX, 0, Z(i)], GRID_A, 1);
    }
    for (let b = 0; b < BIN_EDGES.length; b += 2) {
      scene.line([X(b), 0, Z_MIN], [X(b), 0, Z_MAX], GRID_B, 1);
    }
    // axes
    scene.line([X_MIN, 0, Z_MAX], [X_MAX, 0, Z_MAX], AXIS, 1.2);
    scene.line([X_MIN, 0, Z_MAX], [X_MIN, 0, Z_MIN], AXIS, 1.2);
    scene.line([X_MIN, 0, Z_MIN], [X_MIN, 1.15, Z_MIN], AXIS, 1.2);

    // axis labels
    const folds = [1, 4, 16, 64, 256, 1024];
    folds.forEach((f) => {
      const b = BIN_EDGES.indexOf(Math.log2(f));
      if (b >= 0) scene.label(`${f}×`, [X(b), -0.02, Z_MAX + 0.12], TICK, '10px ui-monospace, Menlo, monospace');
    });
    if (!COMPACT) scene.label('MIC, fold change', [X_MAX + 0.06, -0.02, Z_MAX + 0.02], LABEL, '10.5px -apple-system, system-ui, sans-serif', 'left');
    for (let d = 0; d <= 14; d += 2) {
      const i = Math.round((d / 14) * (TIME_SAMPLES - 1));
      scene.label(`d${d}`, [X_MIN - 0.12, 0, Z(i)], '#6c7480', '10px ui-monospace, Menlo, monospace', 'right');
    }
    if (!COMPACT) scene.label('time', [X_MIN - 0.02, 0, Z_MIN - 0.1], LABEL, '10.5px -apple-system, system-ui, sans-serif', 'left');
    scene.label('100%', [X_MIN - 0.06, 1.15, Z_MIN], TICK, '10px ui-monospace, Menlo, monospace', 'right');
    if (!COMPACT) scene.label('share', [X_MIN - 0.06, 0.58, Z_MIN], LABEL, '10.5px -apple-system, system-ui, sans-serif', 'right');

    // surface quads
    const quads = [];
    for (let i = 0; i < samples.length - 1; i++) {
      for (let b = 0; b < BIN_EDGES.length - 1; b++) {
        const a = samples[i].shares[b];
        const c = samples[i].shares[b + 1];
        const d = samples[i + 1].shares[b + 1];
        const e = samples[i + 1].shares[b];
        const peak = Math.max(a, c, d, e);
        if (peak < 0.0008) continue;
        const p00 = [X(b), Y(a), Z(i)];
        const p10 = [X(b + 1), Y(c), Z(i)];
        const p11 = [X(b + 1), Y(d), Z(i + 1)];
        const p01 = [X(b), Y(e), Z(i + 1)];
        const pts = [p00, p10, p11, p01].map((p) => scene.project(p));
        if (pts.some((p) => !p)) continue;
        const depth = (pts[0].z + pts[1].z + pts[2].z + pts[3].z) / 4;
        const fold = Math.pow(2, BIN_EDGES[b]);
        const base = CLASS_RGB[classOf(fold)];
        const fog = Math.max(0, Math.min(0.62, (depth - 2.9) / 3.6));
        const shade = 0.82 + 0.18 * Math.min(1, peak * 1.6);
        const col = mix(mix(base, [255, 255, 255], dark ? 0.05 + 0.15 * shade : 1 - shade), FOG, fog);
        const alpha = Math.min(0.97, (dark ? 0.5 : 0.32) + peak * 2.2);
        quads.push({
          pts,
          depth,
          fill: `rgba(${col[0]},${col[1]},${col[2]},${alpha.toFixed(3)})`,
          stroke: `rgba(255,255,255,${(dark ? 0.1 : 0.16) + peak * 0.45})`,
          strokeWidth: 0.55
        });
      }
    }
    scene.quads(quads);

    // (the crest polyline was removed: it had no depth test and cut across the surface)
  }

  function start() {
    if (running) return;
    running = true;
    raf = requestAnimationFrame(render);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
  }

  // Only animate while the section is on screen.
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) start(); else stop();
      }
    }, { threshold: 0.05 });
    io.observe(canvas);
  } else {
    start();
  }

  return {
    setResult,
    scene,
    resetView: () => scene.resetView(),
    setHeightScale(v) { heightScale = v; },
    scene
  };
}
