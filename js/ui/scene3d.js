/**
 * A very small 3D renderer: perspective camera, orbit controls, painter's
 * algorithm. It exists so the page can show a real 3D surface without pulling a
 * 600 KB library or a network request. Everything is plain canvas 2D.
 */

/* the reader's system setting: no idle orbit, no zoom ladder, no auto-play */
export const REDUCED = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false;

export function createScene(canvas, opts = {}) {
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  let dpr = 1;

  const cam = {
    yaw: opts.yaw ?? -0.62,
    pitch: opts.pitch ?? 0.42,
    distance: opts.distance ?? 5.3,
    fov: opts.fov ?? 1,
    /* vertical anchor as a fraction of the canvas height: lowering it pulls the whole
       scene up, which is what makes room for the axis labels under a flat plate. */
    vy: opts.vy ?? 0.54,
    target: opts.target ?? [0, 0.45, 0]
  };

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let spin = REDUCED ? 0 : (opts.autoSpin ?? 0.055);
  let idleSince = performance.now();
  let frame = null;
  let hoverCb = null;

  function resize() {
    /* a slowly turning object does not need a retina backing store: the hero asks for 1
       and halves the pixels it has to fill on every frame */
    dpr = Math.min(opts.dpr ?? 2, window.devicePixelRatio || 1, 2);
    /* offsetWidth is the untransformed layout box: the dive scales this canvas, and
       sizing from the scaled rect resized the backing store on every scroll frame */
    w = canvas.offsetWidth || 700;
    h = canvas.offsetHeight || 420;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function project(p) {
    const cy = Math.cos(cam.yaw);
    const sy = Math.sin(cam.yaw);
    const cp = Math.cos(cam.pitch);
    const sp = Math.sin(cam.pitch);
    const x = p[0] - cam.target[0];
    const y = p[1] - cam.target[1];
    const z = p[2] - cam.target[2];
    const x1 = cy * x + sy * z;
    const z1 = -sy * x + cy * z;
    const y1 = cp * y - sp * z1;
    /* depth of a point from an eye that sits above the target and looks down:
       d - sin(pitch)*y - cos(pitch)*z. The y term is negative because a point higher up
       is nearer the eye, and getting that sign wrong makes the painter's algorithm put
       the underside of every box in front of its top. */
    const z2 = -sp * y - cp * z1;
    const zc = z2 + cam.distance;
    if (zc < 0.15) return null;
    const f = (cam.fov * Math.min(w * 1.0, h * 2.55)) / zc;
    return { x: w / 2 + x1 * f, y: h * cam.vy - y1 * f, z: zc, f };
  }

  /**
   * Screen point -> world point on a horizontal plane. Used to place a colony
   * where the viewer clicks.
   */
  function unprojectToPlane(sx, sy, planeY = 0) {
    const cy = Math.cos(cam.yaw);
    const syw = Math.sin(cam.yaw);
    const cp = Math.cos(cam.pitch);
    const sp = Math.sin(cam.pitch);
    const f = (cam.fov * Math.min(w * 1.0, h * 2.55));
    const a = (sx - w / 2) / f;
    const b = (h * cam.vy - sy) / f;

    /* the inverse of the rotation above, which is its own transpose */
    const inv = (vx, vy, vz) => {
      const y1 = cp * vy - sp * vz;
      const z1 = -sp * vy - cp * vz;
      const x0 = cy * vx - syw * z1;
      const z0 = syw * vx + cy * z1;
      return [x0 + cam.target[0], y1 + cam.target[1], z0 + cam.target[2]];
    };

    const origin = inv(0, 0, -cam.distance);
    const dirPoint = inv(a, b, 1 - cam.distance);
    const dir = [dirPoint[0] - origin[0], dirPoint[1] - origin[1], dirPoint[2] - origin[2]];
    if (Math.abs(dir[1]) < 1e-6) return null;
    const t = (planeY - origin[1]) / dir[1];
    if (t <= 0) return null;
    return [origin[0] + dir[0] * t, planeY, origin[2] + dir[2] * t];
  }

  function clear(bg) {
    ctx.clearRect(0, 0, w, h);
    if (bg && bg !== 'transparent') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, bg[0]);
      g.addColorStop(1, bg[1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }

  function line(a, b, color, width = 1, dash = null) {
    const pa = project(a);
    const pb = project(b);
    if (!pa || !pb) return;
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
    ctx.restore();
  }

  function label(text, p, color, font = '10px ui-monospace, Menlo, monospace', align = 'center') {
    const pp = project(p);
    if (!pp) return;
    /* a label must never be cut by the canvas edge: it used to clip to "embrane, porins"
       at the panel's left edge and to "uter membrane" under the header. Clamp the anchor
       into the frame with the text's own width taken into account. */
    ctx.save();
    ctx.font = font;
    const tw = ctx.measureText(text).width;
    const pad = 6;
    const W2 = canvas.width, H2 = canvas.height;
    const half = align === 'center' ? tw / 2 : 0;
    const left = align === 'right' ? tw : half;
    const right = align === 'left' ? tw : half;
    if (pp.x - left < pad) pp.x = pad + left;
    if (pp.x + right > W2 - pad) pp.x = W2 - pad - right;
    if (pp.y < pad + 8) pp.y = pad + 8;
    if (pp.y > H2 - pad) pp.y = H2 - pad;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    /* a label has to stay legible where it lands: over the black background and over the
       pale membranes behind it. A dark halo under the glyphs does that without a plate. */
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(10,15,20,.88)';
    ctx.strokeText(text, pp.x, pp.y);
    ctx.fillStyle = color;
    ctx.fillText(text, pp.x, pp.y);
    ctx.restore();
  }

  function quads(list) {
    // painter's algorithm: far quads first
    list.sort((a, b) => b.depth - a.depth);
    for (const q of list) {
      ctx.beginPath();
      ctx.moveTo(q.pts[0].x, q.pts[0].y);
      for (let i = 1; i < q.pts.length; i++) ctx.lineTo(q.pts[i].x, q.pts[i].y);
      ctx.closePath();
      ctx.fillStyle = q.fill;
      ctx.fill();
      if (q.stroke) {
        ctx.strokeStyle = q.stroke;
        ctx.lineWidth = q.strokeWidth || 0.6;
        ctx.stroke();
      }
    }
  }

  function tick(now) {
    const dt = now - idleSince;
    if (!dragging && spin && dt > 1600) cam.yaw += spin * 0.016;
    frame = requestAnimationFrame(tick);
  }

  /* ── pointer controls: orbit, pan, pinch, wheel-zoom about the cursor ──────── */

  const pointers = new Map();
  let mode = 'orbit';
  let panAnchor = null;
  let pinchStart = 0;
  let pinchDistance = 0;
  let downAt = 0;

  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  function zoomAt(sx, sy, factor) {
    /* keep the world point under the cursor where it is: zoom about the cursor, not
       about the middle of the canvas */
    const before = unprojectToPlane(sx, sy, 0);
    cam.distance = Math.max(1.5, Math.min(12, cam.distance * factor));
    const after = unprojectToPlane(sx, sy, 0);
    if (before && after) {
      cam.target[0] += before[0] - after[0];
      cam.target[2] += before[2] - after[2];
    }
    idleSince = performance.now();
  }

  canvas.addEventListener('pointerdown', (e) => {
    const [x, y] = local(e);
    pointers.set(e.pointerId, { x, y });
    canvas.setPointerCapture(e.pointerId);
    downAt = performance.now();
    if (pointers.size === 2) {
      mode = 'pinch';
      const pts = [...pointers.values()];
      pinchStart = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchDistance = cam.distance;
    } else {
      mode = (e.shiftKey || e.button === 1 || e.button === 2) ? 'pan' : 'orbit';
      panAnchor = mode === 'pan' ? unprojectToPlane(x, y, 0) : null;
    }
    dragging = mode !== 'pinch';
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.style.cursor = mode === 'pan' ? 'move' : 'grabbing';
  });

  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = local(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x, y });

    if (mode === 'pinch' && pointers.size >= 2) {
      const pts = [...pointers.values()];
      const spread = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (spread > 4 && pinchStart > 4) {
        const want = Math.max(1.5, Math.min(12, pinchDistance * (pinchStart / spread)));
        const mid = [(pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2];
        zoomAt(mid[0], mid[1], want / cam.distance);
      }
      return;
    }

    if (dragging) {
      if (mode === 'pan' && panAnchor) {
        const now = unprojectToPlane(x, y, 0);
        if (now) {
          cam.target[0] += panAnchor[0] - now[0];
          cam.target[2] += panAnchor[2] - now[2];
        }
      } else {
        cam.yaw += (e.clientX - lastX) * 0.008;
        cam.pitch = Math.max(-0.05, Math.min(1.25, cam.pitch + (e.clientY - lastY) * 0.006));
      }
      lastX = e.clientX;
      lastY = e.clientY;
      idleSince = performance.now();
    } else if (hoverCb) {
      hoverCb(e);
    }
  });

  const endDrag = (e) => {
    if (e && pointers.has(e.pointerId)) pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      dragging = false;
      mode = 'orbit';
      panAnchor = null;
      idleSince = performance.now();
      canvas.style.cursor = 'grab';
    }
    if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [x, y] = local(e);
    zoomAt(x, y, 1 + Math.max(-0.4, Math.min(0.4, e.deltaY * 0.0016)));
  }, { passive: false });

  /* double-click returns to the view the section opened with */
  canvas.addEventListener('dblclick', () => {
    cam.yaw = opts.yaw ?? -0.62;
    cam.pitch = opts.pitch ?? 0.42;
    cam.distance = opts.distance ?? 5.3;
    cam.target = [0, opts.targetY ?? 0.45, 0];
    idleSince = performance.now();
  });

  canvas.style.cursor = 'grab';
  resize();
  window.addEventListener('resize', resize);
  frame = requestAnimationFrame(tick);

  return {
    cam,
    project,
    /* how many screen pixels one world unit spans at the target depth: the scale bar and
       anything else that has to know the current magnification reads it from here */
    get pixelsPerUnit() {
      return (cam.fov * Math.min(w * 1.0, h * 2.55)) / cam.distance;
    },
    unprojectToPlane,
    clear,
    line,
    label,
    quads,
    resize,
    get size() { return { w, h }; },
    /* the drag state, so a scene can lift its own frame cap while the reader has a
       finger or a mouse down: a throttle that governs the idle turn must not govern a
       drag, or the object lags the pointer */
    get dragging() { return dragging; },
    onHover(cb) { hoverCb = cb; },
    setSpin(v) { spin = v; },
    resetView() {
      cam.yaw = opts.yaw ?? -0.62;
      cam.pitch = opts.pitch ?? 0.42;
      cam.distance = opts.distance ?? 5.3;
      cam.target = [0, opts.targetY ?? 0.45, 0];
      idleSince = performance.now();
    },
    setView(v) {
      if (v.yaw != null) cam.yaw = v.yaw;
      if (v.pitch != null) cam.pitch = v.pitch;
      if (v.distance != null) cam.distance = v.distance;
      if (v.targetY != null) cam.target = [cam.target[0], v.targetY, cam.target[2]];
      idleSince = performance.now();
    },
    stop() { if (frame) cancelAnimationFrame(frame); }
  };
}
