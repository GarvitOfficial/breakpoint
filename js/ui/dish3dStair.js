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
    /* the camera used to look at the horizon (y 0.45) while the group it is framing runs
       from the underside of the slab to the top of the tallest colony, so the plate sat at
       the bottom of its band: 127 px of headroom above it and 0 px below. It now looks at
       the group's own midline. Both the opening view and the double-click reset read it
       from the same value, so they cannot drift apart. */
    targetY: opts.targetY ?? -0.084,
    target: [0, opts.targetY ?? -0.084, 0],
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
      /* the caption already carries the 9 cm rule: a second bar in the canvas says the
         same thing twice */
      scaleBar: false,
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

  /* A canvas stacked in the dive is still "intersecting" while its stage sits at opacity
     zero, so intersection alone kept this one drawing through every other rung. Only the
     stage that is actually being looked at draws. */
  function stageOn(el) {
    if (document.hidden) return false;
    const st = el.closest ? el.closest('.dive-stage') : null;
    if (!st) return true;
    const o = parseFloat(st.style.opacity || '1');
    return o > 0.2;
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!visible || !stageOn(canvas)) return;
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
    resetView: () => { scene.resetView(); lastKey = ''; },
    stop() { if (raf) cancelAnimationFrame(raf); }
  };
}
