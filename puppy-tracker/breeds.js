/**
 * Breed database and veterinary growth-curve model (birth-anchored Gompertz).
 *
 * Weights are stored canonically in kilograms inside the app; breed ranges
 * below are authored in pounds for readability and converted to kg helpers.
 *
 * Curve parameters (t50 = weeks to 50% adult weight, t90 = weeks to 90%,
 * b0 = typical birth weight as fraction of adult weight, matureWeeks = typical
 * age when reaching ~98-99% adult weight) align with published canine growth
 * tables and WALTHAM size-category maturation trajectories.
 */

export const LB_PER_KG = 2.2046226218;

export function lbToKg(lb) {
  return lb / LB_PER_KG;
}

export function kgToLb(kg) {
  return kg * LB_PER_KG;
}

export const SIZE_PROFILES = {
  toy: {
    id: 'toy',
    label: 'Toy',
    description: 'Under 12 lb adult',
    t50: 12.5,
    t90: 27,
    b0: 0.045,
    matureWeeks: 42,
    chartMaxWeeks: 56,
    defaultMinLb: 4,
    defaultMaxLb: 10,
  },
  small: {
    id: 'small',
    label: 'Small',
    description: '12–25 lb adult',
    t50: 14.5,
    t90: 32,
    b0: 0.035,
    matureWeeks: 50,
    chartMaxWeeks: 64,
    defaultMinLb: 12,
    defaultMaxLb: 24,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    description: '25–55 lb adult',
    t50: 17,
    t90: 38,
    b0: 0.025,
    matureWeeks: 58,
    chartMaxWeeks: 72,
    defaultMinLb: 28,
    defaultMaxLb: 52,
  },
  large: {
    id: 'large',
    label: 'Large',
    description: '55–90 lb adult',
    t50: 20,
    t90: 45,
    b0: 0.018,
    matureWeeks: 72,
    chartMaxWeeks: 88,
    defaultMinLb: 55,
    defaultMaxLb: 85,
  },
  giant: {
    id: 'giant',
    label: 'Giant',
    description: '90+ lb adult',
    t50: 23,
    t90: 54,
    b0: 0.014,
    matureWeeks: 94,
    chartMaxWeeks: 108,
    defaultMinLb: 95,
    defaultMaxLb: 145,
  },
};

// Precompute Gompertz constants for each size profile
for (const profile of Object.values(SIZE_PROFILES)) {
  profile.k = 1.8839 / (profile.t90 - profile.t50);
  profile.t0 = profile.t50 - 0.3665 / profile.k;
  profile.rawAtZero = Math.exp(-Math.exp(-profile.k * (0 - profile.t0)));
}

/**
 * Returns the expected fraction of adult weight at a given age in weeks.
 * Clamped to [b0, 1].
 */
export function growthFraction(sizeId, ageWeeks) {
  const p = SIZE_PROFILES[sizeId] || SIZE_PROFILES.medium;
  if (!Number.isFinite(ageWeeks) || ageWeeks <= 0) return p.b0;
  const raw = Math.exp(-Math.exp(-p.k * (ageWeeks - p.t0)));
  const normalized = (raw - p.rawAtZero) / (1 - p.rawAtZero);
  return Math.min(1, Math.max(p.b0, p.b0 + (1 - p.b0) * normalized));
}

/**
 * Generic size-category / mixed breed entries plus popular purebreds.
 * Each range is [minLb, maxLb].
 */
export const BREEDS = [
  // Size categories & mixed breeds
  { id: 'mixed-toy', name: 'Mixed / Unknown — Toy', group: 'Size / Mixed', size: 'toy', male: [5, 11], female: [4, 10] },
  { id: 'mixed-small', name: 'Mixed / Unknown — Small', group: 'Size / Mixed', size: 'small', male: [14, 25], female: [12, 22] },
  { id: 'mixed-medium', name: 'Mixed / Unknown — Medium', group: 'Size / Mixed', size: 'medium', male: [32, 54], female: [26, 46] },
  { id: 'mixed-large', name: 'Mixed / Unknown — Large', group: 'Size / Mixed', size: 'large', male: [60, 88], female: [52, 78] },
  { id: 'mixed-giant', name: 'Mixed / Unknown — Giant', group: 'Size / Mixed', size: 'giant', male: [105, 155], female: [90, 130] },

  // Toy breeds
  { id: 'chihuahua', name: 'Chihuahua', group: 'Toy', size: 'toy', male: [3, 6], female: [2.5, 6] },
  { id: 'yorkshire-terrier', name: 'Yorkshire Terrier', group: 'Toy', size: 'toy', male: [4, 7], female: [4, 7] },
  { id: 'pomeranian', name: 'Pomeranian', group: 'Toy', size: 'toy', male: [3, 7], female: [3, 7] },
  { id: 'maltese', name: 'Maltese', group: 'Toy', size: 'toy', male: [4, 7], female: [4, 7] },
  { id: 'toy-poodle', name: 'Poodle (Toy)', group: 'Toy', size: 'toy', male: [4, 6], female: [4, 6] },
  { id: 'papillon', name: 'Papillon', group: 'Toy', size: 'toy', male: [5, 10], female: [5, 9] },
  { id: 'havanese', name: 'Havanese', group: 'Toy', size: 'toy', male: [7, 13], female: [7, 12] },

  // Small breeds
  { id: 'dachshund-mini', name: 'Dachshund (Miniature)', group: 'Small', size: 'small', male: [8, 11], female: [8, 11] },
  { id: 'shih-tzu', name: 'Shih Tzu', group: 'Small', size: 'small', male: [9, 16], female: [9, 15] },
  { id: 'miniature-poodle', name: 'Poodle (Miniature)', group: 'Small', size: 'small', male: [11, 15], female: [10, 14] },
  { id: 'cavapoo', name: 'Cavapoo', group: 'Small', size: 'small', male: [12, 22], female: [10, 20] },
  { id: 'cavalier', name: 'Cavalier King Charles Spaniel', group: 'Small', size: 'small', male: [13, 18], female: [13, 18] },
  { id: 'bichon-frise', name: 'Bichon Frise', group: 'Small', size: 'small', male: [12, 18], female: [12, 18] },
  { id: 'jack-russell', name: 'Jack Russell Terrier', group: 'Small', size: 'small', male: [11, 17], female: [10, 15] },
  { id: 'mini-schnauzer', name: 'Miniature Schnauzer', group: 'Small', size: 'small', male: [12, 20], female: [11, 18] },
  { id: 'pug', name: 'Pug', group: 'Small', size: 'small', male: [14, 18], female: [14, 18] },
  { id: 'boston-terrier', name: 'Boston Terrier', group: 'Small', size: 'small', male: [15, 25], female: [12, 22] },
  { id: 'french-bulldog', name: 'French Bulldog', group: 'Small', size: 'small', male: [20, 28], female: [16, 24] },
  { id: 'shiba-inu', name: 'Shiba Inu', group: 'Small', size: 'small', male: [20, 25], female: [15, 20] },
  { id: 'mini-aussie', name: 'Miniature American Shepherd', group: 'Small', size: 'small', male: [22, 40], female: [20, 35] },
  { id: 'beagle', name: 'Beagle', group: 'Small', size: 'small', male: [22, 30], female: [20, 28] },
  { id: 'corgi-pembroke', name: 'Pembroke Welsh Corgi', group: 'Small', size: 'small', male: [24, 30], female: [22, 28] },
  { id: 'dachshund-std', name: 'Dachshund (Standard)', group: 'Small', size: 'small', male: [16, 32], female: [16, 30] },

  // Medium breeds
  { id: 'cockapoo', name: 'Cockapoo', group: 'Medium', size: 'medium', male: [18, 28], female: [15, 25] },
  { id: 'cocker-spaniel', name: 'Cocker Spaniel', group: 'Medium', size: 'medium', male: [25, 30], female: [20, 25] },
  { id: 'mini-goldendoodle', name: 'Goldendoodle (Mini)', group: 'Medium', size: 'medium', male: [22, 35], female: [18, 30] },
  { id: 'brittany', name: 'Brittany', group: 'Medium', size: 'medium', male: [30, 40], female: [30, 40] },
  { id: 'border-collie', name: 'Border Collie', group: 'Medium', size: 'medium', male: [35, 50], female: [30, 45] },
  { id: 'english-bulldog', name: 'Bulldog (English)', group: 'Medium', size: 'medium', male: [45, 55], female: [38, 48] },
  { id: 'australian-shepherd', name: 'Australian Shepherd', group: 'Medium', size: 'medium', male: [45, 65], female: [35, 55] },
  { id: 'vizsla', name: 'Vizsla', group: 'Medium', size: 'medium', male: [50, 60], female: [40, 52] },
  { id: 'siberian-husky', name: 'Siberian Husky', group: 'Medium', size: 'medium', male: [45, 60], female: [35, 50] },
  { id: 'portuguese-water-dog', name: 'Portuguese Water Dog', group: 'Medium', size: 'medium', male: [42, 60], female: [35, 50] },
  { id: 'standard-poodle', name: 'Poodle (Standard)', group: 'Medium', size: 'medium', male: [55, 70], female: [40, 55] },
  { id: 'pit-bull', name: 'American Pit Bull / Staffy Mix', group: 'Medium', size: 'medium', male: [40, 65], female: [35, 55] },

  // Large breeds
  { id: 'labradoodle', name: 'Labradoodle (Standard)', group: 'Large', size: 'large', male: [55, 70], female: [45, 60] },
  { id: 'goldendoodle', name: 'Goldendoodle (Standard)', group: 'Large', size: 'large', male: [55, 85], female: [45, 70] },
  { id: 'boxer', name: 'Boxer', group: 'Large', size: 'large', male: [65, 80], female: [50, 65] },
  { id: 'golden-retriever', name: 'Golden Retriever', group: 'Large', size: 'large', male: [65, 75], female: [55, 65] },
  { id: 'labrador-retriever', name: 'Labrador Retriever', group: 'Large', size: 'large', male: [65, 80], female: [55, 70] },
  { id: 'german-shorthaired', name: 'German Shorthaired Pointer', group: 'Large', size: 'large', male: [55, 70], female: [45, 60] },
  { id: 'australian-cattle-dog', name: 'Australian Cattle Dog', group: 'Medium', size: 'medium', male: [35, 50], female: [32, 46] },
  { id: 'german-shepherd', name: 'German Shepherd', group: 'Large', size: 'large', male: [65, 90], female: [50, 70] },
  { id: 'doberman', name: 'Doberman Pinscher', group: 'Large', size: 'large', male: [75, 100], female: [60, 90] },
  { id: 'weimaraner', name: 'Weimaraner', group: 'Large', size: 'large', male: [70, 90], female: [55, 75] },
  { id: 'rhodesian-ridgeback', name: 'Rhodesian Ridgeback', group: 'Large', size: 'large', male: [80, 92], female: [65, 75] },
  { id: 'samoyed', name: 'Samoyed', group: 'Large', size: 'large', male: [45, 65], female: [35, 50] },
  { id: 'belgian-malinois', name: 'Belgian Malinois', group: 'Large', size: 'large', male: [60, 80], female: [40, 60] },
  { id: 'greyhound', name: 'Greyhound', group: 'Large', size: 'large', male: [65, 75], female: [55, 68] },

  // Giant breeds
  { id: 'bernese', name: 'Bernese Mountain Dog', group: 'Giant', size: 'giant', male: [80, 115], female: [70, 95] },
  { id: 'rottweiler', name: 'Rottweiler', group: 'Giant', size: 'giant', male: [95, 135], female: [80, 100] },
  { id: 'cane-corso', name: 'Cane Corso', group: 'Giant', size: 'giant', male: [99, 110], female: [88, 99] },
  { id: 'great-pyrenees', name: 'Great Pyrenees', group: 'Giant', size: 'giant', male: [100, 140], female: [85, 115] },
  { id: 'newfoundland', name: 'Newfoundland', group: 'Giant', size: 'giant', male: [130, 150], female: [100, 120] },
  { id: 'great-dane', name: 'Great Dane', group: 'Giant', size: 'giant', male: [140, 175], female: [110, 140] },
  { id: 'saint-bernard', name: 'Saint Bernard', aliases: ['st. bernard', 'st bernard'], group: 'Giant', size: 'giant', male: [140, 180], female: [120, 140] },
  { id: 'irish-wolfhound', name: 'Irish Wolfhound', group: 'Giant', size: 'giant', male: [120, 180], female: [105, 145] },
  { id: 'english-mastiff', name: 'English Mastiff', group: 'Giant', size: 'giant', male: [160, 230], female: [120, 170] },
];

export const BREED_BY_ID = Object.fromEntries(BREEDS.map((b) => [b.id, b]));

export const BREED_GROUPS = ['Size / Mixed', 'Toy', 'Small', 'Medium', 'Large', 'Giant'];

export const PUPPY_COLORS = [
  { id: 'sage', label: 'Forest Sage', hex: '#2D5A4A' },
  { id: 'clay', label: 'Terracotta', hex: '#C25E3D' },
  { id: 'slate', label: 'Steel Slate', hex: '#3C6480' },
  { id: 'ochre', label: 'Ochre Gold', hex: '#B3832C' },
  { id: 'plum', label: 'Plum Bark', hex: '#7D4E67' },
  { id: 'moss', label: 'Moss Olive', hex: '#5E7A40' },
];

/**
 * Resolves a puppy's breed label, growth curve size, and adult weight range (in kg)
 * based on preset breed, sex, or custom override.
 */
export function resolveBreedSpec(puppy) {
  if (puppy.breedId === 'custom') {
    const sizeId = SIZE_PROFILES[puppy.customSize] ? puppy.customSize : 'medium';
    const profile = SIZE_PROFILES[sizeId];
    const minKg = Number.isFinite(puppy.customMinKg) && puppy.customMinKg > 0
      ? puppy.customMinKg
      : lbToKg(profile.defaultMinLb);
    const maxKg = Number.isFinite(puppy.customMaxKg) && puppy.customMaxKg >= minKg
      ? puppy.customMaxKg
      : Math.max(minKg * 1.15, lbToKg(profile.defaultMaxLb));
    return {
      name: (puppy.customBreedName || '').trim() || `Custom (${profile.label})`,
      sizeId,
      sizeLabel: profile.label,
      profile,
      minKg,
      maxKg,
      midKg: (minKg + maxKg) / 2,
      isMixed: false,
      isCustom: true,
    };
  }

  const breed = BREED_BY_ID[puppy.breedId] || BREED_BY_ID['mixed-medium'];
  const profile = SIZE_PROFILES[breed.size] || SIZE_PROFILES.medium;

  let rangeLb;
  if (puppy.sex === 'male') {
    rangeLb = breed.male;
  } else if (puppy.sex === 'female') {
    rangeLb = breed.female;
  } else {
    rangeLb = [
      Math.min(breed.female[0], breed.male[0]),
      Math.max(breed.female[1], breed.male[1]),
    ];
  }

  const minKg = lbToKg(rangeLb[0]);
  const maxKg = lbToKg(rangeLb[1]);

  return {
    name: breed.name,
    sizeId: breed.size,
    sizeLabel: profile.label,
    profile,
    minKg,
    maxKg,
    midKg: (minKg + maxKg) / 2,
    isMixed: breed.group === 'Size / Mixed',
    isCustom: false,
  };
}

/**
 * Predicts adult weight (kg) and confidence range [lowKg, highKg] by blending
 * the breed-sex prior with the puppy's actual weigh-ins mapped through the
 * Gompertz maturation curve.
 */
export function predictAdultWeight(puppy, entriesWithAge) {
  const spec = resolveBreedSpec(puppy);
  const valid = entriesWithAge
    .filter((e) => Number.isFinite(e.ageWeeks) && e.ageWeeks >= 0 && e.weightKg > 0)
    .sort((a, b) => a.ageWeeks - b.ageWeeks);

  const priorMean = spec.midKg;
  const priorSpread = Math.max(priorMean * 0.08, (spec.maxKg - spec.minKg) / 2);

  if (valid.length === 0) {
    return {
      spec,
      adultKg: priorMean,
      lowKg: spec.minKg,
      highKg: spec.maxKg,
      observedAdultKg: null,
      observationWeight: 0,
      latestFraction: null,
      latestAgeWeeks: null,
      latestWeightKg: null,
      confidenceLabel: 'Breed baseline',
      methodSummary: `No weigh-ins logged yet — showing the typical ${spec.name} adult range on the ${spec.sizeLabel} growth curve.`,
      validEntries: [],
    };
  }

  // Weight each observation more heavily as the puppy gets older and more mature
  let sumW = 0;
  let sumAW = 0;
  let maxFrac = 0;

  for (let i = 0; i < valid.length; i++) {
    const entry = valid[i];
    const frac = growthFraction(spec.sizeId, entry.ageWeeks);
    if (entry.ageWeeks < 2) continue; // Newborn weight has very high noise
    const impliedAdult = entry.weightKg / frac;
    // Slight recency boost so recent trend matters if puppy shifted trajectory
    const recency = 0.7 + 0.3 * (i / Math.max(1, valid.length - 1));
    const w = Math.pow(frac, 2.2) * recency;
    sumW += w;
    sumAW += impliedAdult * w;
    if (frac > maxFrac) maxFrac = frac;
  }

  const latest = valid[valid.length - 1];
  const latestFraction = growthFraction(spec.sizeId, latest.ageWeeks);

  if (sumW === 0) {
    return {
      spec,
      adultKg: priorMean,
      lowKg: spec.minKg,
      highKg: spec.maxKg,
      observedAdultKg: null,
      observationWeight: 0,
      latestFraction,
      latestAgeWeeks: latest.ageWeeks,
      latestWeightKg: latest.weightKg,
      confidenceLabel: 'Breed baseline',
      methodSummary: 'Very early weigh-ins (< 2 wk) are highly variable; showing breed baseline until older measurements are logged.',
      validEntries: valid,
    };
  }

  const observedAdultKg = sumAW / sumW;

  // How much weight to give actual observations vs breed prior:
  // Increases smoothly with both maturity fraction and number of weigh-ins.
  // Mixed/unknown breeds lean faster on actual observations.
  const countFactor = Math.min(1, 0.52 + 0.18 * (valid.length - 1));
  const maturityFactor = Math.min(1, Math.pow(maxFrac / 0.68, 0.9));
  const baseTrust = spec.isMixed ? 0.74 : 0.68;
  const observationWeight = Math.min(
    0.96,
    Math.max(0.3, 0.24 + maturityFactor * countFactor * baseTrust)
  );

  // If the puppy is already past ~95% maturity, trust recent actual weight almost entirely
  const blendedAdultKg = maxFrac >= 0.97
    ? latest.weightKg
    : observedAdultKg * observationWeight + priorMean * (1 - observationWeight);

  // Uncertainty band narrows as maturity and weigh-in count grow
  const obsSpread = valid.length >= 2
    ? (() => {
        const variance = valid.reduce((acc, e) => {
          const f = growthFraction(spec.sizeId, e.ageWeeks);
          if (e.ageWeeks < 2) return acc;
          const d = e.weightKg / f - observedAdultKg;
          return acc + d * d;
        }, 0) / Math.max(1, valid.length - 1);
        return Math.sqrt(variance);
      })()
    : 0;

  const baseUncPct = 0.04 + 0.16 * Math.pow(Math.max(0, 1 - latestFraction), 1.35);
  const blendedHalfBand = Math.max(
    blendedAdultKg * 0.035,
    Math.min(
      priorSpread * 1.15,
      (priorSpread * (1 - observationWeight) * 0.75) +
      (blendedAdultKg * baseUncPct * 0.7) +
      (obsSpread * 0.35)
    )
  );

  const lowKg = Math.max(latest.weightKg, blendedAdultKg - blendedHalfBand);
  const highKg = Math.max(lowKg, blendedAdultKg + blendedHalfBand);

  let confidenceLabel = 'Early estimate';
  if (maxFrac >= 0.88) confidenceLabel = 'High confidence';
  else if (maxFrac >= 0.6 && valid.length >= 2) confidenceLabel = 'Refined estimate';
  else if (maxFrac >= 0.38) confidenceLabel = 'Moderate estimate';

  const obsPct = Math.round(observationWeight * 100);
  const matPct = Math.round(latestFraction * 100);
  const methodSummary =
    maxFrac >= 0.97
      ? `Near full adult maturity (~${matPct}% on the ${spec.sizeLabel} curve) — tracking latest weigh-in directly.`
      : `Blending ${obsPct}% from ${valid.length} weigh-in${valid.length === 1 ? '' : 's'} with ${100 - obsPct}% ${spec.sizeLabel} breed baseline (~${matPct}% mature at ${latest.ageWeeks.toFixed(1)} wk).`;

  return {
    spec,
    adultKg: blendedAdultKg,
    lowKg,
    highKg,
    observedAdultKg,
    observationWeight,
    latestFraction,
    latestAgeWeeks: latest.ageWeeks,
    latestWeightKg: latest.weightKg,
    confidenceLabel,
    methodSummary,
    validEntries: valid,
  };
}

/**
 * Predicts weight (kg) at any target age in weeks given a prediction object.
 */
export function predictWeightAtAge(prediction, ageWeeks) {
  return prediction.adultKg * growthFraction(prediction.spec.sizeId, ageWeeks);
}
