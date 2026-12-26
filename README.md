# Breakpoint

![Breakpoint](assets/poster.png)

**An antibiotic resistance evolution lab.** Set a course — drug, dose, interval, duration,
adherence, one drug or two — and watch a bacterial population evolve against it. Every
panel is the same run seen from a different angle: viable cells, drug on board, who is
winning, how far the MIC has drifted, and the whole thing again as a rotatable 3D surface.

Static site. No build step, no server, no CDN, no analytics. Open the folder and it runs.

`Scientific accuracy` · `Pharmacokinetics` · `Population genetics` · `Data visualisation`

---

## Demo

- **Live:** https://garvitofficial.github.io/breakpoint/
- **Video:** [assets/demo.mp4](assets/demo.mp4)
- **Poster:** [assets/poster.png](assets/poster.png)

![The lab](assets/screenshots/lab.png)

![The resistance wave](assets/screenshots/wave.png)

---

## What it does

You choose a regimen. The page solves it in front of you.

| Panel | What it shows |
| --- | --- |
| **Population** | Viable bacteria per mL on a log scale, split into actively growing cells and the dormant reservoir that survives a bactericidal drug. |
| **Drug on board** | Free plasma concentration from a one-compartment model with first-order absorption, against the wild-type MIC and the mutant prevention concentration. The shaded band is the mutant selection window. |
| **Who is winning** | The living population split by resistance class: wild type, one mechanism, two, three. |
| **The dish** | One dot per cell, resampled from the model as the run plays. |
| **MIC distribution** | How far the population has drifted from the wild-type MIC, in doublings. |
| **Mechanisms** | Share of the population carrying each mechanism. Plasmids arrive by conjugation, not by mutation. |
| **Treatment landscape** | The same drug solved at every dose and interval, coloured by outcome. The dark band is the selection window, measured by the model rather than asserted. |
| **Gradient plate** | A rectangular plate with the drug stepping up from 0 to 256× MIC. The population climbs until the mutations run out. Click to seed a resistant colony anywhere and watch it stall or spread. |
| **Resistance wave (3D)** | The MIC distribution over time as a surface you can orbit. A susceptible infection is one ridge that collapses; under the wrong exposure the ridge walks right. |

Six presets ship with it: a standard course, missed doses, a half dose, a course stopped
early, a two-drug combination at a dose that fails alone, and a beta-lactam against a
plasmid-carrying strain.

The gradient plate is a second, spatial model: the same genotypes, MIC multipliers, fitness
costs and mutation rate, solved on a 42 × 20 grid with a static staircase of antibiotic across
it. It is presented as its own model with its own limits, not as part of the validated in-host
engine.

## Why it matters

Bacterial antimicrobial resistance was associated with 4.95 million deaths in 2019 and
attributable for 1.27 million of them ([GBD 2019 AMR Collaborators, *The Lancet*, 2022](https://www.thelancet.com/article/S0140673621027240/fulltext)).
The World Health Organization lists it among the ten threats to global health.

Most explanations of resistance stop at "bacteria mutate". The part that decides whether a
patient is cured or trained is arithmetic: how much drug is present, for how long, and what
that does to the relative growth rates of cells that differ by one mutation. This model
makes that arithmetic visible and playable.

## The model

Eight genotypes — every combination of three resistance mechanisms — each split into a
growing and a dormant pool.

```
dN_i/dt = N_i · [ g_i(1 − B/K) − k_i(C) − μ_host(B,t) ]  +  mutation  +  conjugation  −  persistence
k_i(C)  = k_max · C^h / (EC50_i^h + C^h),    EC50_i = MIC_i × 0.5
```

- **Resistance is a shift, not a flag.** Each mechanism multiplies the genotype's MIC, and
  the same Hill dose-response is applied to that MIC. A resistant cell is not a special
  case in the code; it is a cell with a larger number.
- **Selection is emergent.** The mutant selection window is not assumed anywhere. It appears
  because concentrations between the MIC and the MPC hold the majority down while first-step
  mutants keep growing.
- **Pharmacokinetics drive everything.** One compartment, first-order absorption for oral
  drugs, instantaneous input for gentamicin, superposed across every dose. Missed doses come
  from a seeded random stream, so a shared link reproduces the same run exactly.
- **Persisters explain relapse.** A small fraction of cells switch into a dormant state that
  neither grows nor dies, then wake up after the drug clears.
- **Plasmids travel.** A conjugative plasmid spreads by mass action between donors and
  recipients, at a rate taken from the conjugation literature.

Every parameter is printed in the app under *Model → Every parameter, with its source*, and
listed in [docs/parameters.md](docs/parameters.md). Values that are modelling assumptions
rather than measurements are labelled as assumptions in both places.

## Validation

The engine has to reproduce five known behaviours before any of the interface counts. They
run in the page and in `npm test`:

| Check | Expected |
| --- | --- |
| No drug | Grows to the carrying capacity, stays wild type |
| Concentration held above the MPC | Clears, no mutant amplification |
| Sub-therapeutic dose | Selects a resistant population |
| Standard dose stopped after two days | Reservoir survives, infection regrows |
| Two drugs at a dose where one fails | Clears where monotherapy selects resistance |

## Run it

Any static file server works; ES modules need `http://`, not `file://`.

```bash
git clone https://github.com/Garvitofficial/breakpoint.git
cd breakpoint
python3 -m http.server 8000
# open http://localhost:8000
```

Deploying to GitHub Pages needs nothing else: the repository root is the site.

## Test it

```bash
npm test
```

Twelve checks on the model, including the five validation scenarios, the published peak
concentrations for each drug, MIC composition across mechanisms, reproducibility from a
seed, and non-negativity of every population.

## Project structure

```
index.html            the page
poster.html           the 3D poster, rendered to assets/poster.png
css/style.css         design system and layout
js/main.js            state, controls, playback, sharing
js/model/params.js    every parameter, with its source
js/model/pk.js        pharmacokinetics and the dose schedule
js/model/engine.js    the simulation, the dose sweep and the validation suite
js/model/spatial.js   the gradient plate: a 42 x 20 spatial model on the same parameters
js/ui/chart.js        canvas charts, hand drawn
js/ui/dish.js         the petri dish
js/ui/scene3d.js      a small perspective renderer with orbit controls
js/ui/wave.js         the 3D resistance surface
js/ui/dish3d.js       the gradient plate, flat and extruded
tests/                headless checks, run with node --test
docs/                 parameters and sources
assets/               logo, poster, screenshots, demo video
```

The 3D views are rendered with about 200 lines of canvas code — a perspective camera,
painter's-algorithm depth sorting and per-face fog — rather than a 600 KB library, so the
whole site stays dependency-free and works offline.

## Reading it

- **Scientific accuracy** — parameters from the pharmacokinetic and resistance literature;
  five behaviours checked against known outcomes; limitations stated rather than hidden.
- **Innovation** — resistance as a surface you can orbit, and a treatment landscape that maps
  every dose and interval to an outcome.
- **Impact** — antimicrobial resistance is a top-ten global health threat, and dosing is the
  part of it that people can actually change.
- **Execution** — no dependencies, no server, deterministic runs, shareable links, CSV export.
- **Presentation** — one page, five linked views, and a model page that shows its work.

## Limitations

- One well-mixed compartment. Real infections have sanctuaries, biofilms and tissue gradients
  that this model does not resolve.
- Eight genotypes, not a genome. Resistance is three mechanisms with fixed MIC multipliers.
- No immune memory, no cross-resistance, no collateral sensitivity, and no pharmacodynamic
  synergy between the two drugs beyond independent killing.
- Host clearance, persister fraction and in-host growth rate are assumptions, not
  measurements, and are labelled as such.
- This is a teaching and exploration model. It is not clinical advice.

## Licence

MIT. See [LICENSE](LICENSE).
