/**
 * The plate the dive lands on: the same rectangular gradient plate as the lab section,
 * as a solid staircase of six drug concentrations, with the colony growing up out of it.
 *
 * It is the object itself rather than a picture of it: it arrives in perspective with a
 * key light, a contact shadow and the agar stepping up toward the high-drug end, and it
 * can be dragged to look at from the side.
 */

import { createScene } from './scene3d.js';
import { drawPlate } from './plate3d.js';

export function createDish3DStair(canvas, opts = {}) {
  const scene = createScene(canvas, {
    yaw: opts.yaw ?? -0.62,
    pitch: opts.pitch ?? 0.50,
    distance: opts.distance ?? 3.7,
    fov: opts.fov ?? 0.88,
    vy: opts.vy ?? 0.44,
    autoSpin: opts.autoSpin ?? 0.028
  });

  let sim = null;
  let frame = 0;
  let visible = true;
  let lastKey = '';
  let raf = null;

  function draw() {
    if (!sim) return;
    const { w, h } = scene.size;
    const key = `${frame}|${w}x${h}|${scene.cam.yaw.toFixed(4)}|${scene.cam.pitch.toFixed(4)}|${scene.cam.distance.toFixed(3)}`;
    if (key === lastKey) return;
    lastKey = key;
    drawPlate(scene, canvas, {
      sim,
      idx: frame,
      W: 3.0,
      D: 1.45,
      stair: true,
      terraceH: 0.105,
      colH: 0.44,
      slabH: 0.16,
      floorY: -0.50,
      dark: !!opts.dark,
      bgTop: opts.bgTop,
      bgBot: opts.bgBot,
      fogColor: opts.fogColor,
      floorGrid: opts.floorGrid,
      pool: opts.pool
    });
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!visible) return;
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
    get frameCount() { return sim ? sim.frames.length : 0; },
    setSim(s) {
      sim = s;
      frame = 0;
      lastKey = '';
    },
    setFrame(i) {
      if (!sim) return;
      frame = Math.max(0, Math.min(sim.frames.length - 1, i));
    },
    resetView: () => { scene.resetView(); lastKey = ''; },
    stop() { if (raf) cancelAnimationFrame(raf); }
  };
}
