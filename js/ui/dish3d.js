/**
 * The plate in the lab: a rectangular plate with a staircase of antibiotic
 * concentration running left to right, rendered as a solid object. Every column is a
 * grid site: height is how many bacteria are there, colour is the resistance class that
 * dominates it, and the agar itself is bluer where the drug is.
 *
 * It arrives in three dimensions. "Flat view" is the plan view, kept because the
 * colours read more cleanly from directly above; the height is the default because the
 * shape of the front is the thing worth looking at.
 *
 * Click anywhere to drop a fully resistant colony at that spot, and watch what the
 * same colony does on the first step and on the last.
 */

import { createScene } from './scene3d.js';
import { drawPlate } from './plate3d.js';

export function createDish3D(canvas, opts = {}) {
  const FLAT_CAM = { yaw: -0.02, pitch: 1.16, distance: 4.35 };
  const TALL_CAM = { yaw: -0.52, pitch: 0.52, distance: 5.20 };
  const scene = createScene(canvas, {
    yaw: opts.yaw ?? TALL_CAM.yaw,
    pitch: opts.pitch ?? TALL_CAM.pitch,
    distance: opts.distance ?? TALL_CAM.distance,
    fov: opts.fov ?? 1.0,
    vy: opts.vy ?? 0.54,
    autoSpin: opts.autoSpin ?? 0
  });
  let flat = opts.flat ?? false;

  let sim = null;
  let frame = 0;
  let playing = false;
  let raf = null;
  let last = performance.now();
  let onSeed = null;
  let onPick = null;
  let visible = true;
  let lastKey = '';

  const W = 3.0;
  const D = 1.45;
  const SPEED = 105;

  function setSim(s) {
    sim = s;
    frame = 0;
    playing = true;
    last = performance.now();
    lastKey = '';
  }

  function setFrame(i) {
    if (!sim) return;
    frame = Math.max(0, Math.min(sim.frames.length - 1, i));
    lastKey = '';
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

  function render(now) {
    raf = requestAnimationFrame(render);
    if (!sim || !visible || !stageOn(canvas) || !sim.frames || !sim.frames.length) return;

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

    /* redraw only when something actually moved: the camera sits still most of the
       time, and 840 lit boxes per animation frame is a cost with no picture behind it */
    const { w, h } = scene.size;
    const key = `${idx}|${flat}|${w}x${h}|${scene.cam.yaw.toFixed(4)}|${scene.cam.pitch.toFixed(4)}|${scene.cam.distance.toFixed(3)}`;
    if (key === lastKey) return;
    lastKey = key;

    drawPlate(scene, canvas, {
      sim,
      idx,
      W,
      D,
      flat,
      colH: 0.74,
      floorY: -0.46,
      showAxisTitle: false,
      scaleBar: opts.scaleBar !== false,
      showZoneLabels: opts.showZoneLabels !== false,
      bgTop: opts.bgTop,
      bgBot: opts.bgBot,
      fogColor: opts.fogColor,
      floorGrid: opts.floorGrid,
      pool: opts.pool
    });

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
    if (!sim) return;
    const rect = canvas.getBoundingClientRect();
    const hit = scene.unprojectToPlane(e.clientX - rect.left, e.clientY - rect.top, 0);
    if (!hit) return;
    const u = (hit[0] / W + 0.5) * sim.COLS;
    const v = (hit[2] / D + 0.5) * sim.ROWS;
    if (u < 0 || v < 0 || u > sim.COLS || v > sim.ROWS) return;
    const col = Math.min(sim.COLS - 1, Math.floor(u));
    const row = Math.min(sim.ROWS - 1, Math.floor(v));
    /* a plain click reads the cell; shift-click (or the card's button) writes to it, so
       the same gesture can inspect without the plate changing under the reader */
    if (e.shiftKey && onSeed) {
      onSeed({ col, row, tH: sim.times[Math.floor(frame)] });
    } else if (onPick) {
      onPick({ col, row });
    }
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
      lastKey = '';
    },
    isFlat() { return flat; },
    setSim,
    setFrame,
    replay() { frame = 0; playing = true; last = performance.now(); lastKey = ''; },
    onSeed(cb) { onSeed = cb; },
    onPick(cb) { onPick = cb; },

    /* fit the object to the container: the projection scales by fov*min(w, h*2.55)/distance,
       so solving for the distance that puts the object's radius at `margin` of the frame
       keeps the plate centred and whole at any container size */
    fit(radius = 1, margin = 0.86) {
      const { w, h } = scene.size;
      if (!w || !h) return;
      const f = scene.cam.fov * Math.min(w, h * 2.55);
      const want = (f * radius) / (0.5 * Math.min(w, h) * margin);
      scene.cam.distance = Math.max(2, Math.min(12, want));
      lastKey = '';
    },
    setView: (v) => { scene.setView(v); lastKey = ''; },
    resetView: () => { scene.resetView(); lastKey = ''; },
    get frameIndex() { return Math.floor(frame); },
    stop() { if (raf) cancelAnimationFrame(raf); }
  };
}
