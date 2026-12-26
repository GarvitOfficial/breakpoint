/**
 * Parameter set for the in-host evolution model.
 *
 * Every number carries the source it came from. Where a value is a modelling
 * assumption rather than a measurement, `kind: 'assumption'` says so and the
 * Model page prints it as an assumption. Nothing here is invented to make the
 * simulation look good; the ranges were chosen from the literature and then
 * checked against the five validation scenarios in tests/.
 */

export const SOURCES = {
  gbd2019: {
    id: 'gbd2019',
    title: 'Global burden of bacterial antimicrobial resistance in 2019: a systematic analysis',
    authors: 'Antimicrobial Resistance Collaborators',
    journal: 'The Lancet 399:629-655',
    year: 2022,
    url: 'https://www.thelancet.com/article/S0140673621027240/fulltext',
    note: '4.95 million deaths associated with bacterial AMR in 2019, 1.27 million attributable.'
  },
  who2019: {
    id: 'who2019',
    title: 'Ten threats to global health in 2019',
    authors: 'World Health Organization',
    year: 2019,
    url: 'https://www.who.int/news-room/spotlight/ten-threats-to-global-health-in-2019',
    note: 'Antimicrobial resistance listed among the ten threats to global health.'
  },
  drake1991: {
    id: 'drake1991',
    title: 'A constant rate of spontaneous mutation in DNA-based microbes',
    authors: 'Drake JW',
    journal: 'PNAS 88:7160-7164',
    year: 1991,
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC52253/',
    note: 'Genomic mutation rate of DNA-based microbes, ~0.003 mutations per genome per replication.'
  },
  drake1998: {
    id: 'drake1998',
    title: 'Rates of spontaneous mutation',
    authors: 'Drake JW, Charlesworth B, Charlesworth D, Crow JF',
    journal: 'Genetics 148:1667-1686',
    year: 1998,
    url: 'https://doi.org/10.1093/genetics/148.4.1667',
    note: 'E. coli: 2.5e-3 mutations per genome per replication; per-base rate ~5e-10.'
  },
  drlica2001: {
    id: 'drlica2001',
    title: 'Restricting the selection of antibiotic-resistant mutants: a general strategy derived from fluoroquinolone studies',
    authors: 'Zhao X, Drlica K',
    journal: 'Clinical Infectious Diseases 33(Suppl 3):S147-S156',
    year: 2001,
    url: 'https://doi.org/10.1086/321841',
    note: 'Mutant prevention concentration (MPC) and the mutant selection window; MPC typically 4-16x MIC for fluoroquinolones.'
  },
  drlica2007: {
    id: 'drlica2007',
    title: 'Mutant selection window hypothesis updated',
    authors: 'Drlica K, Zhao X',
    journal: 'Clinical Infectious Diseases 44:681-688',
    year: 2007,
    url: 'https://doi.org/10.1086/511642',
    note: 'Resistant mutants are enriched when concentrations sit between MIC and MPC; AUC24/MPC proposed as a design index.'
  },
  melnyk2015: {
    id: 'melnyk2015',
    title: 'The fitness costs of antibiotic resistance mutations',
    authors: 'Melnyk AH, Wong A, Kassen R',
    journal: 'Evolutionary Applications 8:273-283',
    year: 2015,
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4380921/',
    note: 'Meta-analysis: resistance mutations usually cost 1-20% relative fitness in the absence of drug; cost rises with the MIC fold-increase.'
  },
  balaban2004: {
    id: 'balaban2004',
    title: 'Bacterial persistence as a phenotypic switch',
    authors: 'Balaban NQ, Merrin J, Chait R, Kowalik L, Leibler S',
    journal: 'Science 305:1622-1625',
    year: 2004,
    url: 'https://www.science.org/doi/10.1126/science.1099390',
    note: 'A small dormant fraction of a population survives bactericidal drug without being genetically resistant, then regrows. The 1% used here sits about four orders of magnitude above the wild-type switching rate that Balaban and colleagues measured, and close to the hipA7 hyper-persister strain; it is a model assumption, not a value taken from the paper.'
  },
  andersson2014: {
    id: 'andersson2014',
    title: 'Microbiological effects of sublethal levels of antibiotics',
    authors: 'Andersson DI, Hughes D',
    journal: 'Nature Reviews Microbiology 12:465-478',
    year: 2014,
    url: 'https://www.nature.com/articles/nrmicro3270',
    note: 'Sub-inhibitory concentrations select resistant mutants and enrich resistance at concentrations far below the MIC.'
  },
  gullberg2011: {
    id: 'gullberg2011',
    title: 'Selection of resistant bacteria at very low antibiotic concentrations',
    authors: 'Gullberg E, Cao S, Berg OG, Ilback C, Sandegren L, Hughes D, Andersson DI',
    journal: 'PLoS Pathogens 7:e1002158',
    year: 2011,
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3141051/',
    note: 'Competitive selection for resistant mutants is measurable at 1/100 of the MIC.'
  },
  ciproPk: {
    id: 'ciproPk',
    title: 'The pharmacology of orally administered ciprofloxacin',
    authors: 'Hoffken G et al. / Brumfitt W, Franklin I',
    journal: 'PubMed 2941262',
    year: 1985,
    url: 'https://pubmed.ncbi.nlm.nih.gov/2941262/',
    note: 'Mean peak serum concentration 2.5 mg/L after a single 500 mg oral dose.'
  },
  ciproLabel: {
    id: 'ciproLabel',
    title: 'CIPRO (ciprofloxacin) tablets, prescribing information',
    authors: 'Bayer HealthCare Pharmaceuticals',
    year: 2024,
    url: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2024/019537s095%2c020780s050lbl.pdf',
    note: 'Oral bioavailability ~70%; adult dosing 250-750 mg every 12 h; approved durations by indication.'
  },
  ciproCl: {
    id: 'ciproCl',
    title: 'Clinical pharmacokinetics of ciprofloxacin',
    authors: 'Vance-Bryan K, Guay DR, Rotschafer JC',
    journal: 'Clinical Pharmacokinetics 19:434-461',
    year: 1990,
    url: 'https://pubmed.ncbi.nlm.nih.gov/2292168/',
    note: 'Elimination half-life ~4 h; volume of distribution 2-3 L/kg; ~30% protein bound.'
  },
  amoxPk: {
    id: 'amoxPk',
    title: 'Biowaiver monograph for immediate-release solid oral dosage forms: amoxicillin trihydrate',
    authors: 'Vogelpoel H, Welink J, Amidon GL et al.',
    journal: 'Journal of Pharmaceutical Sciences',
    year: 2017,
    url: 'https://jpharmsci.org/article/S0022-3549(17)30339-8/pdf',
    note: 'Reported Cmax ~7.5 mg/L for a 500 mg dose, Tmax 1-2 h, half-life ~1.3 h, oral bioavailability ~80%.'
  },
  gentPk: {
    id: 'gentPk',
    title: 'Pharmacokinetics of gentamicin in 957 patients with varying renal function dosed once daily',
    authors: 'Staatz CE, Tett SE et al.',
    journal: 'British Journal of Clinical Pharmacology (PMC2014263)',
    year: 2011,
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2014263/',
    note: 'Population mean volume of distribution 17.4 L and clearance 4.0 L/h, giving a half-life of about 3 h.'
  },
  gentLabel: {
    id: 'gentLabel',
    title: 'Gentamicin injection, prescribing information',
    authors: 'FDA',
    year: 2014,
    url: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2014/062366s033lbl.pdf',
    note: 'Adult dose 5 mg/kg/day; once-daily extended-interval dosing used for concentration-dependent killing.'
  },
  eucast: {
    id: 'eucast',
    title: 'EUCAST clinical breakpoint tables for bacteria (v16.1)',
    authors: 'European Committee on Antimicrobial Susceptibility Testing',
    year: 2026,
    url: 'https://www.eucast.org/bacteria/clinical-breakpoints-and-interpretation/clinical-breakpoint-tables/',
    note: 'Wild-type E. coli: ciprofloxacin MIC <=0.25 mg/L susceptible, gentamicin <=2 mg/L, amoxicillin <=8 mg/L for uncomplicated UTI.'
  },
  conjugation: {
    id: 'conjugation',
    title: 'Meta-analysis of plasmid conjugation frequencies',
    authors: 'Alderliesten JB et al.',
    journal: 'BMC Microbiology 20:135',
    year: 2020,
    url: 'https://doi.org/10.1186/s12866-020-01825-4',
    note: 'Conjugation is modelled as a density-dependent process; measured rates span roughly 1e-14 to 1e-11 mL per cell per hour.'
  },
  inVitroCost: {
    id: 'inVitroCost',
    title: 'Fitness cost of chromosomal drug resistance-conferring mutations',
    authors: 'Sander P, Springer B, Prammananan T, Bottger EC et al.',
    journal: 'Antimicrobial Agents and Chemotherapy 46:1204-1211',
    year: 2002,
    url: 'https://journals.asm.org/doi/10.1128/aac.46.5.1204-1211.2002',
    note: 'Chromosomal resistance mutations to protein-synthesis inhibitors carry measurable growth costs in vitro.'
  }
};

/**
 * Resistance mechanisms. Each genotype is a bitmask over these three.
 *  - m1: target-site mutation (chromosomal, one step)
 *  - m2: reduced accumulation (efflux up / porin down, chromosomal)
 *  - pl: plasmid-borne resistance gene (transferable by conjugation)
 */
export const MECHANISMS = [
  {
    key: 'm1',
    bit: 1,
    label: 'Target-site mutation',
    short: 'target',
    kind: 'chromosomal',
    description:
      'A point mutation in the drug target (gyrA for fluoroquinolones, PBP genes for beta-lactams, ribosomal RNA for aminoglycosides). Inherited vertically only.',
    fitnessCost: 0.02,
    costSource: 'melnyk2015',
    mutationRate: 1e-8,
    mutationSource: 'assumption',
    mutationNote: 'Per cell division, for a specific resistance mutation, calibrated to reported mutant frequencies of about 1e-8. This is a model assumption, not a value taken from a paper: Drake measured about 5.4e-10 per base pair per generation, which is 5.4e-7 for a 1 kb target, fifty times higher than the rate used here. The lower value is chosen so that resistance emerges over a course rather than within hours, and the results are most sensitive to it of any number in the model.'
  },
  {
    key: 'm2',
    bit: 2,
    label: 'Reduced accumulation',
    short: 'efflux',
    kind: 'chromosomal',
    description:
      'Up-regulation of efflux pumps or loss of outer-membrane porins lowers the intracellular drug concentration. Low-level resistance on its own, and it stacks with other mechanisms.',
    fitnessCost: 0.04,
    costSource: 'melnyk2015',
    mutationRate: 1e-8,
    mutationSource: 'drake1998',
    mutationNote: 'Regulatory mutations are common; rate set equal to the target-site rate as a simplification.'
  },
  {
    key: 'pl',
    bit: 4,
    label: 'Plasmid-borne gene',
    short: 'plasmid',
    kind: 'transferable',
    description:
      'An enzyme that destroys the drug (beta-lactamase, aminoglycoside acetyltransferase) or protects the target (Qnr), carried on a conjugative plasmid. Spreads sideways between cells, including between species.',
    fitnessCost: 0.03,
    costSource: 'melnyk2015',
    mutationRate: 0,
    mutationSource: null,
    mutationNote: 'Acquired by conjugation rather than by de novo mutation.'
  }
];

/**
 * MIC multiplier per mechanism, per drug. A genotype's MIC is the wild-type MIC
 * multiplied by each mechanism it carries. Values sit inside the ranges reported
 * for clinical E. coli isolates (see the Model page for the per-row rationale).
 */
export const DRUGS = {
  ciprofloxacin: {
    key: 'ciprofloxacin',
    name: 'Ciprofloxacin',
    className: 'Fluoroquinolone',
    mechanismOfAction: 'Inhibits DNA gyrase, blocking DNA replication. Concentration-dependent killing.',
    route: 'oral',
    color: '#1D6FA5',
    // PK
    doseMg: 500,
    doseOptions: [250, 500, 750],
    intervalH: 12,
    intervalOptions: [8, 12, 24],
    durationD: 7,
    bioavailability: 0.7,
    vdL: 105, // apparent volume of distribution, calibrated so a 500 mg oral dose peaks near 2.5 mg/L
    halfLifeH: 4.0,
    kaPerH: 1.6,
    freeFraction: 0.7,
    freeFractionNote: 'About 20-30% bound in serum; 0.7 free is the mid value, from the same clearance review the docs cite.',
    proteinBindingSource: 'ciproCl',
    pkSource: 'ciproPk',
    labelSource: 'ciproLabel',
    // PD
    mic0: 0.02, // mg/L, wild-type E. coli
    micSource: 'eucast',
    micRange: [0.008, 0.03],
    ec50Ratio: 0.5,
    hill: 1.4,
    kmax: 1.5,
    mpcRatio: 8,
    mpcSource: 'drlica2001',
    multipliers: { m1: 8, m2: 4, pl: 8 },
    multiplierNote:
      'gyrA S83L raises the ciprofloxacin MIC about 8-16x; efflux or porin loss about 2-4x; qnr plasmids about 4-8x.',
    evidence: 'drlica2001'
  },
  amoxicillin: {
    key: 'amoxicillin',
    name: 'Amoxicillin',
    className: 'Beta-lactam (aminopenicillin)',
    mechanismOfAction: 'Binds penicillin-binding proteins and blocks cell-wall synthesis. Time-dependent killing.',
    route: 'oral',
    color: '#0E8C7F',
    doseMg: 500,
    doseOptions: [250, 500, 1000],
    intervalH: 8,
    intervalOptions: [6, 8, 12],
    durationD: 7,
    bioavailability: 0.9, // the biowaiver monograph reports 89-97% for amoxicillin
    vdL: 33, // fitted apparent volume, set so a 500 mg oral dose reproduces the reported Cmax
    halfLifeH: 1.3,
    kaPerH: 2.0,
    freeFraction: 0.82,
    pkSource: 'amoxPk',
    labelSource: 'amoxPk',
    mic0: 2,
    micSource: 'eucast',
    micRange: [1, 4],
    ec50Ratio: 1.0,
    hill: 1.0,
    /* Calibrated, not measured: in vitro at 4-8x MIC a beta-lactam kills at roughly
       2 log10/h, which is far faster than any plausible in-host net decline. 2.2/h
       against a 0.6/h growth rate gives a net 1.6/h, about 0.7 log10/h of killing in
       the model, and a standard 5-day oral course cures a susceptible infection. At
       1.2/h the kill rate only matched growth and no course ever cleared. Set against
       both anchors, and stated as an assumption because it is one. */
    kmax: 2.2,
    mpcRatio: 8,
    mpcSource: 'drlica2001',
    multipliers: { m1: 2, m2: 4, pl: 32 },
    multiplierNote:
      'PBP alterations raise the amoxicillin MIC about 2x; porin loss about 4x; a TEM-1 type beta-lactamase confers high-level resistance in E. coli, above 16-32x.',
    evidence: 'melnyk2015'
  },
  gentamicin: {
    key: 'gentamicin',
    name: 'Gentamicin',
    className: 'Aminoglycoside',
    mechanismOfAction: 'Binds the 30S ribosome and causes mistranslation. Concentration-dependent killing.',
    route: 'iv',
    color: '#7A4FA3',
    doseMg: 350, // 5 mg/kg for a 70 kg adult
    doseOptions: [210, 350, 490],
    doseLabel: 'mg (5 mg/kg)',
    intervalH: 24,
    intervalOptions: [12, 24],
    durationD: 7,
    bioavailability: 1.0,
    vdL: 17.4,
    halfLifeH: 3.0,
    kaPerH: 0, // intravenous: there is no absorption phase, and ka is never used for this drug
    freeFraction: 0.9,
    pkSource: 'gentPk',
    labelSource: 'gentLabel',
    mic0: 1,
    micSource: 'eucast',
    micRange: [0.5, 2],
    ec50Ratio: 0.5,
    hill: 1.4,
    kmax: 1.5,
    mpcRatio: 8,
    mpcSource: 'drlica2001',
    multipliers: { m1: 2, m2: 2, pl: 16 },
    multiplierNote:
      'Ribosomal target mutations are rare and give about 2x; efflux about 2x; aminoglycoside-modifying enzymes (AAC(3), ANT(2")) give 8-16x and travel on the same plasmids as beta-lactamases.',
    evidence: 'melnyk2015'
  }
};

export const HOST = {
  weightKg: 70,
  /** Maximum specific growth rate at the infection site. In vitro E. coli doubles
   *  in ~20-30 min; growth inside a host is slower. 0.6/h means a 70 min doubling. */
  growthRatePerH: 0.6,
  growthSource: { kind: 'assumption', note: 'In-host growth is slower than broth culture. 0.6/h is the value used across every scenario, a 70-minute doubling.' },
  /** Carrying capacity of the simulated infection site, CFU/mL. */
  carryingCapacity: 1e10,
  carryingCapacityNote: 'A dense abscess or bladder infection reaches 1e8-1e10 CFU/mL.',
  /** Fraction of new cells that switch into the dormant persister state. */
  persisterFraction: 1e-2,
  /* 1e-2 is the hipA7 hyper-persister figure, not the wild-type switching rate (about
     1e-5). It is kept because the model is teaching the reservoir, and it is labelled as
     an assumption rather than attributed to a measurement it does not come from. */
  persisterSource: 'assumption',
  /** Rate at which dormant cells wake up, per hour. */
  resuscitationPerH: 0.05,
  resuscitationNote: 'Balaban et al. report waking times of hours; 0.05/h is a mean dormancy of about 20 h.',
  /** Host clearance. Phagocytes and antibody handle a small residual burden easily
   *  and are overwhelmed by a dense one, so the per-cell clearance rate falls as the
   *  population grows. Adaptive immunity takes days to mature, which is why the
   *  clearance rate ramps up over the first two days. */
  immuneMaxPerH: 2.0,
  immuneHalfSaturation: 1e3,
  immuneRampHours: 48,
  immuneNote: 'Density-dependent host clearance with a two-day maturation ramp; a modelling assumption, not a measured parameter.',
  /** Conjugation rate constant, mL per cell per hour. */
  conjugationRate: 3e-13,
  conjugationSource: 'conjugation',
  /** Probability a plasmid is lost at a division. */
  plasmidLossPerDivision: 1e-4,
  plasmidLossNote: 'Segregational instability of a large conjugative plasmid.',
  /** Initial bacterial load, CFU/mL. */
  inoculum: 1e7,
  inoculumOptions: [1e5, 1e6, 1e7, 1e8],
  /** A rare plasmid-bearing donor is already present at the start, the way a
   *  patient's gut flora seeds a wound or bladder with a resistance plasmid. */
  plasmidSeedFraction: 0,
  plasmidSeedNote: 'Off by default: the infection starts fully susceptible. The beta-lactam preset seeds one plasmid-carrying cell per million, which is the clinically common case for a beta-lactam and the one that decides the outcome.'
};

export const SIM = {
  dtHours: 0.01,
  horizonDays: 14,
  /** Below this the infection counts as cleared. */
  clearanceThreshold: 1e2
};

export const GENOTYPES = (() => {
  const out = [];
  for (let mask = 0; mask < 8; mask++) {
    out.push({
      index: mask,
      mask,
      hasM1: !!(mask & 1),
      hasM2: !!(mask & 2),
      hasPl: !!(mask & 4),
      label: genotypeLabel(mask)
    });
  }
  return out;
})();

function genotypeLabel(mask) {
  const parts = [];
  if (mask & 1) parts.push('target');
  if (mask & 2) parts.push('efflux');
  if (mask & 4) parts.push('plasmid');
  return parts.length ? parts.join(' + ') : 'wild type';
}

/** MIC of a genotype for a drug, mg/L. */
export function genotypeMic(drug, mask) {
  let mic = drug.mic0;
  if (mask & 1) mic *= drug.multipliers.m1;
  if (mask & 2) mic *= drug.multipliers.m2;
  if (mask & 4) mic *= drug.multipliers.pl;
  return mic;
}

/** Growth penalty of a genotype in the absence of drug (0-1). */
export function genotypeCost(mask) {
  let survival = 1;
  for (const m of MECHANISMS) {
    if (mask & m.bit) survival *= 1 - m.fitnessCost;
  }
  return 1 - survival;
}

/** Fold-change in MIC relative to wild type. */
export function genotypeFold(drug, mask) {
  return genotypeMic(drug, mask) / drug.mic0;
}
