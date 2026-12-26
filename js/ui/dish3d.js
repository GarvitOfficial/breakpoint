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
    autoSpin: opts.autoSpin ?? 0,
    dpr: opts.dpr
  });
  let flat = opts.flat ?? false;
  let tallVy = scene.cam.vy;

  let sim = null;
  let frame = 0;
  let playing = false;
  let raf = null;
  let last = performance.now();
  let onSeed = null;
  let onPick = null;
  let visible = true;
  /* the plate used to be drawn the moment its simulation landed, before the viewport
     observer had an opinion, so the card always had a picture in it. The simulation now
     arrives in slices a little later, by which time the observer may have said the card is
     off screen; this keeps that first draw, and only that one. */
  let forceDraw = false;
  let lastKey = '';
  let lastDraw = 0;

  const W = 3.0;
  const D = 1.45;
  const SPEED = 105;

  function setSim(s) {
    sim = s;
    frame = 0;
    playing = true;
    last = performance.now();
    lastKey = '';
    forceDraw = true;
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
  return o > 0.2;
}

  function render(now) {
    raf = requestAnimationFrame(render);
    if (!sim || (!visible && !forceDraw) || !stageOn(canvas) || !sim.frames || !sim.frames.length) return;
    /* the hero turns at a fraction of a degree per frame: drawing it sixty times a second
       costs the page its frame budget for a motion nobody can see the difference in */
    /* the cap governs the idle turn only: while the canvas is being dragged the scene
       redraws every frame, so the object tracks the pointer instead of stepping */
    if (opts.fps && !scene.dragging && now - lastDraw < 1000 / opts.fps - 1) return;
    lastDraw = now;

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
    forceDraw = false;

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
      fog: opts.fog,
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
    }, { threshold: 0.5 });
    io.observe(canvas);
  }

  raf = requestAnimationFrame(render);

  return {
    setFlat(v) {
      flat = v;
      scene.cam.yaw = v ? FLAT_CAM.yaw : TALL_CAM.yaw;
      scene.cam.pitch = v ? FLAT_CAM.pitch : TALL_CAM.pitch;
      scene.cam.distance = v ? FLAT_CAM.distance : TALL_CAM.distance;
      /* the plan view is centred in the frame; the anchored height is for the default view */
      scene.cam.vy = v ? 0.50 : tallVy;
      lastKey = '';
    },
    isFlat() { return flat; },
    /* the vertical anchor for the default view, solved from the object's drawn extent so
       the plate can fill its card without the bottom of it going over the edge */
    setVy(v) { tallVy = v; if (!flat) scene.cam.vy = v; lastKey = ''; },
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

    /* Fit the object's actual bounding box, not a radius guess. The eight corners of the box
       are projected, what they cover is measured, and the camera is moved until that box sits
       inside the canvas with `pad` of the frame left as margin on every side. This is what the
       hero card needs: a radius fit left the pale 256x end running off the right edge of the
       card, cut mid-terrace, because the object is wider than it is tall and the fit was
       solved on one number. */
    fitBox(bb, pad = 0.05) {
      /* re-read the element's size first: at init the canvas may not have been laid out yet,
         and a fit solved on the fallback size puts the object off the edge it was meant to
         keep it inside */
      scene.resize();
      const { w, h } = scene.size;
      if (!w || !h) return;
      const corners = [];
      for (const x of [bb.x0, bb.x1]) {
        for (const y of [bb.y0, bb.y1]) {
          for (const z of [bb.z0, bb.z1]) corners.push([x, y, z]);
        }
      }
      const measure = () => {
        const ps = corners.map((c) => scene.project(c)).filter(Boolean);
        if (ps.length < 8) return null;
        const xs = ps.map((p) => p.x);
        const ys = ps.map((p) => p.y);
        return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      };
      for (let i = 0; i < 5; i++) {
        const b = measure();
        if (!b) return;
        const k = Math.max(
          (b.x1 - b.x0) / (w * (1 - 2 * pad)),
          (b.y1 - b.y0) / (h * (1 - 2 * pad))
        );
        if (Math.abs(k - 1) > 0.003) scene.cam.distance = Math.max(1.2, Math.min(20, scene.cam.distance * k));
        const b2 = measure();
        if (!b2) return;
        const cx = (b2.x0 + b2.x1) / 2;
        const cy = (b2.y0 + b2.y1) / 2;
        /* centre it vertically only: the box's middle goes to the canvas's middle. The
           horizontal axis is left to the camera's own framing, because panning the target
           along the ground plane walked the object out of the card entirely. */
        scene.cam.target[1] -= (cy - h / 2) / (Math.cos(scene.cam.pitch) * scene.pixelsPerUnit);
      }
      lastKey = '';
    },
    setView: (v) => { scene.setView(v); lastKey = ''; },
    resetView: () => { scene.resetView(); lastKey = ''; },
    get frameIndex() { return Math.floor(frame); },
    stop() { if (raf) cancelAnimationFrame(raf); }
  };
}
