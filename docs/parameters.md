# Parameters and sources

Generated from `js/model/params.js` by `node tools/gen-parameters.mjs`.
Every value the model uses is here. Rows marked **assumption** are modelling
choices rather than measurements.

## Ciprofloxacin

*Fluoroquinolone.* Inhibits DNA gyrase, blocking DNA replication. Concentration-dependent killing.

| Parameter | Value | Source |
| --- | --- | --- |
| Wild-type MIC (E. coli) | 0.02 mg/L (range 0.008–0.03) | European Committee on Antimicrobial Susceptibility Testing 2026 |
| Half-life | 4 h | Hoffken G et al. / Brumfitt W 1985 |
| Apparent volume of distribution | 105 L | Hoffken G et al. / Brumfitt W 1985 |
| Bioavailability | 70% | Bayer HealthCare Pharmaceuticals 2024 |
| Free fraction | 70% | Hoffken G et al. / Brumfitt W 1985 |
| Absorption rate | 1.6 /h | fitted to the reported Tmax |
| Maximum kill rate | 1.5 /h | **assumption** |
| Hill coefficient | 1.4 | **assumption** |
| MPC / MIC | 8× | Zhao X 2001 |
| MIC multiplier, target-site mutation | 8× | gyrA S83L raises the ciprofloxacin MIC about 8-16x; efflux or porin loss about 2-4x; qnr plasmids about 4-8x. |
| MIC multiplier, reduced accumulation | 4× | gyrA S83L raises the ciprofloxacin MIC about 8-16x; efflux or porin loss about 2-4x; qnr plasmids about 4-8x. |
| MIC multiplier, plasmid-borne gene | 8× | gyrA S83L raises the ciprofloxacin MIC about 8-16x; efflux or porin loss about 2-4x; qnr plasmids about 4-8x. |

## Amoxicillin

*Beta-lactam (aminopenicillin).* Binds penicillin-binding proteins and blocks cell-wall synthesis. Time-dependent killing.

| Parameter | Value | Source |
| --- | --- | --- |
| Wild-type MIC (E. coli) | 2 mg/L (range 1–4) | European Committee on Antimicrobial Susceptibility Testing 2026 |
| Half-life | 1.3 h | Vogelpoel H 2017 |
| Apparent volume of distribution | 33 L | Vogelpoel H 2017 |
| Bioavailability | 80% | Vogelpoel H 2017 |
| Free fraction | 82% | Vogelpoel H 2017 |
| Absorption rate | 2 /h | fitted to the reported Tmax |
| Maximum kill rate | 2.2 /h | **assumption** |
| Hill coefficient | 1 | **assumption** |
| MPC / MIC | 8× | Zhao X 2001 |
| MIC multiplier, target-site mutation | 2× | PBP alterations raise the amoxicillin MIC about 2x; porin loss about 4x; a TEM-1 type beta-lactamase confers high-level resistance in E. coli, above 16-32x. |
| MIC multiplier, reduced accumulation | 4× | PBP alterations raise the amoxicillin MIC about 2x; porin loss about 4x; a TEM-1 type beta-lactamase confers high-level resistance in E. coli, above 16-32x. |
| MIC multiplier, plasmid-borne gene | 32× | PBP alterations raise the amoxicillin MIC about 2x; porin loss about 4x; a TEM-1 type beta-lactamase confers high-level resistance in E. coli, above 16-32x. |

## Gentamicin

*Aminoglycoside.* Binds the 30S ribosome and causes mistranslation. Concentration-dependent killing.

| Parameter | Value | Source |
| --- | --- | --- |
| Wild-type MIC (E. coli) | 1 mg/L (range 0.5–2) | European Committee on Antimicrobial Susceptibility Testing 2026 |
| Half-life | 3 h | Staatz CE 2011 |
| Apparent volume of distribution | 17.4 L | Staatz CE 2011 |
| Bioavailability | 100% | FDA 2014 |
| Free fraction | 90% | Staatz CE 2011 |
| Absorption rate | 4 /h | fitted to the reported Tmax |
| Maximum kill rate | 1.5 /h | **assumption** |
| Hill coefficient | 1.4 | **assumption** |
| MPC / MIC | 8× | Zhao X 2001 |
| MIC multiplier, target-site mutation | 2× | Ribosomal target mutations are rare and give about 2x; efflux about 2x; aminoglycoside-modifying enzymes (AAC(3), ANT(2")) give 8-16x and travel on the same plasmids as beta-lactamases. |
| MIC multiplier, reduced accumulation | 2× | Ribosomal target mutations are rare and give about 2x; efflux about 2x; aminoglycoside-modifying enzymes (AAC(3), ANT(2")) give 8-16x and travel on the same plasmids as beta-lactamases. |
| MIC multiplier, plasmid-borne gene | 16× | Ribosomal target mutations are rare and give about 2x; efflux about 2x; aminoglycoside-modifying enzymes (AAC(3), ANT(2")) give 8-16x and travel on the same plasmids as beta-lactamases. |

## Resistance mechanisms

| Mechanism | Type | Fitness cost | Mutation rate | Source |
| --- | --- | --- | --- | --- |
| Target-site mutation | chromosomal | 2% | 1e-8 per division | Melnyk AH 2015 |
| Reduced accumulation | chromosomal | 4% | 1e-8 per division | Melnyk AH 2015 |
| Plasmid-borne gene | transferable | 3% | acquired by conjugation | Melnyk AH 2015 |

## Host and population

| Parameter | Value | Note |
| --- | --- | --- |
| Growth rate in the infection | 0.6 /h | **assumption**; slower than broth culture |
| Carrying capacity | 1e+10 CFU/mL | A dense abscess or bladder infection reaches 1e8-1e10 CFU/mL. |
| Starting population | 1e+7 CFU/mL | typical of a dense infection |
| Persister fraction | 1e-2 | Balaban NQ 2004 |
| Resuscitation rate | 0.05 /h | Balaban et al. report waking times of hours; 0.05/h is a mean dormancy of about 20 h. |
| Host clearance rate | 2 /h at low density | **assumption**; Density-dependent host clearance with a two-day maturation ramp; a modelling assumption, not a measured parameter. |
| Host clearance half-saturation | 1e+3 CFU/mL | **assumption** |
| Immunity maturation | 48 h | **assumption** |
| Conjugation rate | 3e-13 mL/cell/h | Alderliesten JB 2020 |
| Plasmid loss per division | 1e-4 | Segregational instability of a large conjugative plasmid. |
| Plasmid-bearing cells at start | 0e+0 | Off by default: the infection starts fully susceptible. The beta-lactam preset seeds one plasmid-carrying cell per million, which is the clinically common case for a beta-lactam and the one that decides the outcome. |
| Simulation step | 0.01 h | fixed step Euler |
| Horizon | 14 days | |
| Clearance threshold | 100 CFU/mL | culture-negative |

## References

- **Global burden of bacterial antimicrobial resistance in 2019: a systematic analysis.** Antimicrobial Resistance Collaborators. The Lancet 399:629-655 (2022). [https://www.thelancet.com/article/S0140673621027240/fulltext](https://www.thelancet.com/article/S0140673621027240/fulltext) — 4.95 million deaths associated with bacterial AMR in 2019, 1.27 million attributable.
- **Ten threats to global health in 2019.** World Health Organization (2019). [https://www.who.int/news-room/spotlight/ten-threats-to-global-health-in-2019](https://www.who.int/news-room/spotlight/ten-threats-to-global-health-in-2019) — Antimicrobial resistance listed among the ten threats to global health.
- **A constant rate of spontaneous mutation in DNA-based microbes.** Drake JW. PNAS 88:7160-7164 (1991). [https://pmc.ncbi.nlm.nih.gov/articles/PMC52253/](https://pmc.ncbi.nlm.nih.gov/articles/PMC52253/) — Genomic mutation rate of DNA-based microbes, ~0.003 mutations per genome per replication.
- **Rates of spontaneous mutation.** Drake JW, Charlesworth B, Charlesworth D, Crow JF. Genetics 148:1667-1686 (1998). [https://doi.org/10.1093/genetics/148.4.1667](https://doi.org/10.1093/genetics/148.4.1667) — E. coli: 2.5e-3 mutations per genome per replication; per-base rate ~5e-10.
- **Restricting the selection of antibiotic-resistant mutants: a general strategy derived from fluoroquinolone studies.** Zhao X, Drlica K. Clinical Infectious Diseases 33(Suppl 3):S147-S156 (2001). [https://doi.org/10.1086/321841](https://doi.org/10.1086/321841) — Mutant prevention concentration (MPC) and the mutant selection window; MPC typically 4-16x MIC for fluoroquinolones.
- **Mutant selection window hypothesis updated.** Drlica K, Zhao X. Clinical Infectious Diseases 44:681-688 (2007). [https://doi.org/10.1086/511642](https://doi.org/10.1086/511642) — Resistant mutants are enriched when concentrations sit between MIC and MPC; AUC24/MPC proposed as a design index.
- **The fitness costs of antibiotic resistance mutations.** Melnyk AH, Wong A, Kassen R. Evolutionary Applications 8:273-283 (2015). [https://pmc.ncbi.nlm.nih.gov/articles/PMC4380921/](https://pmc.ncbi.nlm.nih.gov/articles/PMC4380921/) — Meta-analysis: resistance mutations usually cost 1-20% relative fitness in the absence of drug; cost rises with the MIC fold-increase.
- **Bacterial persistence as a phenotypic switch.** Balaban NQ, Merrin J, Chait R, Kowalik L, Leibler S. Science 305:1622-1625 (2004). [https://www.science.org/doi/10.1126/science.1099390](https://www.science.org/doi/10.1126/science.1099390) — A small dormant fraction of a population survives bactericidal drug without being genetically resistant, then regrows.
- **Microbiological effects of sublethal levels of antibiotics.** Andersson DI, Hughes D. Nature Reviews Microbiology 12:465-478 (2014). [https://www.nature.com/articles/nrmicro3270](https://www.nature.com/articles/nrmicro3270) — Sub-inhibitory concentrations select resistant mutants and enrich resistance at concentrations far below the MIC.
- **Selection of resistant bacteria at very low antibiotic concentrations.** Gullberg E, Cao S, Berg OG, Ilback C, Sandegren L, Hughes D, Andersson DI. PLoS Pathogens 7:e1002158 (2011). [https://pmc.ncbi.nlm.nih.gov/articles/PMC3141051/](https://pmc.ncbi.nlm.nih.gov/articles/PMC3141051/) — Competitive selection for resistant mutants is measurable at 1/100 of the MIC.
- **The pharmacology of orally administered ciprofloxacin.** Hoffken G et al. / Brumfitt W, Franklin I. PubMed 2941262 (1985). [https://pubmed.ncbi.nlm.nih.gov/2941262/](https://pubmed.ncbi.nlm.nih.gov/2941262/) — Mean peak serum concentration 2.5 mg/L after a single 500 mg oral dose.
- **CIPRO (ciprofloxacin) tablets, prescribing information.** Bayer HealthCare Pharmaceuticals (2024). [https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/019537s095%2c020780s050lbl.pdf](https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/019537s095%2c020780s050lbl.pdf) — Oral bioavailability ~70%; adult dosing 250-750 mg every 12 h; approved durations by indication.
- **Clinical pharmacokinetics of ciprofloxacin.** Vance-Bryan K, Guay DR, Rotschafer JC. Clinical Pharmacokinetics 19:434-461 (1990). [https://pubmed.ncbi.nlm.nih.gov/2292168/](https://pubmed.ncbi.nlm.nih.gov/2292168/) — Elimination half-life ~4 h; volume of distribution 2-3 L/kg; ~30% protein bound.
- **Biowaiver monograph for immediate-release solid oral dosage forms: amoxicillin trihydrate.** Vogelpoel H, Welink J, Amidon GL et al.. Journal of Pharmaceutical Sciences (2017). [https://jpharmsci.org/article/S0022-3549(17)30339-8/pdf](https://jpharmsci.org/article/S0022-3549(17)30339-8/pdf) — Reported Cmax ~7.5 mg/L for a 500 mg dose, Tmax 1-2 h, half-life ~1.3 h, oral bioavailability ~80%.
- **Pharmacokinetics of gentamicin in 957 patients with varying renal function dosed once daily.** Staatz CE, Tett SE et al.. British Journal of Clinical Pharmacology (PMC2014263) (2011). [https://pmc.ncbi.nlm.nih.gov/articles/PMC2014263/](https://pmc.ncbi.nlm.nih.gov/articles/PMC2014263/) — Population mean volume of distribution 17.4 L and clearance 4.0 L/h, giving a half-life of about 3 h.
- **Gentamicin injection, prescribing information.** FDA (2014). [https://www.accessdata.fda.gov/drugsatfda_docs/label/2014/062366s033lbl.pdf](https://www.accessdata.fda.gov/drugsatfda_docs/label/2014/062366s033lbl.pdf) — Adult dose 5 mg/kg/day; once-daily extended-interval dosing used for concentration-dependent killing.
- **EUCAST clinical breakpoint tables for bacteria (v16.1).** European Committee on Antimicrobial Susceptibility Testing (2026). [https://www.eucast.org/bacteria/clinical-breakpoints-and-interpretation/clinical-breakpoint-tables/](https://www.eucast.org/bacteria/clinical-breakpoints-and-interpretation/clinical-breakpoint-tables/) — Wild-type E. coli: ciprofloxacin MIC <=0.25 mg/L susceptible, gentamicin <=2 mg/L, amoxicillin <=8 mg/L for uncomplicated UTI.
- **Effect of donor-recipient relatedness on the plasmid conjugation frequency: a meta-analysis.** Alderliesten JB, Duxbury SJD, Zwart MP, de Visser JAGM, Stegeman A, Fischer EAJ. BMC Microbiology 20:135 (2020). [https://doi.org/10.1186/s12866-020-01825-4](https://doi.org/10.1186/s12866-020-01825-4) — Conjugation is modelled as a density-dependent process; measured rates span roughly 1e-14 to 1e-11 mL per cell per hour.
- **Fitness cost of chromosomal drug resistance-conferring mutations.** Sander P, Springer B, Prammananan T, Bottger EC et al.. Antimicrobial Agents and Chemotherapy 46:1204-1211 (2002). [https://journals.asm.org/doi/10.1128/aac.46.5.1204-1211.2002](https://journals.asm.org/doi/10.1128/aac.46.5.1204-1211.2002) — Chromosomal resistance mutations to protein-synthesis inhibitors carry measurable growth costs in vitro.
