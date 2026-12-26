/**
 * A very small 3D renderer: perspective camera, orbit controls, painter's
 * algorithm. It exists so the page can show a real 3D surface without pulling a
 * 600 KB library or a network request. Everything is plain canvas 2D.
 */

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
  let spin = opts.autoSpin ?? 0.055;
  let idleSince = performance.now();
  let frame = null;
  let hoverCb = null;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width || 700;
    h = rect.height || 420;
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
    ctx.save();
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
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

  // pointer controls
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) {
      cam.yaw += (e.clientX - lastX) * 0.008;
      cam.pitch = Math.max(-0.05, Math.min(1.25, cam.pitch + (e.clientY - lastY) * 0.006));
      lastX = e.clientX;
      lastY = e.clientY;
      idleSince = performance.now();
    } else if (hoverCb) {
      hoverCb(e);
    }
  });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    idleSince = performance.now();
    canvas.style.cursor = 'grab';
    if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    cam.distance = Math.max(2.6, Math.min(9, cam.distance + e.deltaY * 0.0016));
    idleSince = performance.now();
  }, { passive: false });

  canvas.style.cursor = 'grab';
  resize();
  window.addEventListener('resize', resize);
  frame = requestAnimationFrame(tick);

  return {
    cam,
    project,
    unprojectToPlane,
    clear,
    line,
    label,
    quads,
    resize,
    get size() { return { w, h }; },
    onHover(cb) { hoverCb = cb; },
    setSpin(v) { spin = v; },
    resetView() {
      cam.yaw = opts.yaw ?? -0.62;
      cam.pitch = opts.pitch ?? 0.42;
      cam.distance = opts.distance ?? 5.3;
    },
    stop() { if (frame) cancelAnimationFrame(frame); }
  };
}
