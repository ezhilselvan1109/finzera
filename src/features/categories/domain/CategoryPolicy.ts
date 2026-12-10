import { z } from 'zod';
import { DomainRuleError, ValidationError } from '@core/errors/AppError';

export type CategoryTxType = 'EXPENSE' | 'INCOME';

export interface CategoryRecord {
  readonly id: string;
  readonly parentId: string | null;
  readonly name: string;
  readonly txType: CategoryTxType;
  readonly iconName: string;
  readonly colorHex: string;
  readonly sortOrder: number;
  readonly isSystem: boolean;
  readonly isArchived: boolean;
  readonly archivedAtUtc: string | null;
  readonly createdAtUtc: string;
  readonly updatedAtUtc: string;
}

export interface CategoryTreeNode {
  readonly category: CategoryRecord;
  readonly children: readonly CategoryRecord[];
}

export interface CategoryReferenceCounts {
  readonly transactions: number;
  readonly transactionSplits: number;
  readonly budgetCategories: number;
  readonly scheduledTransactions: number;
  readonly activeScheduledTransactions: number;
  readonly subscriptions: number;
}

export interface CategoryFormValues extends Record<string, unknown> {
  name: string;
  txType: CategoryTxType;
  parentId: string | null;
  iconName: string;
  colorHex: string;
}

export const CATEGORY_ICON_OPTIONS = [
  'shoppingBag',
  'coffee',
  'car',
  'home',
  'heart',
  'film',
  'book',
  'globe',
  'gift',
  'briefcase',
  'zap',
  'trendingUp',
  'wallet',
  'bank',
  'layers',
  'category',
] as const;

export const CATEGORY_COLOR_SWATCHES = [
  '#6D28D9',
  '#4338CA',
  '#2563EB',
  '#0F766E',
  '#059669',
  '#D97706',
  '#DC2626',
  '#DB2777',
  '#9333EA',
  '#475569',
] as const;

export const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export const categoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Category name is required.')
    .max(40, 'Category name must be 40 characters or fewer.'),
  txType: z.enum(['EXPENSE', 'INCOME']),
  parentId: z.string().nullable(),
  iconName: z.string().trim().min(1, 'Select an icon.'),
  colorHex: z
    .string()
    .trim()
    .regex(HEX_COLOR_RE, 'Color must be a 6-digit hex code (e.g. #6D28D9).'),
});

export function normalizeCategoryName(rawName: string): string {
  const trimmed = rawName.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 1 || trimmed.length > 40) {
    throw new ValidationError('Category name must be between 1 and 40 characters.');
  }
  return trimmed;
}

export function normalizeHexColor(rawHex: string): string {
  const trimmed = rawHex.trim();
  if (!HEX_COLOR_RE.test(trimmed)) {
    throw new ValidationError('Color must be a valid 6-digit hex code (e.g. #6D28D9).');
  }
  return trimmed.toUpperCase();
}

export function assertValidCategoryHierarchy(params: {
  readonly categoryId?: string;
  readonly parentId: string | null;
  readonly txType: CategoryTxType;
  readonly existingCategories: readonly CategoryRecord[];
}): void {
  const { categoryId, parentId, txType, existingCategories } = params;

  if (categoryId && parentId !== null && parentId === categoryId) {
    throw new ValidationError('A category cannot be its own parent (circular hierarchy).');
  }

  if (categoryId && existingCategories.some((c) => c.parentId === categoryId) && parentId !== null) {
    throw new ValidationError(
      'A category with existing subcategories cannot become a subcategory (max hierarchy depth is 2).'
    );
  }

  if (parentId === null) {
    return;
  }

  const parent = existingCategories.find((c) => c.id === parentId);
  if (!parent) {
    throw new DomainRuleError('Selected parent category was not found.');
  }

  if (parent.parentId !== null) {
    throw new ValidationError('Subcategories cannot exceed 2 levels of hierarchy.');
  }

  if (parent.txType !== txType) {
    throw new ValidationError(
      `Parent category is ${parent.txType}; subcategory must match its parent type.`
    );
  }

  if (parent.isArchived) {
    throw new ValidationError('Cannot assign a subcategory under an archived parent category.');
  }
}

export function computeCategoryReferenceTotal(refs: CategoryReferenceCounts): number {
  return (
    refs.transactions +
    refs.transactionSplits +
    refs.budgetCategories +
    refs.scheduledTransactions +
    refs.subscriptions
  );
}

export function buildCategoryTree(
  categories: readonly CategoryRecord[],
  options: { readonly txType?: CategoryTxType; readonly includeArchived?: boolean } = {}
): CategoryTreeNode[] {
  const includeArchived = options.includeArchived ?? false;
  const byType = options.txType
    ? categories.filter((c) => c.txType === options.txType)
    : categories;
  const visible = includeArchived ? byType : byType.filter((c) => !c.isArchived);

  const sortFn = (a: CategoryRecord, b: CategoryRecord) =>
    a.sortOrder !== b.sortOrder ? a.sortOrder - b.sortOrder : a.name.localeCompare(b.name);

  const parents = visible.filter((c) => c.parentId === null).sort(sortFn);
  const childrenByParent = new Map<string, CategoryRecord[]>();

  for (const cat of visible) {
    if (cat.parentId !== null) {
      const bucket = childrenByParent.get(cat.parentId) ?? [];
      bucket.push(cat);
      childrenByParent.set(cat.parentId, bucket);
    }
  }

  return parents.map((parent) => ({
    category: parent,
    children: (childrenByParent.get(parent.id) ?? []).sort(sortFn),
  }));
}
