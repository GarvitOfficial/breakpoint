/**
 * Small canvas chart library. Everything here is drawn by hand so the page can
 * ship with no chart dependency and no network request.
 */

const INK = '#0f1419';
const MUTED = '#6b7480'; // canvas text: same contrast floor as the CSS tokens
const GRID = '#eeece6';
const FAINT = '#d9d4c9';

export function fitCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const cssW = rect.width || canvas.clientWidth || 600;
  /* The CSS height is stored in data-cssh by whoever sizes the canvas. Never
     read the height attribute here: writing canvas.height also writes that
     attribute, so on a 2x screen the two would double each other every frame. */
  const cssH = Number(canvas.dataset.cssh) || Number(canvas.getAttribute('height')) || 220;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: cssW, h: cssH };
}

function box(w, h, pad) {
  const p = Object.assign({ l: 46, r: 14, t: 12, b: 26 }, pad);
  return { x: p.l, y: p.t, w: Math.max(10, w - p.l - p.r), h: Math.max(10, h - p.t - p.b), pad: p };
}

function niceTicks(min, max, count = 5) {
  if (max <= min) return [min];
  const span = max - min;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm >= 7.5 ? 10 : norm >= 3.5 ? 5 : norm >= 1.5 ? 2 : 1) * mag;
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) ticks.push(v);
  return ticks;
}

function fmtNum(v) {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e9) return (v / 1e9).toFixed(a >= 1e10 ? 0 : 1) + 'B';
  if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M';
  if (a >= 1e4) return (v / 1e3).toFixed(0) + 'k';
  if (a >= 1000) return (v / 1e3).toFixed(1) + 'k';
  if (a >= 1) return String(Math.round(v));
  if (a >= 0.01) return v.toFixed(2);
  return v.toExponential(0);
}

export function drawPopulation(canvas, opts) {
  const { ctx, w, h } = fitCanvas(canvas);
  const b = box(w, h, { l: 52, r: 16, t: 14, b: 28 });
  ctx.clearRect(0, 0, w, h);
  const { times, total, active, threshold, progress = 1, hoverIndex = null, drugWindow } = opts;
  const yMin = -1, yMax = 11; // log10 CFU/mL
  const xMax = times[times.length - 1];

  const X = (t) => b.x + (t / xMax) * b.w;
  const Y = (v) => b.y + b.h - ((Math.log10(Math.max(v, 1e-1)) - yMin) / (yMax - yMin)) * b.h;

  // grid
  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let e = 0; e <= 10; e += 2) {
    const y = Y(Math.pow(10, e));
    ctx.strokeStyle = GRID;
    ctx.beginPath(); ctx.moveTo(b.x, y); ctx.lineTo(b.x + b.w, y); ctx.stroke();
    ctx.fillText(e === 0 ? '1' : `10${sup(e)}`, b.x - 8, y);
  }
  ctx.strokeStyle = FAINT;
  ctx.beginPath(); ctx.moveTo(b.x, b.y + b.h); ctx.lineTo(b.x + b.w, b.y + b.h); ctx.stroke();

  // day gridlines
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const days = Math.round(xMax / 24);
  const stepDays = days > 10 ? 2 : 1;
  for (let d = 0; d <= days; d += stepDays) {
    const x = X(d * 24);
    ctx.strokeStyle = GRID;
    ctx.beginPath(); ctx.moveTo(x, b.y); ctx.lineTo(x, b.y + b.h); ctx.stroke();
    ctx.fillStyle = MUTED;
    ctx.fillText(`d${d}`, x, b.y + b.h + 7);
  }

  // treatment window
  if (drugWindow && drugWindow[1] > 0) {
    ctx.fillStyle = 'rgba(47,126,114,.055)';
    ctx.fillRect(X(0), b.y, X(drugWindow[1]) - X(0), b.h);
    ctx.fillStyle = 'rgba(47,126,114,.75)';
    ctx.font = '9.5px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('course', X(0) + 5, b.y + 4);
  }

  // clearance threshold
  const yT = Y(threshold);
  ctx.save();
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = '#c9c4b8';
  ctx.beginPath(); ctx.moveTo(b.x, yT); ctx.lineTo(b.x + b.w, yT); ctx.stroke();
  ctx.restore();

  const n = Math.max(2, Math.floor(times.length * progress));
  const clipX = X(times[Math.min(n, times.length - 1)]);

  ctx.save();
  ctx.beginPath(); ctx.rect(b.x, b.y - 2, clipX - b.x, b.h + 4); ctx.clip();

  // dormant reservoir (area)
  ctx.beginPath();
  ctx.moveTo(X(times[0]), Y(Math.max(total[0] - active[0], 1e-1)));
  for (let i = 1; i < n; i++) ctx.lineTo(X(times[i]), Y(Math.max(total[i] - active[i], 1e-1)));
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(X(times[i]), Y(Math.max(total[i], 1e-1)));
  ctx.closePath();
  ctx.fillStyle = 'rgba(47,126,114,.10)';
  ctx.fill();

  // total line
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = X(times[i]);
    const y = Y(total[i]);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // active line
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = X(times[i]);
    const y = Y(Math.max(active[i], 1e-1));
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#2f7e72';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([]);
  ctx.stroke();

  // head dot
  const lastI = n - 1;
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(X(times[lastI]), Y(total[lastI]), 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // hover crosshair
  if (hoverIndex != null && hoverIndex >= 0 && hoverIndex < times.length) {
    const x = X(times[hoverIndex]);
    ctx.strokeStyle = 'rgba(15,20,25,.25)';
    ctx.beginPath(); ctx.moveTo(x, b.y); ctx.lineTo(x, b.y + b.h); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(x, Y(total[hoverIndex]), 3.2, 0, Math.PI * 2); ctx.fill();
  }

  return { b, X, Y, xMax };
}

export function drawPk(canvas, opts) {
  const { ctx, w, h } = fitCanvas(canvas);
  const b = box(w, h, { l: 46, r: 14, t: 14, b: 26 });
  ctx.clearRect(0, 0, w, h);
  const { times, conc, comboConc, mic, mpc, doseTimes, courseEndH, progress = 1, comboName } = opts;
  const xMax = times[times.length - 1];
  const yMax = Math.max(1e-3, Math.max(...conc) * 1.15, mpc * 1.4);
  const X = (t) => b.x + (t / xMax) * b.w;
  const Y = (v) => b.y + b.h - (v / yMax) * b.h;

  // selection window band
  ctx.fillStyle = 'rgba(194,118,26,.10)';
  ctx.fillRect(b.x, Y(mpc), b.w, Y(mic) - Y(mpc));

  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const ticks = niceTicks(0, yMax, 4);
  for (const v of ticks) {
    const y = Y(v);
    ctx.strokeStyle = GRID;
    ctx.beginPath(); ctx.moveTo(b.x, y); ctx.lineTo(b.x + b.w, y); ctx.stroke();
    ctx.fillStyle = MUTED;
    /* 1.5 used to print as "2" and 0.5 as "0.50", which reads as a broken axis */
    const lab = v === 0 ? '0'
      : v >= 10 ? v.toFixed(0)
      : v >= 1 ? (Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1))
      : String(Number(v.toPrecision(2)));
    ctx.fillText(lab, b.x - 8, y);
  }

  // dose ticks
  ctx.strokeStyle = 'rgba(15,20,25,.13)';
  for (const t of doseTimes) {
    if (t > xMax) continue;
    ctx.beginPath(); ctx.moveTo(X(t), b.y + b.h); ctx.lineTo(X(t), b.y + b.h - 5); ctx.stroke();
  }

  const n = Math.max(2, Math.floor(times.length * progress));
  ctx.save();
  ctx.beginPath(); ctx.rect(b.x, b.y, X(times[n - 1]) - b.x, b.h); ctx.clip();

  const path = (arr, color, lw) => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = X(times[i]);
      const y = Y(arr[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
  };

  // fill under primary curve
  ctx.beginPath();
  ctx.moveTo(X(times[0]), Y(0));
  for (let i = 0; i < n; i++) ctx.lineTo(X(times[i]), Y(conc[i]));
  ctx.lineTo(X(times[n - 1]), Y(0));
  ctx.closePath();
  ctx.fillStyle = 'rgba(29,111,165,.10)';
  ctx.fill();

  if (comboConc && comboName) path(comboConc, '#7a4fa3', 1.4);
  path(conc, '#1d6fa5', 1.8);
  ctx.restore();

  // MIC / MPC lines
  const line = (v, color, label, side = 'left') => {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = color;
    ctx.beginPath(); ctx.moveTo(b.x, Y(v)); ctx.lineTo(b.x + b.w, Y(v)); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = color;
    ctx.textAlign = side;
    ctx.textBaseline = 'bottom';
    ctx.font = '9.5px -apple-system, system-ui, sans-serif';
    ctx.fillText(label, side === 'right' ? b.x + b.w - 4 : b.x + 4, Y(v) - 2);
  };
  line(mic, '#2f7e72', '', 'left');
  line(mpc, '#a8321f', '', 'right');

  // day axis
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = MUTED;
  const days = Math.round(xMax / 24);
  for (let d = 0; d <= days; d += days > 10 ? 2 : 1) {
    ctx.fillText(`d${d}`, X(d * 24), b.y + b.h + 7);
  }
  return { b, X, Y };
}

export function drawComposition(canvas, opts) {
  const { ctx, w, h } = fitCanvas(canvas);
  const b = box(w, h, { l: 34, r: 12, t: 12, b: 26 });
  ctx.clearRect(0, 0, w, h);
  const { times, layers, progress = 1 } = opts;
  const xMax = times[times.length - 1];
  const X = (t) => b.x + (t / xMax) * b.w;
  const Y = (f) => b.y + b.h - f * b.h;

  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = MUTED;
  for (const f of [0, 0.5, 1]) {
    ctx.strokeStyle = GRID;
    ctx.beginPath(); ctx.moveTo(b.x, Y(f)); ctx.lineTo(b.x + b.w, Y(f)); ctx.stroke();
    ctx.fillText(`${Math.round(f * 100)}%`, b.x - 6, Y(f));
  }

  const n = Math.max(2, Math.floor(times.length * progress));
  const stack = new Array(n).fill(0);
  for (const layer of layers) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = X(times[i]);
      const y = Y(stack[i] + layer.values[i]);
      if (i === 0) ctx.moveTo(x, Y(stack[i])); else ctx.lineTo(x, y);
    }
    for (let i = n - 1; i >= 0; i--) {
      ctx.lineTo(X(times[i]), Y(stack[i]));
    }
    ctx.closePath();
    ctx.fillStyle = layer.color;
    ctx.fill();
    for (let i = 0; i < n; i++) stack[i] += layer.values[i];
  }

  /* a 100%-one-class run used to be a bare rectangle: give the stack a top edge and
     name the dominant class inside it. */
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const y = Y(stack[i]);
    if (i === 0) ctx.moveTo(X(times[i]), y); else ctx.lineTo(X(times[i]), y);
  }
  ctx.strokeStyle = 'rgba(15,20,25,.30)';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (layers.length) {
    const at = n - 1;
    let below = 0;
    let best = null;
    for (const layer of layers) {
      const v = layer.values[at] || 0;
      if (!best || v > best.v) best = { layer, v, below };
      below += v;
    }
    if (best && best.v > 0.08) {
      const yc = Y(best.below + best.v / 2);
      const xc = X(times[Math.floor(at * 0.55)]);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = best.layer.ink || 'rgba(255,255,255,.92)';
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`${Math.round(best.v * 100)}%`, xc, yc);
    }
  }

  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = MUTED;
  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  const days = Math.round(xMax / 24);
  for (let d = 0; d <= days; d += days > 10 ? 2 : 1) ctx.fillText(`d${d}`, X(d * 24), b.y + b.h + 7);
  return { b, X };
}

export function drawHistogram(canvas, opts) {
  const { ctx, w, h } = fitCanvas(canvas);
  const b = box(w, h, { l: 34, r: 12, t: 14, b: 34 });
  ctx.clearRect(0, 0, w, h);
  const { bins, highlightFold } = opts;
  const n = bins.length;
  const bw = b.w / n;

  /* the vertical axis is the share of the actively growing population, 0-100%: a
     genotype at 1% and one at 100% must not draw the same height */
  ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (const f of [0, 0.25, 0.5, 0.75, 1]) {
    ctx.strokeStyle = GRID;
    ctx.beginPath(); ctx.moveTo(b.x, b.y + b.h - f * b.h); ctx.lineTo(b.x + b.w, b.y + b.h - f * b.h); ctx.stroke();
    ctx.fillStyle = MUTED;
    ctx.fillText(`${Math.round(f * 100)}%`, b.x - 5, b.y + b.h - f * b.h);
  }

  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (let i = 0; i < n; i++) {
    const bin = bins[i];
    const x = b.x + i * bw;
    const bh = Math.max(0, Math.min(1, bin.weight)) * b.h;
    const y = b.y + b.h - bh;
    const fold = bin.fold;
    /* one rule for resistance everywhere in the app: an eightfold MIC increase or more */
    const color = bin.weight <= 0.0005 ? '#dcd8cd' : fold >= 8 ? '#c25a25' : '#2f7e72';
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, y, Math.max(2, bw - 4), bh);
    ctx.fillStyle = MUTED;
    ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(fold >= 1 ? `${fold}×` : `1/${(1 / fold).toFixed(0)}`, x + bw / 2, b.y + b.h + 6);
  }
  ctx.strokeStyle = FAINT;
  ctx.beginPath(); ctx.moveTo(b.x, b.y + b.h); ctx.lineTo(b.x + b.w, b.y + b.h); ctx.stroke();

  if (highlightFold) {
    const idx = bins.findIndex((d) => Math.abs(Math.pow(2, d.log2) - highlightFold) / highlightFold < 0.4);
    if (idx >= 0) {
      const x = b.x + idx * bw + bw / 2;
      ctx.strokeStyle = INK;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, b.y); ctx.lineTo(x, b.y + b.h); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

export function drawMechanisms(canvas, opts) {
  const { ctx, w, h } = fitCanvas(canvas);
  const b = box(w, h, { l: 34, r: 12, t: 12, b: 26 });
  ctx.clearRect(0, 0, w, h);
  const { times, series, progress = 1 } = opts;
  const xMax = times[times.length - 1];
  const X = (t) => b.x + (t / xMax) * b.w;
  const Y = (f) => b.y + b.h - f * b.h;

  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = MUTED;
  for (const f of [0, 0.5, 1]) {
    ctx.strokeStyle = GRID;
    ctx.beginPath(); ctx.moveTo(b.x, Y(f)); ctx.lineTo(b.x + b.w, Y(f)); ctx.stroke();
    ctx.fillText(`${Math.round(f * 100)}%`, b.x - 6, Y(f));
  }

  const n = Math.max(2, Math.floor(times.length * progress));
  for (const s of series) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = X(times[i]);
      const y = Y(s.values[i]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 1.7;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = MUTED;
  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  const days = Math.round(xMax / 24);
  for (let d = 0; d <= days; d += days > 10 ? 2 : 1) ctx.fillText(`d${d}`, X(d * 24), b.y + b.h + 7);
}

function sup(n) {
  const map = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  return String(n).split('').map((c) => map[c] || c).join('');
}

export { fmtNum, niceTicks, INK, MUTED, GRID, FAINT };
