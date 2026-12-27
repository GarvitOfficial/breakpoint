# Breakpoint

[![live site](https://img.shields.io/badge/site-garvitbhardwaj.dev%2Fbreakpoint-2f7e72)](https://garvitbhardwaj.dev/breakpoint/)
![static site](https://img.shields.io/badge/site-static-informational)
![no dependencies](https://img.shields.io/badge/dependencies-none-brightgreen)
![no build step](https://img.shields.io/badge/build-none-brightgreen)
![tests](https://img.shields.io/badge/tests-12%20passing-brightgreen)
![licence](https://img.shields.io/badge/licence-MIT-blue)

![The lab after a run: preset rail, drug and dose controls, population chart and the outcome card](assets/screenshots/lab.png)

**An antibiotic resistance evolution lab that runs in one page.** Set a course: drug, dose,
interval, duration, adherence, one drug or two. The page solves it and shows the population
evolving against it. Every panel is the same run seen from a different angle: viable cells,
drug on board, who is winning, how far the MIC has drifted, and the whole thing again as a
surface you can turn.

Live at [garvitbhardwaj.dev/breakpoint](https://garvitbhardwaj.dev/breakpoint). Static site. No
build step, no server, no CDN, no analytics. Open the folder and it runs.

## Why it matters

Bacterial antimicrobial resistance was associated with 4.95 million deaths in 2019 and
attributable for 1.27 million of them ([GBD 2019 AMR Collaborators, *The Lancet*, 2022](https://www.thelancet.com/article/S0140673621027240/fulltext)).
The World Health Organization lists it among the ten threats to global health.

Most explanations of resistance stop at "bacteria mutate". The part that decides whether a
patient is cured or trained is arithmetic: how much drug is present, for how long, and what
that does to the relative growth rates of cells that differ by one mutation. This model makes
that arithmetic visible and playable.

## Four steps in

The page opens on a blister pack: fifteen capsules, five days, three a day. The pack is also
the control panel. Rows are days and columns are doses, so the regimen is read off the object
itself: the empty blisters are adherence, and where the empties stop is how long the course
lasted. Press a blister to take a dose.

Scrolling from the pack runs one continuous zoom, from the pack down to a single bacterium.
Each step holds a different scale, and each is its own canvas.

```mermaid
flowchart LR
  pack["A course of antibiotics<br/>10 cm: fifteen blisters, five days"] --> plate["The plate<br/>9 cm: the drug stepped from 0 to 256x MIC"]
  plate --> colony["One colony<br/>1 mm: a clone from a single cell"] --> cell["One bacterium<br/>1 µm: porin, pump, target"]
```

The plate is a real model, not an illustration: a rectangular lawn of agar with the drug
stepping up along its length, solved on a 42 x 20 grid. The colony is the unit the antibiotic
has to beat, because the cells in the middle of it barely see the drug. The bacterium is a
cut-away through the membrane, so the whole argument of the page is visible in one object: the
drug arriving from outside, the bilayer it has to cross, the pump that throws part of it back
out, and the target inside that it would otherwise hit.

## What it does

Below the dive, the lab solves whatever course you give it. Six tabs sit over that one state:
population, drug, resistance, MIC, dish, landscape.

| Panel | What it shows |
| --- | --- |
| **Population** | Viable bacteria per mL on a log scale, split into actively growing cells and the dormant reservoir that survives a bactericidal drug. |
| **Drug on board** | Free plasma concentration from a one compartment model with first order absorption, against the wild type MIC and the mutant prevention concentration. The shaded band is the mutant selection window. |
| **Who is winning** | The living population split by resistance class: wild type, one mechanism, two, three. |
| **Mechanisms** | Share of the population carrying each mechanism. Plasmids arrive by conjugation, not by mutation. |
| **MIC distribution** | How far the population has drifted from the wild type MIC, in doublings. |
| **The dish** | One dot per cell, resampled from the model as the run plays. |
| **Treatment landscape** | The same drug solved at every dose and interval, coloured by outcome. The dark band is the selection window, measured by the model rather than asserted. |
| **Resistance wave (3D)** | The MIC distribution over time as a surface you can orbit. A susceptible infection is one ridge that collapses; under the wrong exposure the ridge walks right. |

Seven presets ship with it: the gaps course from the opening, a standard course, missed doses,
every other day, a course stopped early, a two drug combination at a dose that fails alone, and
a beta lactam against a plasmid carrying strain.

![The Landscape tab after a run: every dose and interval solved, one red resistance cell](assets/screenshots/landscape.png)

The gradient plate is a second, spatial model: the same genotypes, MIC multipliers, fitness
costs and mutation rate, solved on a 42 x 20 grid with a static staircase of antibiotic across
it. It is presented as its own model with its own limits, not as part of the in host engine.

## How a run is solved

One function does the work. `simulate()` takes the regimen and returns a time series: eight
genotypes, each split into a growing and a dormant pool, stepped at a fixed 0.01 h for the
length of the course. `js/model/pk.js` supplies the concentration curve, and the killing term
is a Hill function whose EC50 is tied to that genotype's own MIC, so a resistant genotype is
not a special case in the code, it is a curve that sits further to the right. Every panel is
read off that one result, which is why the numbers on screen can never disagree with each
other.

```mermaid
flowchart TB
  regimen["A regimen: drug, dose, interval, duration, adherence, one drug or two"]
  regimen --> conc["pk.js: free plasma concentration, every dose superposed"]
  conc --> kill["engine.js: Hill kill against each genotype's own MIC"]
  kill --> pop["Population: eight genotypes, growing and dormant, stepped at 0.01 h"]
  pop --> metrics["Metrics: exposure, MIC drift, resistant fraction, outcome"]
  metrics --> panels["The lab panels: population, drug on board, resistance, MIC, dish"]
  metrics --> surface["The resistance wave, as a surface"]
  regimen --> sweep["engine.js: the same course re-solved at every dose and interval"]
  sweep --> landscape["The treatment landscape"]
```

## Architecture

Two rules hold the codebase together. The model layer is pure functions over plain objects
with no DOM access. The view modules are factories that take a canvas and return a draw
function; they import the model, never the other way round. `js/main.js` is the only module
that holds state.

```mermaid
flowchart TB
  subgraph page["Page"]
    html["index.html"]
    main["main.js"]
    dive["dive.js"]
  end
  subgraph model["Model: pure functions, no DOM"]
    params["params.js"]
    pk["pk.js"]
    engine["engine.js"]
    spatial["spatial.js"]
  end
  subgraph views["Views: canvas factories"]
    chart["chart.js"]
    dishes["dish.js, dish2d.js"]
    plates["dish3d.js, dish3dStair.js"]
    colony["colony3d.js"]
    wave["wave.js"]
    cell["cell3d.js"]
  end
  subgraph renderer["Shared renderer"]
    scene["scene3d.js"]
    plate3d["plate3d.js"]
  end
  page --> model
  page --> views
  views --> model
  views --> renderer
```

## The model

Eight genotypes, every combination of three resistance mechanisms, each split into a growing
and a dormant pool.

```
dN_i/dt = N_i * [ g_i(1 - B/K) - k_i(C) - mu_host(B,t) ] + mutation + conjugation - persistence
k_i(C) = k_max * C^h / (EC50_i^h + C^h), EC50_i = MIC_i * 0.5
```

- **Resistance is a shift, not a flag.** Each mechanism multiplies the genotype's MIC, and the
 same Hill dose response is applied to that MIC. A resistant cell is not a special case in the
 code; it is a cell with a larger number.
- **Selection is emergent.** The mutant selection window is not assumed anywhere. It appears
 because concentrations between the MIC and the MPC hold the majority down while first step
 mutants keep growing.
- **Pharmacokinetics drive everything.** One compartment, first order absorption for oral drugs,
 instantaneous input for gentamicin, superposed across every dose. Missed doses come from a
 seeded random stream, so a shared link reproduces the same run exactly.
- **Persisters explain relapse.** A small fraction of cells switch into a dormant state that
 neither grows nor dies, then wake up after the drug clears.
- **Plasmids travel.** A conjugative plasmid spreads by mass action between donors and
 recipients, at a rate taken from the conjugation literature.

Every parameter is printed in the app under *Model, every parameter with its source*, and
listed in [docs/parameters.md](docs/parameters.md). Values that are modelling assumptions
rather than measurements are labelled as assumptions in both places.

The same run as a surface: MIC on one axis, time on the other, height the share of the
population sitting at that MIC. A course that clears leaves the ridge where it is; the wrong
exposure walks it to the right, one doubling at a time.

![The resistance surface: the ridge walking from 1x to 32x the wild type MIC](assets/screenshots/wave.png)

![Dose response for susceptible cells and first step mutants, with the selection window shaded between MIC and MPC](assets/screenshots/mechanism.png)

## Validation

The engine has to reproduce five known behaviours before any of the interface counts. They run
in the page and in `npm test`:

| Check | Expected |
| --- | --- |
| No drug | Grows to the carrying capacity, stays wild type |
| Concentration held above the MPC | Clears, no mutant amplification |
| Sub therapeutic dose | Selects a resistant population |
| Standard dose stopped after two days | Reservoir survives, infection regrows |
| Two drugs at a dose where one fails | Clears where monotherapy selects resistance |

## Run it

Any static file server works. ES modules need `http://`, not `file://`.

```bash
git clone https://github.com/GarvitOfficial/breakpoint.git
cd breakpoint
python3 -m http.server 8000
# open http://localhost:8000
```

Deploying to GitHub Pages needs nothing else: the repository root is the site.

## Tests

```bash
npm test
```

Twelve checks, all on the model, nothing to install:

1. Pharmacokinetics reproduce the published peak concentrations for each drug.
2. MIC multipliers compose across mechanisms.
3. An untreated infection grows to the carrying capacity.
4. A course held above the MPC clears without amplifying mutants.
5. A sub therapeutic dose selects a resistant population.
6. Stopping a course early leaves a reservoir that regrows.
7. A second drug rescues a dose that fails alone.
8. Every published validation scenario passes as a suite.
9. A run is reproducible from its seed, and adherence changes the outcome.
10. Populations never go negative and always stay finite.
11. The MIC distribution tracks the genotype mix.
12. A dose sweep finds both clearing and selecting regimens.

## Project structure

```
index.html the page
poster.html the poster and the share card, rendered to assets/poster.png and assets/og.png
css/style.css design system and layout
js/main.js state, controls, playback, sharing
js/model/params.js every parameter, with its source
js/model/pk.js pharmacokinetics and the dose schedule
js/model/engine.js the simulation, the dose sweep and the validation suite
js/model/spatial.js the gradient plate, a 42 x 20 spatial model on the same parameters
js/ui/chart.js canvas charts, hand drawn
js/ui/dish.js the petri dish
js/ui/dish2d.js the flat plate
js/ui/dish3d.js the plate in perspective
js/ui/dish3dStair.js the stepped plate, one block per drug band
js/ui/plate3d.js plate geometry shared by the 3D plate views
js/ui/colony3d.js a colony as a surface you can turn
js/ui/scene3d.js the perspective renderer with orbit controls
js/ui/wave.js the 3D resistance surface
js/ui/cell3d.js the bacterium at the bottom of the dive
js/dive.js the scroll dive: pack, plate, colony, cell
tests/ headless checks, run with node --test
docs/ parameters and sources
tools/gen-parameters.mjs regenerates docs/parameters.md from the parameter set
tools/ensemble.mjs twenty seed runs of one regimen, with and without a plasmid
assets/ logo, banner, share card, poster, screenshots, fonts
package.json name, test and serve scripts, nothing to install
```

The 3D work is a shared renderer plus six views. `js/ui/scene3d.js` is 336 lines: a perspective
camera, painter's algorithm depth sorting and per face fog. The plate, the stepped plate, the
colony, the wave and the cell add about 1,650 lines on top of it. No 3D library, so the whole
site stays dependency free and works offline.

## Limitations

- One well mixed compartment. Real infections have sanctuaries, biofilms and tissue gradients
 that this model does not resolve.
- Eight genotypes, not a genome. Resistance is three mechanisms with fixed MIC multipliers.
- No immune memory, no cross resistance, no collateral sensitivity, and no pharmacodynamic
 synergy between the two drugs beyond independent killing.
- Host clearance, persister fraction and in host growth rate are assumptions, not measurements,
 and are labelled as such.
- The gradient plate is a schematic experiment: a static staircase of drug on a coarse grid,
 not a measured diffusion profile.
- The bacterium at the end of the dive is drawn to scale in no direction. A bilayer is 4 nm
 thick and a pump is 10 nm across; at the scale where both are visible the drug molecule would
 be a pixel, so the drawing exaggerates what it needs to show.
- This is a teaching and exploration model. It is not clinical advice.

## Licence

MIT. See [LICENSE](LICENSE).
