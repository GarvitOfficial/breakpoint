/**
 * The petri dish: a canvas of individual cells whose genotypes follow the
 * population the model is currently simulating. Cells keep their position and
 * change type as the run progresses, so an invasion reads as a wave rather than
 * a colour swap.
 */

const CLASS_COLORS = ['#2f7e72', '#d9a441', '#c25a25', '#a8321f'];

export function createDish(canvas, opts = {}) {
  const count = opts.count || 1900;
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  let dpr = 1;
  let cells = [];
  let raf = null;
  let target = [1, 0, 0, 0];
  let pressure = 0;
  let t0 = performance.now();

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    w = rect.width || 480;
    h = rect.height || 480;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seedCells() {
    cells = [];
    const R = Math.min(w, h) * 0.42;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * R;
      cells.push({
        x: w / 2 + Math.cos(a) * r,
        y: h / 2 + Math.sin(a) * r,
        angle: Math.random() * Math.PI,
        len: 5 + Math.random() * 5,
        wid: 2.1 + Math.random() * 1.1,
        type: Math.random() < 0.995 ? 0 : 1,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function step(dt) {
    // Drift each cell's type toward the target distribution, slowly enough that
    // the change looks like growth rather than a repaint.
    for (const c of cells) {
      if (Math.random() < 0.012) {
        const roll = Math.random();
        let acc = 0;
        for (let k = 0; k < 4; k++) {
          acc += target[k];
          if (roll <= acc) { c.type = k; break; }
        }
      }
      c.angle += (Math.random() - 0.5) * 0.02;
      c.x += (Math.random() - 0.5) * 0.12;
      c.y += (Math.random() - 0.5) * 0.12;
    }
  }

  function draw(now) {
    const dt = Math.min(48, now - t0);
    t0 = now;
    step(dt);
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.46;

    // dish
    const grad = ctx.createRadialGradient(cx, cy - R * 0.2, R * 0.1, cx, cy, R);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#f2efe8');
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = '#ded9cd'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.955, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(222,217,205,.75)'; ctx.lineWidth = 1; ctx.stroke();

    // cells
    const shrink = 1 - Math.min(0.35, pressure * 0.35);
    for (const c of cells) {
      const wob = 1 + Math.sin((now - t0) * 0.001 + c.phase) * 0.04;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.fillStyle = CLASS_COLORS[c.type];
      ctx.globalAlpha = 0.92;
      roundRect(ctx, -c.len * 0.5 * shrink * wob, -c.wid * 0.5, c.len * shrink * wob, c.wid, c.wid * 0.5);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    draw(now);
    raf = requestAnimationFrame(loop);
  }

  resize();
  seedCells();
  loop(performance.now());

  window.addEventListener('resize', () => { resize(); seedCells(); });

  return {
    setDistribution(shares, drugPressure = 0) {
      target = shares.slice(0, 4);
      pressure = drugPressure;
    },
    setType(index, type) { if (cells[index]) cells[index].type = type; },
    stop() { if (raf) cancelAnimationFrame(raf); },
    colors: CLASS_COLORS
  };
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
