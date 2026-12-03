import type { PantryItem } from '../types';

export function proteinIn(grams: number, per100G: number | null): number | null {
  // Match the precision of a portion recorded by the planner.
  return per100G === null ? null : Math.round(grams * per100G * 10) / 1000;
}

const gramsFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });
export function gramLabel(grams: number): string {
  return gramsFormat.format(grams) + ' g';
}

export function proteinPer100(proteinG: number, labelWeightG: number): number | null {
  if (
    !Number.isFinite(proteinG) ||
    !Number.isFinite(labelWeightG) ||
    labelWeightG <= 0 ||
    proteinG < 0 ||
    proteinG > labelWeightG
  )
    return null;
  const result = Math.round((proteinG * 100_000) / labelWeightG) / 1000;
  return result === 0 && proteinG > 0 ? null : result;
}

export interface MealPortion {
  item: PantryItem;
  grams: number;
  proteinG: number;
}

/** Each suggestion uses up to one of the person's own serving sizes for each food. */
export function nextPortions(pantry: PantryItem[], gapG: number): MealPortion[] {
  if (!Number.isFinite(gapG) || gapG <= 0) return [];
  const portions: MealPortion[] = [];
  for (const item of pantry) {
    const grams = Math.min(item.servingG, item.quantityG);
    const proteinG = proteinIn(grams, item.proteinPer100G);
    if (grams > 0 && proteinG !== null && proteinG > 0) portions.push({ item, grams, proteinG });
  }
  portions.sort((a, b) => a.proteinG - b.proteinG || a.item.name.localeCompare(b.item.name));
  const single = portions.find((portion) => portion.proteinG + 0.000001 >= gapG);
  if (single) return [single];
  if (portions.length < 2) return portions;

  // Prefer the closest pair that covers the gap. If none fits, show how far
  // the two most useful portions get instead of assuming extra stock.
  let low = 0;
  let high = portions.length - 1;
  let best = [portions[high], portions[high - 1]];
  let bestTotal = Infinity;
  while (low < high) {
    const total = portions[low].proteinG + portions[high].proteinG;
    if (total + 0.000001 < gapG) {
      low++;
    } else {
      if (total < bestTotal) {
        best = [portions[high], portions[low]];
        bestTotal = total;
      }
      high--;
    }
  }
  return best;
}
