/**
 * Size-category database and veterinary growth-curve model (birth-anchored Gompertz).
 *
 * Weights are stored canonically in kilograms inside the app; size ranges
 * below are authored in pounds for readability and converted with helpers.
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
    male: [5, 11],
    female: [4, 10],
    defaultMinLb: 4,
    defaultMaxLb: 11,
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
    male: [14, 25],
    female: [12, 22],
    defaultMinLb: 12,
    defaultMaxLb: 25,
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
    male: [32, 54],
    female: [26, 46],
    defaultMinLb: 26,
    defaultMaxLb: 54,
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
    male: [60, 88],
    female: [52, 78],
    defaultMinLb: 52,
    defaultMaxLb: 88,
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
    male: [105, 155],
    female: [90, 130],
    defaultMinLb: 90,
    defaultMaxLb: 155,
  },
};

export const SIZE_LIST = Object.values(SIZE_PROFILES);

// Precompute Gompertz constants for each size profile
for (const profile of SIZE_LIST) {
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

export const PUPPY_COLORS = [
  { id: 'sage', label: 'Forest Sage', hex: '#2D5A4A' },
  { id: 'clay', label: 'Terracotta', hex: '#C25E3D' },
  { id: 'slate', label: 'Steel Slate', hex: '#3C6480' },
  { id: 'ochre', label: 'Ochre Gold', hex: '#B3832C' },
  { id: 'plum', label: 'Plum Bark', hex: '#7D4E67' },
  { id: 'moss', label: 'Moss Olive', hex: '#5E7A40' },
];

/**
 * Maps legacy `breedId` values (e.g. `mixed-large`) or direct `sizeId` values
 * onto one of the 5 size categories or `custom`.
 */
export function normalizeSizeId(rawId) {
  if (rawId === 'custom') return 'custom';
  if (SIZE_PROFILES[rawId]) return rawId;
  if (typeof rawId === 'string' && rawId.startsWith('mixed-')) {
    const suffix = rawId.slice(6);
    if (SIZE_PROFILES[suffix]) return suffix;
  }
  return 'medium';
}

/**
 * Resolves a puppy's size label, growth curve profile, and adult weight range (in kg)
 * based on selected size category, sex, or custom override.
 */
export function resolveSizeSpec(puppy) {
  const sizeKey = normalizeSizeId(puppy.sizeId ?? puppy.breedId);

  if (sizeKey === 'custom') {
    const curveId = SIZE_PROFILES[puppy.customSize] ? puppy.customSize : 'medium';
    const profile = SIZE_PROFILES[curveId];
    const minKg = Number.isFinite(puppy.customMinKg) && puppy.customMinKg > 0
      ? puppy.customMinKg
      : lbToKg(profile.defaultMinLb);
    const maxKg = Number.isFinite(puppy.customMaxKg) && puppy.customMaxKg >= minKg
      ? puppy.customMaxKg
      : Math.max(minKg * 1.15, lbToKg(profile.defaultMaxLb));
    return {
      name: (puppy.customLabel || puppy.customBreedName || '').trim() || `Custom (${profile.label})`,
      sizeId: curveId,
      sizeLabel: profile.label,
      profile,
      minKg,
      maxKg,
      midKg: (minKg + maxKg) / 2,
      isCustom: true,
    };
  }

  const profile = SIZE_PROFILES[sizeKey] || SIZE_PROFILES.medium;

  let rangeLb;
  if (puppy.sex === 'male') {
    rangeLb = profile.male;
  } else if (puppy.sex === 'female') {
    rangeLb = profile.female;
  } else {
    rangeLb = [profile.defaultMinLb, profile.defaultMaxLb];
  }

  const minKg = lbToKg(rangeLb[0]);
  const maxKg = lbToKg(rangeLb[1]);

  return {
    name: `${profile.label} size`,
    sizeId: profile.id,
    sizeLabel: profile.label,
    profile,
    minKg,
    maxKg,
    midKg: (minKg + maxKg) / 2,
    isCustom: false,
  };
}

/**
 * Predicts adult weight (kg) and confidence range [lowKg, highKg] by blending
 * the size-category prior with the puppy's actual weigh-ins mapped through the
 * Gompertz maturation curve.
 */
export function predictAdultWeight(puppy, entriesWithAge) {
  const spec = resolveSizeSpec(puppy);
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
      confidenceLabel: 'Size baseline',
      methodSummary: `No weigh-ins logged yet — showing the typical ${spec.sizeLabel} adult range on the ${spec.sizeLabel} growth curve.`,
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
      confidenceLabel: 'Size baseline',
      methodSummary: 'Very early weigh-ins (< 2 wk) are highly variable; showing size baseline until older measurements are logged.',
      validEntries: valid,
    };
  }

  const observedAdultKg = sumAW / sumW;

  // How much weight to give actual observations vs size prior:
  // Increases smoothly with both maturity fraction and number of weigh-ins.
  const countFactor = Math.min(1, 0.52 + 0.18 * (valid.length - 1));
  const maturityFactor = Math.min(1, Math.pow(maxFrac / 0.68, 0.9));
  const baseTrust = spec.isCustom ? 0.68 : 0.74;
  const observationWeight = Math.min(
    0.96,
    Math.max(0.3, 0.24 + maturityFactor * countFactor * baseTrust)
  );

  // If the puppy is already past ~97% maturity, trust recent actual weight almost entirely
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
      : `Blending ${obsPct}% from ${valid.length} weigh-in${valid.length === 1 ? '' : 's'} with ${100 - obsPct}% ${spec.sizeLabel} size baseline (~${matPct}% mature at ${latest.ageWeeks.toFixed(1)} wk).`;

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
