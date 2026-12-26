/**
 * The dive: one continuous gesture from a blister pack, into the dish the drug
 * makes, and down to a single bacterium.
 *
 * The pack is also the control panel. Rows are days, columns are doses, so the
 * regimen is read off the object: which blisters are empty is adherence, and where
 * the empties stop is how long the course lasted.
 */

const ROWS = 5;   // days
const COLS = 3;   // doses per day
const TOTAL = ROWS * COLS;

const DAY_NAMES = ['d1', 'd2', 'd3', 'd4', 'd5'];
const DOSE_NAMES = ['morning', 'afternoon', 'night'];

export function createDive(opts = {}) {
  const svg = document.getElementById('pack');
  const countEl = document.getElementById('packCount');
  const derivedEl = document.getElementById('packDerived');
  const section = document.querySelector('.dive');
  const stages = [...section.querySelectorAll('.dive-stage')];
  const labelEl = document.getElementById('diveLabel');
  const unitEl = document.getElementById('diveUnit');
  const rail = document.getElementById('diveRail');

  // start three days into a course, one dose missed: the state almost everyone is in
  const taken = new Array(TOTAL).fill(false);
  /* how many doses this regimen actually schedules: the foil always has fifteen slots,
     but a once-daily course fills only one of them per day */
  let scheduledSlots = TOTAL;
  [0, 1, 2, 3, 4, 5, 6, 8].forEach((i) => { taken[i] = true; });

  const PAD_X = 150;
  const PAD_Y = 150;
  const DX = 132;
  const DY = 50;

  function blisterPos(i) {
    const row = Math.floor(i / COLS);
    const col = i % COLS;
    return { x: PAD_X + col * DX, y: PAD_Y + row * DY };
  }

  function buildPack() {
    const parts = [];
    parts.push(`<defs>
      <linearGradient id="card" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fdfdfb"/><stop offset="0.45" stop-color="#efece5"/>
        <stop offset="0.72" stop-color="#fbfaf6"/><stop offset="1" stop-color="#e2ded4"/>
      </linearGradient>
      <radialGradient id="dome2" cx="38%" cy="30%" r="72%">
        <stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#f3f1eb"/>
        <stop offset="1" stop-color="#d9d5cb"/>
      </radialGradient>
      <radialGradient id="hole" cx="50%" cy="45%" r="60%">
        <stop offset="0" stop-color="#b9b4a7"/><stop offset="0.7" stop-color="#cfcabd"/>
        <stop offset="1" stop-color="#e6e2d8"/>
      </radialGradient>
      <linearGradient id="cap" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#2f7e72"/><stop offset="0.5" stop-color="#3f9a8b"/>
        <stop offset="0.51" stop-color="#e8e4da"/><stop offset="1" stop-color="#d6d1c6"/>
      </linearGradient>
    </defs>`);
    parts.push(`<g transform="rotate(-2.5 280 210)">
      <rect x="34" y="34" width="492" height="380" rx="22" fill="url(#card)" stroke="#d3cec2" stroke-width="1.6"/>
      <rect x="50" y="50" width="460" height="348" rx="16" fill="none" stroke="#dfdbd1" stroke-dasharray="5 5"/>
      <text x="62" y="76" class="pack-name">AMOXICILLIN 500 mg</text>
      <text x="62" y="92" class="pack-sub">ONE CAPSULE THREE TIMES A DAY · FIVE DAYS</text>
      <text x="498" y="76" class="pack-stamp" text-anchor="end">EXP 09/2027</text>
      <text x="498" y="92" class="pack-stamp" text-anchor="end">LOT 4471-B</text>
    </g>`);

    for (let r = 0; r < ROWS; r++) {
      parts.push(`<text x="${PAD_X - 52}" y="${PAD_Y + r * DY + 4}" class="pack-day">${DAY_NAMES[r]}</text>`);
    }
    for (let c = 0; c < COLS; c++) {
      parts.push(`<text x="${PAD_X + c * DX}" y="${PAD_Y - 42}" class="pack-dose" text-anchor="middle">${DOSE_NAMES[c]}</text>`);
    }

    for (let i = 0; i < TOTAL; i++) {
      const { x, y } = blisterPos(i);
      const isTaken = taken[i];
      parts.push(`<g class="blister ${isTaken ? 'is-taken' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="${DAY_NAMES[Math.floor(i / COLS)]} ${DOSE_NAMES[i % COLS]} ${isTaken ? 'taken' : 'still in the pack'}">
        <rect class="blister-hit" x="${x - DX / 2}" y="${y - DY / 2}" width="${DX}" height="${DY - 1}" fill="transparent" stroke="none"/>
        <circle cx="${x}" cy="${y}" r="30" fill="url(#dome2)" stroke="#cbc6ba" stroke-width="1.4"/>
        ${isTaken
          ? `<circle cx="${x}" cy="${y}" r="20" fill="url(#hole)"/>
             <path d="M${x - 20} ${y - 6} l7 -9 l9 6 l8 -8 l9 8" fill="none" stroke="#b9b4a7" stroke-width="1.4"/>`
          : `<g transform="translate(${x} ${y}) rotate(-18)">
               <rect x="-17" y="-8" width="34" height="16" rx="8" fill="url(#cap)" stroke="#c9c4b8" stroke-width=".8"/>
               <rect x="-14" y="-6" width="10" height="4" rx="2" fill="#ffffff" opacity=".45"/>
             </g>`}
      </g>`);
    }
    svg.innerHTML = parts.join('');

    /* one delegated handler on the svg, not one per blister: buildPack() replaces every
       blister on each press, so per-element listeners could fire twice for one tap and
       lose a press. A press is exactly one toggle. */
    if (!svg.dataset.wired) {
      svg.dataset.wired = '1';
      /* a press is read on pointerdown: the click event needs a stable node under the
         pointer, and the press rebuilds the pack, so four fast clicks used to land as two
         doses. pointerdown fires before the rebuild, once per press. */
      svg.addEventListener('pointerdown', (e) => {
        /* always by nearest centre, never by whichever element the point landed on: the
           domes are 35 px tall on a 29 px row pitch, so the row below's dome sits over the
           top of the row above's cell, and hit-testing by element made the tolerance
           extend downward but not upward. Nearest centre is symmetric by construction. */
        let el = null;
        {
          /* A press that falls between two blisters resolves to the nearest centre rather
             than to nothing. On a 23 px row pitch the drawn target is 23 px tall and a
             44 px rect would overlap its neighbours, which is what makes the wrong pill
             take the press; the nearest centre gives every point inside the pack one
             answer, the same one a finger aimed at a pill expects, and leaves a press
             well outside the pack doing nothing. */
          let best = null;
          let bestD = Infinity;
          for (const g of svg.querySelectorAll('.blister')) {
            const b = g.getBoundingClientRect();
            const d = Math.hypot(e.clientX - (b.left + b.width / 2), e.clientY - (b.top + b.height / 2));
            if (d < bestD) { bestD = d; best = g; }
          }
          if (!best || bestD > 26) return;
          el = best;
        }
        e.preventDefault();
        toggleBlister(Number(el.dataset.i), el);
      });
      svg.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const el = e.target.closest && e.target.closest('.blister');
        if (!el) return;
        e.preventDefault();
        toggleBlister(Number(el.dataset.i), el);
      });
    }
  }

  function toggleBlister(i, el) {
    if (!Number.isInteger(i) || i < 0 || i >= TOTAL) return;
    taken[i] = !taken[i];
    if (el) anchorAt(el);
    buildPack();
    updateReadout();
    /* the pack is rebuilt on every press, which used to drop focus: put it back on the
       blister that was just pressed so keyboard and screen-reader users keep their place */
    const again = svg.querySelector(`.blister[data-i="${i}"]`);
    if (again) again.focus({ preventScroll: true });
  }

  function regimen() {
    const lastTaken = taken.lastIndexOf(true);
    const popped = taken.filter(Boolean).length;
    /* the course length is what was prescribed, not how long you lasted: adherence is
       the share of the fifteen prescribed doses you actually took. */
    const due = lastTaken < 0 ? 0 : (Math.floor(lastTaken / COLS) + 1) * COLS;
    return { days: ROWS, adherence: popped / TOTAL, popped, due, taken: taken.slice() };
  }

  function updateReadout() {
    const left = TOTAL - taken.filter(Boolean).length;
    const r = regimen();
    const slots = Math.min(TOTAL, scheduledSlots);
    countEl.textContent = `${left} of ${TOTAL} left`;
    /* one denominator, not two: the fraction and the percentage count the same doses,
       and that is the number the model was given, not the fifteen slots on the foil */
    derivedEl.textContent = r.popped > 0
      ? `${r.days} days · ${r.popped} of ${slots} doses taken · ${Math.round((r.popped / slots) * 100)}%`
      : `${r.days} days · none taken`;
  }

  /* the point the zoom grows out of: the blister that was just pressed, in viewport
     coordinates, so the hole expands into the plate instead of the hero scaling about
     its own centre. */
  let lastPress = -1;

  function anchorAt(el) {
    const r = el.getBoundingClientRect();
    const sr = section.getBoundingClientRect();
    const x = r.left + r.width / 2 - sr.left;
    const y = r.top + r.height / 2 - sr.top;
    stages.forEach((st) => { st.style.transformOrigin = `${x.toFixed(0)}px ${y.toFixed(0)}px`; });
  }

  /* scroll: one continuous zoom through the three levels ------------------ */

  /* the ladder: where you are in the descent and what the unit is at this stop. Without
     it a four-level zoom reads as a scroll; with it, it reads as a microscope. */
  stages.forEach((s, i) => {
    const b = document.createElement('button');
    /* the button's own text is its name: a label that repeats it in a different case is
       what axe reports as a label-content-name mismatch, and a duplicated name is a trap
       to maintain. The visible text is already the whole name. */
    b.innerHTML = `<span class="rail-dot"></span><span class="rail-meta"><span class="rail-name">${s.dataset.label}</span><span class="rail-unit">${s.dataset.unit}</span></span>`;
    b.addEventListener('click', () => {
      const top = section.offsetTop + (i / (stages.length - 1)) * (section.offsetHeight - window.innerHeight);
      window.scrollTo({ top, behavior: 'smooth' });
    });
    rail.appendChild(b);
  });

  let lastIdx = -1;

  const REDUCE = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false;

  function frame() {
    const vh = window.innerHeight;
    const top = section.offsetTop;
    const span = Math.max(1, section.offsetHeight - vh);
    const p = Math.min(1, Math.max(0, (window.scrollY - top) / span));
    /* the last level used to need p to reach exactly 1, so the cell was never on screen
       for a scrollable span. The mapping reaches the final stage at about 0.87 and holds
       it to the end: pack, plate, colony, cell each get a stretch of their own. */
    const s = Math.min(stages.length - 1, p * (stages.length - 1 + 0.45));

    /* Only one level is legible at a time: each stage holds across its own span and the
       handover happens in the first 30% of the next. The old curve had two stages at
       40% opacity mid-dive, which read as a cross-dissolve rather than a zoom. */
    const k = Math.min(stages.length - 1, Math.floor(s));
    const t = Math.min(1, Math.max(0, s - k));
    const XFADE = 0.22;
    /* A handover is a cut, not a dissolve: the outgoing level drops to zero across the
       first half of the gap and the incoming one only starts once it is gone, so two
       layers of text are never legible at the same time. */
    const h = Math.min(1, Math.max(0, (t - (1 - XFADE)) / XFADE));
    const handover = h;
    /* the descent starts at the blister the reader pressed, not at a fixed point */
    if (lastPress >= 0 && s < 1.2) {
      const bl = section.querySelector(`.blister[data-i="${lastPress}"]`);
      if (bl) anchorAt(bl);
    }
    stages.forEach((el, i) => {
      const d = s - i;
      let opacity = 0;
      /* a floor early in the handover so the screen is never empty, released to zero by
         the time the incoming level is fully in: no resting ghost either */
      /* A handover is a cut, not a dissolve. The old ramps overlapped: the outgoing sat
         at 0.25 while the incoming was at 0.49, so the reader was told they were on the
         plate while looking at a half-transparent plate with the pack ghosted through it.
         The outgoing now holds at full until the cut and is gone at it, and the incoming
         arrives at full at the same instant: exactly one stage is ever above 0.15, and
         there is no moment where both are at zero. */
      if (i === k) opacity = h < 0.5 ? 1 : 0;
      else if (i === k + 1) opacity = h >= 0.5 ? 1 : 0;
      /* a stage at zero opacity is not on screen, so nothing about it is worth writing:
         the transform, the caption opacities and the z-index were being set on every
         scroll frame for stages nobody could see */
      if (opacity <= 0.001) {
        if (el.style.opacity !== '0') { el.style.opacity = '0'; el.style.zIndex = '0'; }
        return;
      }
      /* the deepest levels are already drawn at full frame, so they must not grow past
         it: past ~1.35 the dish and the cell simply overflow the viewport */
      const cap = i >= stages.length - 1 ? 0.35 : 0.9;
      /* the plate level is where Run lands, so it is pinned whole and centred across its
         plateau: a zoomed plate grew out of the frame and Run landed on empty black */
      const isPlate = i === 1;
      if (isPlate) el.style.transformOrigin = '50% 50%';
      let scale = REDUCE ? 1 : (i <= k + 1 ? Math.pow(2, Math.max(-0.9, Math.min(cap, d * 1.05))) : 1);
      if (isPlate && p >= 0.38 && p <= 0.62) scale = 1;
      /* the colony rung went to 1.65, which put its canvas 219 px off the left edge and
         sliced the spheres with the viewport. The zoom stops at 1.15, and the stage card
         crops whatever is left inside itself instead of off the frame. */
      scale = Math.min(scale, 1.15);
      el.style.transform = `scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
      /* text must not zoom: the copy fades out as soon as its level starts to grow, so a
         headline is never seen at 1.7x and clipped at the frame edge. */
      const copyFade = Math.max(0, 1 - Math.max(0, d) / 0.22);
      el.querySelectorAll('.hero-copy, .dive-caption, .plate-receipt').forEach((c) => {
        /* a caption on a 3D level is held at partial opacity: fading it to zero left the
           right half of the frame empty for most of the level's scroll */
        /* the receipt is the result, not caption: it never fades below full strength */
        const floor = c.classList.contains('plate-receipt') ? 1 : ((i >= 1 && c.classList.contains('dive-caption')) ? 0.55 : 0);
        c.style.opacity = Math.max(floor, copyFade).toFixed(3);
      });
      el.style.zIndex = String(20 - Math.round(Math.abs(d) * 3));
    });

    /* the label follows the stage with the most opacity, not the floor of s: at p 0.87 the
       cell was already on screen while the rail still read "One colony" */
    let idx = k;
    let bestOp = -1;
    stages.forEach((el, i) => {
      const op = parseFloat(el.style.opacity || '0');
      if (op > bestOp) { bestOp = op; idx = i; }
    });
    /* a handover moment where every stage is at zero left no rung lit at all: the lit rung
       is now exhaustive over progress, falling back to the stage the progress itself names
       whenever the opacity race is a dead heat at nothing */
    if (bestOp <= 0.02) idx = Math.max(0, Math.min(stages.length - 1, k));
    if (idx !== lastIdx) {
      lastIdx = idx;
      const st = stages[idx];
      if (st) {
        labelEl.textContent = st.dataset.label;
        unitEl.textContent = st.dataset.unit;
        [...rail.children].forEach((b, i2) => b.classList.toggle('on', i2 === idx));
        /* on the pack the caption band already names the object and gives its scale, so the
           ladder stays out of the way until there is a descent to navigate */
        rail.classList.toggle('is-idle', idx === 0);
      }
    }

    // the dish fills as you dive through it
    if (opts.dish) {
      const dishProgress = Math.min(1, Math.max(0, s - 0.55));
      const frames = opts.dish.frameCount;
      if (frames) opts.dish.setFrame(Math.round(dishProgress * (frames - 1)));
    }

    requestAnimationFrame(frame);
  }

  buildPack();
  updateReadout();
  requestAnimationFrame(frame);

  const runBtn = document.getElementById('packRun');
  if (runBtn) {
    /* The hero's second button used to run whatever the pack happened to be, and the pack
       opens eight of fifteen down, which lands on "The drug never got ahead of the growth"
       with nothing dead and nothing resistant: the least interesting answer the model has,
       as the first thing a visitor clicks. It now loads the course that tells the story and
       runs it, and it says so on the button. */
    let ranGaps = false;
    runBtn.addEventListener('click', () => {
      if (!ranGaps) {
        ranGaps = true;
        if (opts.onGaps) opts.onGaps();
        else if (opts.onRun) opts.onRun(regimen());
        const span0 = Math.max(1, section.offsetHeight - window.innerHeight);
        const plateAt0 = section.offsetTop + span0 * 0.5;
        if (window.scrollY < plateAt0 - 40) window.scrollTo({ top: plateAt0, behavior: 'smooth' });
        runBtn.textContent = 'Open the lab';
        return;
      }
      const r = regimen();
      if (opts.onRun) opts.onRun(r);
      /* walk the dive: land on the plate level first, and only offer the lab from there */
      const span = Math.max(1, section.offsetHeight - window.innerHeight);
      const plateAt = section.offsetTop + span * 0.5;
      if (window.scrollY < plateAt - 40) {
        window.scrollTo({ top: plateAt, behavior: 'smooth' });
        runBtn.textContent = 'Open the lab';
        return;
      }
      document.getElementById('lab').scrollIntoView({ behavior: 'smooth', block: 'start' });
      runBtn.textContent = 'Run the gaps course';
    });
  }

  /* the pack has to show the doses the model actually gave, not a pattern of its own:
     setTaken() stamps the run's own schedule onto the foil, so the blisters and the
     curve can never describe two different courses. */
  function setTaken(times, prescribed) {
    for (let i = 0; i < TOTAL; i++) taken[i] = false;
    for (const t of times) {
      const day = Math.floor(t / 24);
      const col = Math.min(COLS - 1, Math.round((t % 24) / (24 / COLS)));
      const i = day * COLS + col;
      if (i >= 0 && i < TOTAL) taken[i] = true;
    }
    scheduledSlots = Math.max(1, prescribed || times.length);
    buildPack();
    updateReadout();
  }

  /* a preset is a state of the pack, not a separate control surface: when one is
     applied, the blisters move to match it so the object never disagrees with the run. */
  function setRegimen(days, adherence) {
    const d = Math.max(1, Math.min(ROWS, Math.round(days)));
    const due = d * COLS;
    const want = Math.max(0, Math.min(due, Math.round(due * Math.max(0, Math.min(1, adherence)))));
    for (let i = 0; i < TOTAL; i++) taken[i] = false;
    if (want >= due) {
      for (let i = 0; i < due; i++) taken[i] = true;
    } else {
      /* spread the missed doses through the days taken rather than emptying the tail:
         a scattered pattern is the case the page is arguing about */
      const step = due / want;
      for (let n = 0; n < want; n++) taken[Math.min(due - 1, Math.round(n * step))] = true;
    }
    buildPack();
    updateReadout();
  }

  return { regimen, taken, setRegimen, setTaken };
}
