/**
 * Top-down view of the round gradient dish, drawn from the radial spatial model.
 *
 * One dot per grid site, coloured by the resistance class that dominates it and
 * sized by how much is growing there. The blue rings are the concentration steps:
 * 32x, 16x, 8x, 4x, 2x, 1x and 0.5x the wild-type MIC, from the centre out.
 */

const CLASS_COLORS = ['#2f7e72', '#d9a441', '#c25a25', '#a8321f'];

function classOfMask(mask) {
  return ((mask & 1) ? 1 : 0) + ((mask & 2) ? 1 : 0) + ((mask & 4) ? 1 : 0);
}

export function createDish2D(canvas, opts = {}) {
  let sim = null;
  let frame = 0;
  let w = 0;
  let h = 0;
  let dpr = 1;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    w = rect.width || 600;
    h = rect.height || 600;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  function draw() {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.46;

    // agar
    const g = ctx.createRadialGradient(cx, cy - R * 0.2, R * 0.1, cx, cy, R);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#f1efe8');
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#ddd8cc';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (!sim) return;

    // concentration rings
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const r = (i / steps) * R;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(29,111,165,${0.05 + 0.03 * (steps - i)})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // strongest drug in the middle
    const drug = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.42);
    drug.addColorStop(0, 'rgba(29,111,165,.20)');
    drug.addColorStop(1, 'rgba(29,111,165,0)');
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = drug;
    ctx.fill();

    if (!sim.frames || !sim.frames.length) return;
    const idx = Math.max(0, Math.min(sim.frames.length - 1, frame));
    const f = sim.frames[idx];
    const cols = sim.COLS;
    const rows = sim.ROWS;
    const cellW = (2 * R) / cols;
    const cellH = (2 * R) / rows;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = y * cols + x;
        if (sim.inside && !sim.inside[c]) continue;
        const dens = f.density[c];
        if (dens < 1e3) continue;
        const hNorm = Math.max(0, Math.min(1, (Math.log10(dens + 1) - 3) / 7));
        const px = cx + (x - (cols - 1) / 2) * cellW;
        const py = cy + (y - (rows - 1) / 2) * cellH;
        const r = Math.max(1.1, cellW * (0.22 + hNorm * 0.34));
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = CLASS_COLORS[classOfMask(f.dominant[c])];
        ctx.globalAlpha = 0.55 + hNorm * 0.45;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // rim
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = '#cfc9bc';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  resize();
  window.addEventListener('resize', () => { resize(); draw(); });

  return {
    setSim(s) { sim = s; draw(); },
    setFrame(i) { frame = i; draw(); },
    get frameCount() { return sim ? sim.frames.length : 0; },
    draw
  };
}
