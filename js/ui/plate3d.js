/**
 * The plate as a solid object: an agar slab with thickness, sitting on a floor, lit
 * from one side, with the colonies standing on it as columns of agar-lit geometry.
 *
 * Everything here is plain canvas 2D through the small perspective camera in
 * scene3d.js: no library, no model files, no network. Each column is a box; the boxes
 * are sorted back to front and shaded by face, by a single key light, and by how much
 * their neighbours stand up around them (contact shadow). The plate can be flat, or a
 * staircase of six drug concentrations, which is the same object the dive lands on.
 */

const CLASS_COLORS = [
  [47, 126, 114],
  [217, 164, 65],
  [194, 90, 37],
  [168, 50, 31]
];
const DRUG = [29, 111, 165];

/* one key light, high and to the left: -x, +y, +z */
const LIGHT = (() => {
  const v = [-0.46, 0.80, 0.38];
  const n = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / n, v[1] / n, v[2] / n];
})();

/* how much of the key light each face catches. The top is the reference. */
const FACE_LIGHT = { top: 1.0, right: 0.80, front: 0.66, left: 0.58, back: 0.50, bottom: 0.30 };

const FACE_ORDER = ['top', 'right', 'front', 'left', 'back', 'bottom'];

function mix(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
}

/* The plate asks for a colour string per cell per frame, and each one was built with
   template concatenation and three Math.round calls: on the lab plate that is a few
   thousand throwaway strings a frame, which is most of what the collector was sweeping.
   The rounded channels are the cache key, so the string produced is byte-for-byte the one
   this function produced before; a repeated colour costs a map lookup, not an allocation. */
const RGB_CACHE = new Map();
const rgb = (c) => {
  const r = Math.round(c[0]);
  const g = Math.round(c[1]);
  const b = Math.round(c[2]);
  const k = (r << 16) | (g << 8) | b;
  let v = RGB_CACHE.get(k);
  if (v === undefined) {
    v = `rgb(${r},${g},${b})`;
    if (RGB_CACHE.size < 65536) RGB_CACHE.set(k, v);
  }
  return v;
};

function classOfMask(mask) {
  return ((mask & 1) ? 1 : 0) + ((mask & 2) ? 1 : 0) + ((mask & 4) ? 1 : 0);
}

/* distance fades toward the ground colour, so the ground has to be configurable */

export function drawPlate(scene, canvas, cfg = {}) {
  const sim = cfg.sim;
  if (!sim || !sim.frames) return;
  const f = sim.frames[cfg.idx];
  if (!f) return;

  const ctx = canvas.getContext('2d');
  const { w, h } = scene.size;
  const FOG = cfg.fogColor || [250, 248, 243];
  const dark = !!cfg.dark;
  const RULE = dark ? 'rgba(240,238,230,.42)' : 'rgba(24,32,40,.42)';
  const RULETEXT = dark ? 'rgba(246,243,234,.86)' : 'rgba(24,32,40,.82)';
  const ZONETEXT = dark ? 'rgba(246,243,234,.8)' : '#4a525d';

  const W = cfg.W ?? 3.0;
  const D = cfg.D ?? 1.45;
  const stair = !!cfg.stair;
  const terraceH = cfg.terraceH ?? 0.085;
  const colH = cfg.colH ?? 0.72;
  const flat = !!cfg.flat;
  const slabH = cfg.slabH ?? 0.14;
  const floorY = cfg.floorY ?? -0.46;

  const cols = sim.COLS;
  const rows = sim.ROWS;
  const cw = W / cols;
  const ch = D / rows;
  /* The terraces used to rise toward the highest drug, so the silhouette said "more" where
     the data says "less". Height now belongs to the population: an empty band is flat agar
     at the plate plane, and only a band with cells in it is lifted. */
  const zoneTop = (z) => {
    if (!stair) return 0;
    let dens = 0;
    if (sim && sim.frames && sim.frames.length) {
      const f = sim.frames[Math.min(sim.frames.length - 1, cfg.idx ?? 0)];
      const cols = sim.COLS;
      for (let c = 0; c < sim.CELLS; c++) if (sim.cellZone[c] === z) dens = Math.max(dens, f.density[c] || 0);
    }
    return dens > 1e4 ? Math.min(1, (Math.log10(dens) - 4) / 6) * terraceH * 3 : 0;
  };

  /* ── the ground it sits on ─────────────────────────────────────────── */
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, cfg.bgTop ?? '#fdfcf9');
  bg.addColorStop(1, cfg.bgBot ?? '#e9e6df');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  /* a soft pool of light behind the plate, so the slab has somewhere to sit */
  const centre = scene.project([0, 0, 0]);
  /* on a dark ground the pool turns into a white glow that swallows the object */
  if (centre && cfg.pool !== false) {
    const pool = ctx.createRadialGradient(centre.x, centre.y - h * 0.04, 10, centre.x, centre.y, w * 0.62);
    pool.addColorStop(0, 'rgba(255,255,255,.85)');
    pool.addColorStop(0.55, 'rgba(255,255,255,.35)');
    pool.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, w, h);
  }

  /* floor grid: a few receding lines, faint enough to read as depth and not as a grid */
  if (cfg.floorGrid !== false) {
    const gx = 1.1;
    for (let i = -4; i <= 4; i++) {
      scene.line([i * gx, floorY, -D * 1.6], [i * gx, floorY, D * 1.6], 'rgba(24,32,40,.028)', 1);
    }
    for (let i = -3; i <= 3; i++) {
      scene.line([-W * 1.7, floorY, i * gx * 0.62], [W * 1.7, floorY, i * gx * 0.62], 'rgba(24,32,40,.022)', 1);
    }
  }

  /* contact shadow: one soft pool under the plate, pushed away from the key light so
     the slab reads as resting on the ground rather than pasted onto it */
  const sOffX = 0.20;
  const sOffZ = -0.14;
  const sc = scene.project([sOffX, floorY + 0.003, sOffZ]);
  const edge = scene.project([W / 2 + 0.22 + sOffX, floorY + 0.003, sOffZ]);
  if (sc && edge) {
    const R = Math.max(24, Math.abs(edge.x - sc.x) * 1.18);
    const g = ctx.createRadialGradient(sc.x, sc.y, R * 0.08, sc.x, sc.y, R);
    g.addColorStop(0, 'rgba(20,26,32,.20)');
    g.addColorStop(0.5, 'rgba(20,26,32,.10)');
    g.addColorStop(1, 'rgba(20,26,32,0)');
    ctx.save();
    ctx.translate(sc.x, sc.y);
    ctx.scale(1, 0.55);
    ctx.translate(-sc.x, -sc.y);
    ctx.fillStyle = g;
    ctx.fillRect(sc.x - R * 1.25, sc.y - R * 1.1, R * 2.5, R * 2.2);
    ctx.restore();
  }

  /* ── geometry ──────────────────────────────────────────────────────── */
  /* Two queues, not one. The plate is a solid the colonies stand on, and a painter's
     algorithm cannot order a 200x100 px agar face against 1500 small boxes by a single
     centroid: whichever way the middle of that quad fell, its far half was painted over
     colonies nearer the camera, which is the cream z-fighting on the lawn edge. So the
     ground is its own layer: every agar face and every terrace riser is drawn first,
     sorted among itself, and the colonies are drawn on top of it, sorted among themselves.
     Nothing that stands on the agar can be behind it, and the agar can never climb over
     what it carries. */
  const ground = [];
  const quads = [];
  const project = scene.project;

  function pushBox(x0, x1, y0, y1, z0, z1, base, opts2 = {}) {
    const p = [
      project([x0, y0, z0]), project([x1, y0, z0]), project([x1, y0, z1]), project([x0, y0, z1]),
      project([x0, y1, z0]), project([x1, y1, z0]), project([x1, y1, z1]), project([x0, y1, z1])
    ];
    if (p.some((q) => !q)) return;
    const top = [4, 5, 6, 7];
    const bottom = [0, 1, 2, 3];
    const front = [3, 2, 6, 7];
    const back = [0, 1, 5, 4];
    const right = [1, 2, 6, 5];
    const left = [0, 3, 7, 4];
    const faces = { top, bottom, front, back, right, left };
    const into = opts2.ground ? ground : quads;
    for (const name of FACE_ORDER) {
      if (opts2.skip && opts2.skip.includes(name)) continue;
      const idxs = faces[name];
      const pts = [p[idxs[0]], p[idxs[1]], p[idxs[2]], p[idxs[3]]];
      const depth = (pts[0].z + pts[1].z + pts[2].z + pts[3].z) / 4;
      into.push({
        pts,
        depth,
        fill: rgb(mix([0, 0, 0], base, FACE_LIGHT[name] * (opts2.light ?? 1)))
      });
    }
  }

  /* the agar: one box per drug band, so the staircase is a stepped prism.
     The walls between two neighbouring bands are interior: they are coincident quads with
     no outside face, and drawing them put a grey riser across the slab wherever the draw
     order happened to land them on top of the agar. Only the two end walls are drawn, and
     a step between bands gets one real riser quad of its own. */
  const agarOf = (z) => mix([238, 234, 222], DRUG, Math.min(0.34, 0.070 * z));
  for (let z = 0; z < sim.ZONES.length; z++) {
    const x0 = -W / 2 + (z / sim.ZONES.length) * W;
    const x1 = -W / 2 + ((z + 1) / sim.ZONES.length) * W;
    const top = zoneTop(z);
    /* the wash is strongest where the drug is: the agar itself carries the gradient */
    const skip = ['bottom'];
    if (z > 0) skip.push('left');
    if (z < sim.ZONES.length - 1) skip.push('right');
    pushBox(x0, x1, -slabH, top, -D / 2, D / 2, agarOf(z), { skip, ground: true });
  }

  /* the riser of each step: a vertical quad on the boundary, from the lower band's top to
     the higher one's, lit as the side of the band that owns the drop */
  for (let z = 1; z < sim.ZONES.length; z++) {
    const xb = -W / 2 + (z / sim.ZONES.length) * W;
    const hL = zoneTop(z - 1);
    const hR = zoneTop(z);
    if (Math.abs(hL - hR) < 1e-4) continue;
    const lo = Math.min(hL, hR);
    const hi = Math.max(hL, hR);
    const owner = hL > hR ? z - 1 : z;
    const face = hL > hR ? FACE_LIGHT.right : FACE_LIGHT.left;
    const pts = [
      project([xb, lo, -D / 2]), project([xb, lo, D / 2]),
      project([xb, hi, D / 2]), project([xb, hi, -D / 2])
    ];
    if (pts.some((q) => !q)) continue;
    const d = (pts[0].z + pts[1].z + pts[2].z + pts[3].z) / 4;
    /* the riser is part of the ground: a colony standing on the lower band can be in front
       of it, and a colony standing on the higher band can be behind it, but the riser
       itself is never in front of the surface it is the edge of. Left in the colony queue
       it painted a grey triangle through the lawn wherever the sort put it late. */
    ground.push({ pts, depth: d, fill: rgb(mix([0, 0, 0], agarOf(owner), face)) });
  }

  for (let z = 1; z < sim.ZONES.length; z++) {
    const xb = -W / 2 + (z / sim.ZONES.length) * W;
    scene.line([xb, zoneTop(z) + 0.002, -D / 2], [xb, zoneTop(z) + 0.002, D / 2],
      'rgba(29,111,165,.20)', 1);
  }

  /* the colonies */
  const maxH = flat ? 0.014 : colH;
  const hOf = new Float32Array(cols * rows);
  const hNormOf = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const c = y * cols + x;
      const dens = f.density[c] || 0;
      const hNorm = Math.max(0, Math.min(1, (Math.log10(dens + 1) - 2) / 8));
      hNormOf[c] = hNorm;
      hOf[c] = hNorm <= 0.002 ? 0 : (flat ? 0.014 : 0.05 + hNorm * colH);
    }
  }

  const inset = flat ? 0.30 : 0.10;
  const hw = (cw / 2) * (1 - inset);
  const hd = (ch / 2) * (1 - inset);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const c = y * cols + x;
      const hh = hOf[c];
      if (hh <= 0) continue;

      const zone = sim.radial ? sim.cellZone[c] : sim.zoneOf[x];
      const wx = -W / 2 + (x + 0.5) * cw;
      const wz = -D / 2 + (y + 0.5) * ch;
      const base0 = zoneTop(zone);
      const conc = (sim.radial ? sim.cellConc[c] : sim.concOf[x]) || 0;
      const drugT = Math.max(0, Math.min(0.5, conc / (sim.drug.mic0 * 24)));

      /* how boxed in this column is by its neighbours: the contact shadow that makes
         a colony sit on the agar instead of hovering over it */
      let occ = 0;
      let n = 0;
      if (x > 0) { occ += hNormOf[c - 1]; n++; }
      if (x < cols - 1) { occ += hNormOf[c + 1]; n++; }
      if (y > 0) { occ += hNormOf[c - cols]; n++; }
      if (y < rows - 1) { occ += hNormOf[c + cols]; n++; }
      const ao = n ? 1 - 0.26 * (occ / n) : 1;

      /* the key light falls off across the plate: brighter at the light's side */
      const posLight = 1 + 0.13 * ((wx * LIGHT[0] + wz * LIGHT[2]) / 1.6);

      const cls = CLASS_COLORS[classOfMask(f.dominant[c])];
      const tinted = mix(cls, DRUG, drugT * 0.32);
      /* height still carries the number: a taller colony is a denser one */
      const heightLight = 0.62 + 0.38 * hNormOf[c];
      const base = mix([0, 0, 0], tinted, heightLight * ao * posLight);

      pushBox(wx - hw, wx + hw, base0, base0 + hh, wz - hd, wz + hd, base, {
        skip: ['bottom']
      });
    }
  }

  /* ── colonies on the agar ───────────────────────────────────────────────
     A plate is read by its dots, not by its slabs: the staircase alone said "dose" and
     nothing on it said "growth". Flat discs laid on the agar surface and pushed into the
     same quads queue, so they sort with everything else on the plate; denser in the
     low-drug bands and absent from the highest one, where nothing in this model grows.
     The count is a band's share of the plate, so it falls as the drug rises, and it is
     deterministic per band and index, so the discs do not crawl between frames. */
  if (!flat && sim.ZONES.length) {
    const bands = sim.ZONES.length;
    const rnd = (i) => {
      let h = (i * 2654435761) >>> 0;
      h ^= h >>> 15; h = (h * 2246822519) >>> 0; h ^= h >>> 13;
      return (h >>> 0) / 4294967296;
    };
    for (let z = 0; z < bands; z++) {
      /* the two highest bands carry nothing: the 64x band's seven discs sat past the step
         the eye reads as the far terrace, which made the 256x end look colonised when it
         is the one band this model says nothing grows in */
      const n = z >= bands - 2 ? 0 : Math.round(120 * Math.pow(1 - z / bands, 1.6));
      if (n <= 0) continue;
      const bx0 = -W / 2 + (z / bands) * W;
      const bx1 = -W / 2 + ((z + 1) / bands) * W;
      const top = zoneTop(z) + 0.004;
      const zc = Math.min(cols - 1, Math.floor(((z + 0.5) / bands) * cols));
      /* pale teal on pale agar read as speckle at gallery size: the disc keeps its class
         colour closer to the legend's and carries a darker rim, so each one reads as a
         colony rather than as noise on the agar */
      const cls = CLASS_COLORS[classOfMask(f.dominant[zc] || 0)];
      const base = mix(cls, [255, 255, 255], 0.16);
      const edge = mix(cls, [18, 26, 28], 0.55);
      for (let i = 0; i < n; i++) {
        const rx = rnd(z * 977 + i * 31 + 1);
        const rz = rnd(z * 977 + i * 71 + 7);
        const rad = 0.021 + 0.016 * rnd(z * 977 + i * 13 + 3);
        const wx = bx0 + 0.07 + (bx1 - bx0 - 0.14) * rx;
        const wz = -D / 2 + 0.09 + (D - 0.18) * rz;
        const pts = [];
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          const p = project([wx + Math.cos(ang) * rad, top, wz + Math.sin(ang) * rad]);
          if (!p) { pts.length = 0; break; }
          pts.push(p);
        }
        if (pts.length < 8) continue;
        const depth = pts.reduce((s, p) => s + p.z, 0) / pts.length - 0.02;
        quads.push({ pts, depth, fill: rgb(base), stroke: rgb(edge), strokeWidth: 0.9 });
      }
    }
  }

  /* depth of field, faked honestly: far geometry loses contrast toward the ground
     colour instead of being blurred, which would cost a full-canvas filter per frame */
  if (cfg.fog !== false) {
    const near = 3.0;
    const far = 5.6;
    for (const q of ground.concat(quads)) {
      const t = Math.max(0, Math.min(0.42, (q.depth - near) / (far - near) * 0.42));
      if (t <= 0.001) continue;
      const m = q.fill.match(/rgb\((\d+),(\d+),(\d+)\)/);
      if (!m) continue;
      const c2 = mix([+m[1], +m[2], +m[3]], FOG, t);
      q.fill = rgb(c2);
    }
  }

  /* the ground first, then what stands on it */
  ground.sort((a, b) => b.depth - a.depth);
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of ground) {
    ctx.beginPath();
    ctx.moveTo(q.pts[0].x, q.pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(q.pts[i].x, q.pts[i].y);
    ctx.closePath();
    ctx.fillStyle = q.fill;
    ctx.fill();
    ctx.strokeStyle = q.fill;
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
  for (const q of quads) {
    ctx.beginPath();
    ctx.moveTo(q.pts[0].x, q.pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(q.pts[i].x, q.pts[i].y);
    ctx.closePath();
    ctx.fillStyle = q.fill;
    ctx.fill();
    /* a hairline on the same colour closes the seams painter's algorithm leaves
       between neighbouring boxes */
    ctx.strokeStyle = q.fill;
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }

  /* ── scale bar ─────────────────────────────────────────────────────── */
  if (cfg.scaleBar !== false) {
    const ppu = scene.pixelsPerUnit;
    const mmPerUnit = cfg.mmPerUnit ?? 30;      // a 90 mm plate across 3 world units
    const pxPerMm = ppu / mmPerUnit;
    const choices = [1, 2, 5, 10, 20, 50];
    let mm = choices[0];
    for (const c of choices) {
      if (c * pxPerMm >= 54 && c * pxPerMm <= 150) { mm = c; break; }
      mm = c;
    }
    const len = mm * pxPerMm;
    /* bottom right: the cell readout opens over the bottom left */
    const x0 = w - len - 22;
    const y0 = h - 22;
    ctx.save();
    ctx.strokeStyle = RULE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0 - 4); ctx.lineTo(x0, y0 + 4);
    ctx.moveTo(x0, y0); ctx.lineTo(x0 + len, y0);
    ctx.moveTo(x0 + len, y0 - 4); ctx.lineTo(x0 + len, y0 + 4);
    ctx.stroke();
    ctx.fillStyle = RULETEXT;
    ctx.font = '10px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${mm} mm`, x0 + len, y0 - 7);
    ctx.restore();
  }

  /* ── labels ────────────────────────────────────────────────────────── */
  if (cfg.showZoneLabels !== false) {
    const zs = sim.ZONES;
    const cw2 = canvas.width, ch2 = canvas.height;
    for (let z = 0; z < zs.length; z++) {
      const xMid = -W / 2 + ((z + 0.5) / zs.length) * W;
      const yTop = zoneTop(z);
      /* the six multiples are the plate's argument, so they are drawn on the near edge in
         clear space, clamped into the frame so the end bands cannot fall off it, in light
         ink with the halo behind them: on the agar they were 9px grey and half buried */
      scene.line([xMid, yTop, D / 2], [xMid, yTop, D / 2 + 0.10], 'rgba(246,243,234,.45)', 1.3);
      const p = scene.project([xMid, yTop, D / 2 + 0.13]);
      if (!p) continue;
      const x = Math.min(cw2 - 24, Math.max(24, p.x));
      const y = Math.min(ch2 - 8, p.y + 20);
      ctx.save();
      ctx.font = '600 13px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = 'rgba(10,15,20,.9)';
      ctx.strokeText(`${zs[z]}×`, x, y);
      ctx.fillStyle = '#f6f3ea';
      ctx.fillText(`${zs[z]}×`, x, y);
      ctx.restore();
    }
    /* no axis title: the zone ticks (1x, 4x, 16x ...) are the axis, and a title under
       a plate at this angle lands on a riser label whatever row it is put on */
  }
}
