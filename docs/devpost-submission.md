
# Breakpoint: an antibiotic resistance evolution lab

## The pack

Your last course of antibiotics had fifteen capsules in it. Five days, three a day. Most people push out eleven of them.

The four that stay in the foil are not a moral failure. They are a dose of selection. Push out eleven and stop, and for the last two days the concentration in the patient sits in the band where the susceptible majority is held down and the first-step mutants keep dividing. That band has a name, the mutant selection window, and it is arithmetic rather than willpower.

Breakpoint is a lab for that arithmetic. Press a blister to take a dose, leave the ones you would have left, and watch a bacterial population evolve against what is actually in the blood.

The name is the mechanism. A breakpoint is the concentration that separates a bug the drug still holds from one it no longer does. It is the number a lab reports and the number a prescription quietly depends on.

**Try it: https://garvitofficial.github.io/breakpoint/**
**Demo video: https://youtu.be/VIDEO_ID**
**Code: https://github.com/GarvitOfficial/breakpoint**

## What it is

Four levels, one continuous gesture. A blister pack on a table, 500 mg three times a day for five days, with the empty blisters showing what you took. Press one and the pill pops through the foil. Then the camera goes into that pill, and the circle you pressed becomes the rim of a petri dish: the drug from your capsules, spread across agar, strongest at the centre and falling to nothing at the rim. Click a colony at the front and you are inside a single cell, looking at the pump that pushes the drug back out and the MIC multiplier that keeps it alive. Push further and the mutation is one base in a plasmid.

The scale bar is true at every level: centimetres at the pack, millimetres at the dish, micrometres at the cell. The pack stays in the corner with one blister lit, so you always know which day you are on.

Under the dive is the lab. One regimen, solved in the browser: population, drug on board, who is winning, how far the MIC has drifted, which mechanisms are spreading. Then three views of the same run: a treatment landscape that solves forty dose and interval combinations, a 3D surface of the MIC distribution over time, and a gradient plate you can seed with a resistant colony.

## Inspiration

Antibiotic resistance is the piece of evolution most people will personally cause. It is also the piece most explanations flatten into "bacteria mutate", which leaves out the only variable a patient controls: exposure.

Two things made the project possible. The first is that a blister pack is already a diagram. Rows are days, columns are doses, so dose, interval and duration are read off the shape of the object, and adherence is read off which blisters are empty. The second is that the arithmetic behind resistance is small enough to solve on a laptop: eight genotypes, one concentration curve, a Hill kill term and a mutation rate.

So the entry point is an object from a kitchen drawer and the destination is a single cell with a number on it.

## Scientific accuracy

**The question.** Antibiotic resistance is natural selection operating inside a patient on a timescale of days. The variable that decides the outcome is not the drug's identity but its concentration over time: how far above the bacteria's minimum inhibitory concentration (MIC) it sits, and for how long. Between the MIC and the mutant prevention concentration (MPC), the susceptible majority is inhibited while first-step resistant mutants keep growing. That band is the mutant selection window (Zhao and Drlica, 2001; Drlica and Zhao, 2007), and it is the mechanism this project makes visible.

**The model.** Eight genotypes, every combination of three resistance mechanisms, each split into a growing and a dormant pool, integrated with a fixed 0.01 h Euler step over 14 days:

```
dN_i/dt = N_i · [ g_i(1 − B/K) − k_i(C) − μ_host(B,t) ] + mutation + conjugation − persistence
k_i(C)  = k_max · C^h / (EC50_i^h + C^h),   EC50_i = MIC_i × 0.5
```

A resistant genotype is not a special case in the code. It carries a larger MIC, so the same Hill dose-response is shifted right. The selection window is not assumed anywhere; it appears because concentrations between the MIC and the MPC suppress the majority and not the mutants.

**Pharmacokinetics, with sources.** One compartment with first-order absorption for the oral drugs, instantaneous input for gentamicin, superposed across every dose. Free concentrations are used for killing.

| Drug | Class | F | t½ | Vd (apparent) | Free fraction | Wild-type MIC | Sources |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ciprofloxacin | fluoroquinolone | 70% | 4.0 h | 105 L | 70% | 0.02 mg/L | FDA label 2024; Hoffken 1985 (Cmax 2.5 mg/L after 500 mg); Vance-Bryan 1990 |
| Amoxicillin | aminopenicillin | 80% | 1.3 h | 33 L | 82% | 2 mg/L | Biowaiver monograph, J Pharm Sci 2017 (Cmax 7.5 mg/L, Tmax, t½) |
| Gentamicin | aminoglycoside | 100% (IV) | 3.0 h | 17.4 L | 90% | 1 mg/L | Staatz 2011 (Vd 17.4 L, CL 4.0 L/h); FDA label 2014 |

The simulated peak concentration of each drug is checked against its published Cmax in the test suite. The MIC values sit inside the EUCAST wild-type distributions for *E. coli*.

**Resistance mechanisms.** Target-site mutation (chromosomal), reduced accumulation through efflux or porin loss (chromosomal), and a plasmid-borne resistance gene (transferable). MIC multipliers: ciprofloxacin ×8, ×4, ×8; amoxicillin ×2, ×4, ×32; gentamicin ×2, ×2, ×16. Fitness costs in the absence of drug are 2%, 4% and 3%, inside the 1 to 20% range in Melnyk, Wong and Kassen (2015). Conjugation is mass action at 3 × 10⁻¹³ mL per cell per hour (Alderliesten et al., 2023); plasmid loss is 10⁻⁴ per division; persistence follows Balaban et al. (2004).

The mutation rate is 1 × 10⁻⁸ per cell division. That is an assumption, not a measurement, and it is set to the rate at which a resistance-conferring change arises, which is lower than the raw per-base rate in Drake (1998) would give for a one-kilobase target, because most changes in that target confer nothing. It is labelled as an assumption in the app.

**Pharmacodynamic indices.** The interface reports AUC₂₄/MIC (target around 125 for fluoroquinolones), %T>MIC (40 to 70% depending on the beta-lactam) and Cmax/MIC (target around 10 for aminoglycosides), computed from the same concentration curve the bacteria experience.

**Validation.** Twelve automated checks run in the page and in `npm test`. The five behavioural ones, all passing:

| Check | Expected |
| --- | --- |
| No drug | Grows to carrying capacity, stays wild type |
| Concentration held above the MPC | Clears, no mutant amplification |
| Sub-therapeutic dose | Selects a resistant population |
| Standard dose stopped after two days | Dormant reservoir survives, infection regrows |
| Two drugs at a dose where one fails | Clears where monotherapy selects resistance |

The other seven cover the published Cmax of each drug, MIC composition across mechanisms, reproducibility from a seed, non-negativity of every population, the MIC distribution matching the genotype mix, and a dose sweep that finds both clearing and selecting regimens.

**The gradient plate** is a second, spatial model: a 42 × 20 grid with a static staircase of 0, 1, 4, 16, 64 and 256 × MIC along its length, using the same genotypes, multipliers, fitness costs, mutation and conjugation rates, with local growth, killing, spread into neighbouring sites and dormant cells. In the default run the front climbs from the wild type to 16 times the MIC by day 12. It is presented as its own model with its own limits, not as a validated in-host result.

**Responsible research practices.** No laboratory work, no patient data, no human or animal subjects. Every parameter comes from published literature and is printed in the app with its source; values that are modelling assumptions are labelled as assumptions. All code and all tests are in the repository, so any number in the interface can be reproduced.

## Innovation and creativity

What already exists is good and it shows one thing at a time: textbook figures, MIC and Etest demonstrations, prescribing games, and the MEGA-plate film (Baym et al., Science, 2016), which is the image most people in this field have seen. None of them lets a person set a dose and live with the consequence.

Four things are different here.

**The blister pack is the control panel, not an illustration.** Rows are days, columns are doses, and adherence is which blisters are empty. "Stopped early" is not a preset in a dropdown: it is the last five blisters still full, and the run starts from that state. The user performs the failure with a finger and then watches what it costs. That is the difference between a simulator and something you can ruin.

**The dive is continuous.** The circle of the blister you pressed becomes the rim of the dish, the dish becomes a ring of light around the edge of the cell, and the scale bar tells the truth the whole way down. Nothing is a new page, so the recognition carries from the object in your hand to the mechanism in the membrane.

**Resistance as a surface.** The MIC distribution is drawn with MIC on one axis and time on the other. A susceptible infection is one ridge that collapses; under the wrong exposure the same ridge walks right, one doubling at a time. It is the histogram unrolled, and it makes the evolutionary argument spatial instead of verbal.

**A treatment landscape.** The drug is solved at forty dose and interval combinations and coloured by outcome, so the selection window appears as a region on a map rather than a claim in a sentence. There is a visible cliff between "cures" and "breeds resistance", and the cliff moves with the drug.

The insight a user walks away with: **underdosing is not a weaker treatment, it is a different intervention.** The same drug, at half the dose, stops curing and starts selecting.

## Potential impact

Bacterial antimicrobial resistance was associated with 4.95 million deaths in 2019 and directly attributable for 1.27 million (Antimicrobial Resistance Collaborators, The Lancet, 2022), and the WHO lists it among the ten threats to global health.

The part of that problem an individual can act on is exposure: finishing a course, not halving a dose, not skipping days. Those are the three scenarios the app ships with, and each one is playable in under a minute:

- Half the dose: the population ends resistant, and the patient felt treated.
- Half the doses of a full-strength course: the same end state.
- A full-strength course stopped after two days: the dormant reservoir re-seeds the infection.

For teaching, it replaces a paragraph and an arrow with four linked views of one run and a model page that shows its work, which is what a journal figure cannot do. A class can run a course in five minutes instead of waiting a week for a plate and needing a biosafety cabinet to do it. For anyone who has ever split a tablet, it turns a rule they were told into a mechanism they can watch.

It is a static site under an MIT licence with no server and no install, so a teacher can put it on a projector, a student can open it offline, and anyone can fork the model and change the parameters.

## Execution and quality

- **Static and dependency-free.** Vanilla JavaScript, HTML, CSS and canvas. No framework, no build step, no CDN, no network request after load. The 3D views are drawn by a small perspective renderer written for this project (camera, orbit, painter's-algorithm depth sorting, per-face fog), so nothing is vendored and the site works offline from a folder.
- **Deterministic.** Every run is seeded. A permalink encodes the whole regimen, so a run can be shared and reproduced exactly, including the missed doses.
- **Tested.** Twelve checks with `npm test`, including the five behavioural scenarios above.
- **Exportable.** Any run downloads as CSV with every genotype, concentration and fraction per sample, for anyone who wants to re-plot it.
- **Fast.** A 14-day run at a 0.01 h step completes in well under a second in the browser; the forty-cell landscape and the 42 × 20 plate each take a few hundred milliseconds behind a loading state.
- **Readable.** Tabular numerals, one accent colour on paper stock, a persistent control rail, and one large chart per idea.

## Presentation

One page, in the order a person needs it: the pack and the dive first, then the lab with its five linked views, the 3D surface, the treatment landscape, then the mechanism, the model, the validation table, the limitations and the sources. The poster is rendered from the same 3D data as the page rather than composited in an editor. The video is a screen recording of the real interface following one infection: seed, treat, resistance takes over, dose up, cure.

## Limitations: what this model does not claim

- It is not clinical advice and it does not predict any individual patient's outcome.
- The in-host model is one well-mixed compartment. Real infections have biofilms, abscesses and tissue gradients that it does not resolve; the gradient plate is a separate, simpler spatial model and is labelled as one.
- Resistance is eight genotypes over three mechanisms with fixed MIC multipliers, not a genome.
- There is no immune memory, no cross-resistance, no collateral sensitivity, and no synergy between the two drugs beyond independent killing.
- Host clearance, persister fraction and in-host growth rate are modelling assumptions rather than measurements, and are labelled as such in the parameter table.
- The gradient plate uses probabilistic growth and death on a coarse grid, with no agar chemistry and no diffusion model.
- The blister pack is an illustrative regimen, not a recommendation. Doses, durations and drug choices in the app are teaching examples drawn from published pharmacokinetics.

## Sources

1. Antimicrobial Resistance Collaborators. Global burden of bacterial antimicrobial resistance in 2019: a systematic analysis. *The Lancet* 399:629-655 (2022). https://www.thelancet.com/article/S0140673621027240/fulltext
2. World Health Organization. Ten threats to global health in 2019. https://www.who.int/news-room/spotlight/ten-threats-to-global-health-in-2019
3. Zhao X, Drlica K. Restricting the selection of antibiotic-resistant mutants: a general strategy derived from fluoroquinolone studies. *Clinical Infectious Diseases* 33(Suppl 3):S147-S156 (2001). https://doi.org/10.1086/321841
4. Drlica K, Zhao X. Mutant selection window hypothesis updated. *Clinical Infectious Diseases* 44:681-688 (2007). https://doi.org/10.1086/511642
5. Melnyk AH, Wong A, Kassen R. The fitness costs of antibiotic resistance mutations. *Evolutionary Applications* 8:273-283 (2015). https://pmc.ncbi.nlm.nih.gov/articles/PMC4380921/
6. Balaban NQ, Merrin J, Chait R, Kowalik L, Leibler S. Bacterial persistence as a phenotypic switch. *Science* 305:1622-1625 (2004). https://doi.org/10.1126/science.1099390
7. Andersson DI, Hughes D. Microbiological effects of sublethal levels of antibiotics. *Nature Reviews Microbiology* 12:465-478 (2014). https://doi.org/10.1038/nrmicro3270
8. Gullberg E, Cao S, Berg OG, Ilback C, Sandegren L, Hughes D, Andersson DI. Selection of resistant bacteria at very low antibiotic concentrations. *PLoS Pathogens* 7:e1002158 (2011). https://pmc.ncbi.nlm.nih.gov/articles/PMC3141051/
9. Drake JW, Charlesworth B, Charlesworth D, Crow JF. Rates of spontaneous mutation. *Genetics* 148:1667-1686 (1998). https://doi.org/10.1093/genetics/148.4.1667
10. Baym M, Lieberman TD, Kelsic ED, Chait R, Gross R, Yelin I, Kishony R. Spatiotemporal microbial evolution on antibiotic landscapes. *Science* 353(6304):1147-1151 (2016). https://doi.org/10.1126/science.aag0822
11. Alderliesten JB et al. Guidelines for the estimation and reporting of plasmid conjugation rates. *Plasmid* (2023). https://www.sciencedirect.com/science/article/abs/pii/S0147619X23000161
12. European Committee on Antimicrobial Susceptibility Testing. Clinical breakpoint tables v16.1 (2026). https://www.eucast.org/bacteria/clinical-breakpoints-and-interpretation/clinical-breakpoint-tables/
13. Hoffken G et al. The pharmacology of orally administered ciprofloxacin (1985). https://pubmed.ncbi.nlm.nih.gov/2941262/
14. Vance-Bryan K, Guay DR, Rotschafer JC. Clinical pharmacokinetics of ciprofloxacin. *Clinical Pharmacokinetics* 19:434-461 (1990). https://pubmed.ncbi.nlm.nih.gov/2292168/
15. Bayer HealthCare Pharmaceuticals. CIPRO (ciprofloxacin) tablets, prescribing information (2024). https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/019537s095%2c020780s050lbl.pdf
16. Vogelpoel H, Welink J, Amidon GL et al. Biowaiver monograph for immediate-release solid oral dosage forms: amoxicillin trihydrate. *Journal of Pharmaceutical Sciences* (2017). https://jpharmsci.org/article/S0022-3549(17)30339-8/pdf
17. Staatz CE, Tett SE. Pharmacokinetics of gentamicin in 957 patients with varying renal function dosed once daily. *British Journal of Clinical Pharmacology* (2011). https://pmc.ncbi.nlm.nih.gov/articles/PMC2014263/
18. US Food and Drug Administration. Gentamicin injection, prescribing information (2014). https://www.accessdata.fda.gov/drugsatfda_docs/label/2014/062366s033lbl.pdf

# Gallery captions

1. **poster.png (thumbnail):** Press a blister, and follow the drug into the dish and into one resistant cell.
2. **dive:** The pack, the dish and the cell, on one scale bar. Centimetres, millimetres, micrometres.
3. **lab.png:** One regimen, five linked views of the same run: survivors, drug on board, who is winning, MIC drift, mechanisms.
4. **landscape.png:** Forty dose and interval combinations, coloured by end state. Ciprofloxacin is bistable across its dose range; amoxicillin shows a graded band of doses that neither cure nor fail.
5. **wave.png:** The MIC distribution over time as a surface. Under the wrong exposure the ridge walks right, one doubling at a time.
6. **mechanism.png:** One cell at the edge of the colony, with the efflux pump that keeps it alive and the MIC multiplier it carries.

# Form fields

**Project name:** Breakpoint: an antibiotic resistance evolution lab

**Tagline:** Press a blister, then follow the drug into the dish and into one resistant cell. An antibiotic resistance evolution lab that runs in your browser.

**Built with:** javascript, html5, css, canvas, pharmacokinetics, pharmacodynamics, population-genetics, evolution, antimicrobial-resistance, data-visualisation, static-site

**Try it out:** https://garvitofficial.github.io/breakpoint/
**Repository:** https://github.com/GarvitOfficial/breakpoint
**Video:** YouTube, unlisted, link only
