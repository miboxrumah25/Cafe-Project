import { CatalogItem, FoodSubCategory } from '../types';

export const FOOD_SUBCATEGORIES: FoodSubCategory[] = [
  'BUBUR & KUPAT',
  'ANEKA NASI',
  'ANEKA MIE',
  'ANEKA BASO',
  'ANEKA CEMILAN',
];

export const FOOD_CATEGORY_CONFIG: Record<
  FoodSubCategory,
  { label: string; dot: string; hover: string; countBadge: string }
> = {
  'BUBUR & KUPAT': {
    label: 'Bubur & Kupat',
    dot: 'bg-amber-500',
    hover: 'hover:border-amber-500',
    countBadge: 'bg-amber-100 text-amber-800',
  },
  'ANEKA NASI': {
    label: 'Aneka Nasi',
    dot: 'bg-orange-500',
    hover: 'hover:border-orange-500',
    countBadge: 'bg-orange-100 text-orange-800',
  },
  'ANEKA MIE': {
    label: 'Aneka Mie',
    dot: 'bg-emerald-500',
    hover: 'hover:border-emerald-500',
    countBadge: 'bg-emerald-100 text-emerald-800',
  },
  'ANEKA BASO': {
    label: 'Aneka Baso',
    dot: 'bg-rose-500',
    hover: 'hover:border-rose-500',
    countBadge: 'bg-rose-100 text-rose-800',
  },
  'ANEKA CEMILAN': {
    label: 'Aneka Cemilan',
    dot: 'bg-purple-500',
    hover: 'hover:border-purple-500',
    countBadge: 'bg-purple-100 text-purple-800',
  },
};

export function getFoodSubCategory(name: string, explicitSubCategory?: string): FoodSubCategory {
  if (explicitSubCategory && FOOD_SUBCATEGORIES.includes(explicitSubCategory as FoodSubCategory)) {
    return explicitSubCategory as FoodSubCategory;
  }
  const upper = (name || '').trim().toUpperCase();
  if (upper.includes('BUBUR') || upper.includes('KUPAT') || upper.includes('LONTONG')) {
    return 'BUBUR & KUPAT';
  }
  if (upper.includes('NASI')) {
    return 'ANEKA NASI';
  }
  if (upper.includes('MIE') || upper.includes('MIA')) {
    return 'ANEKA MIE';
  }
  if (upper.includes('BASO') || upper.includes('BAKSO')) {
    return 'ANEKA BASO';
  }
  // Default food category for snacks, risol, pisang, french fries, etc.
  return 'ANEKA CEMILAN';
}

export function getItemCategoryLabel(item: CatalogItem): string {
  if (item.category === 'minuman') return 'Minuman';
  return item.subCategory || getFoodSubCategory(item.name, item.subCategory);
}
