/** 1500 → "1.5 L", 2000 → "2 L", 1250 → "1.25 L". */
export function formatLitres(ml: number): string {
  const decimals = ml % 1000 === 0 ? 0 : ml % 100 === 0 ? 1 : 2;
  return `${(ml / 1000).toFixed(decimals)} L`;
}

export const WATER_PRESETS = [
  { ml: 150, label: 'Glass' },
  { ml: 250, label: 'Cup' },
  { ml: 500, label: 'Bottle' },
] as const;
