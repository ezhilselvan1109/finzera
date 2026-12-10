import type { CategoryTxType } from '../domain/CategoryPolicy';

export interface DefaultCategorySeedItem {
  readonly id: string;
  readonly parentId: string | null;
  readonly name: string;
  readonly txType: CategoryTxType;
  readonly iconName: string;
  readonly colorHex: string;
  readonly sortOrder: number;
}

export const DEFAULT_CATEGORY_SEED: ReadonlyArray<DefaultCategorySeedItem> = [
  // EXPENSE — Top-Level & Subcategories (2-level curated catalog)
  { id: 'cat_seed_exp_food', parentId: null, name: 'Food & Dining', txType: 'EXPENSE', iconName: 'coffee', colorHex: '#D97706', sortOrder: 10 },
  { id: 'cat_seed_exp_food_groceries', parentId: 'cat_seed_exp_food', name: 'Groceries', txType: 'EXPENSE', iconName: 'shoppingBag', colorHex: '#D97706', sortOrder: 11 },
  { id: 'cat_seed_exp_food_restaurants', parentId: 'cat_seed_exp_food', name: 'Restaurants', txType: 'EXPENSE', iconName: 'coffee', colorHex: '#D97706', sortOrder: 12 },

  { id: 'cat_seed_exp_housing', parentId: null, name: 'Housing & Utilities', txType: 'EXPENSE', iconName: 'home', colorHex: '#6D28D9', sortOrder: 20 },
  { id: 'cat_seed_exp_housing_rent', parentId: 'cat_seed_exp_housing', name: 'Rent & Maintenance', txType: 'EXPENSE', iconName: 'home', colorHex: '#6D28D9', sortOrder: 21 },
  { id: 'cat_seed_exp_housing_bills', parentId: 'cat_seed_exp_housing', name: 'Electricity & Internet', txType: 'EXPENSE', iconName: 'zap', colorHex: '#6D28D9', sortOrder: 22 },

  { id: 'cat_seed_exp_transport', parentId: null, name: 'Transport', txType: 'EXPENSE', iconName: 'car', colorHex: '#2563EB', sortOrder: 30 },
  { id: 'cat_seed_exp_transport_fuel', parentId: 'cat_seed_exp_transport', name: 'Fuel & Charging', txType: 'EXPENSE', iconName: 'car', colorHex: '#2563EB', sortOrder: 31 },
  { id: 'cat_seed_exp_transport_transit', parentId: 'cat_seed_exp_transport', name: 'Transit & Rides', txType: 'EXPENSE', iconName: 'car', colorHex: '#2563EB', sortOrder: 32 },

  { id: 'cat_seed_exp_shopping', parentId: null, name: 'Shopping', txType: 'EXPENSE', iconName: 'shoppingBag', colorHex: '#DB2777', sortOrder: 40 },
  { id: 'cat_seed_exp_shopping_essentials', parentId: 'cat_seed_exp_shopping', name: 'Clothing & Gear', txType: 'EXPENSE', iconName: 'shoppingBag', colorHex: '#DB2777', sortOrder: 41 },
  { id: 'cat_seed_exp_shopping_electronics', parentId: 'cat_seed_exp_shopping', name: 'Electronics', txType: 'EXPENSE', iconName: 'zap', colorHex: '#DB2777', sortOrder: 42 },

  { id: 'cat_seed_exp_health', parentId: null, name: 'Health & Fitness', txType: 'EXPENSE', iconName: 'heart', colorHex: '#DC2626', sortOrder: 50 },
  { id: 'cat_seed_exp_health_medical', parentId: 'cat_seed_exp_health', name: 'Medical & Pharmacy', txType: 'EXPENSE', iconName: 'heart', colorHex: '#DC2626', sortOrder: 51 },

  { id: 'cat_seed_exp_entertainment', parentId: null, name: 'Entertainment', txType: 'EXPENSE', iconName: 'film', colorHex: '#9333EA', sortOrder: 60 },
  { id: 'cat_seed_exp_entertainment_subs', parentId: 'cat_seed_exp_entertainment', name: 'Streaming & Media', txType: 'EXPENSE', iconName: 'film', colorHex: '#9333EA', sortOrder: 61 },

  { id: 'cat_seed_exp_education', parentId: null, name: 'Education', txType: 'EXPENSE', iconName: 'book', colorHex: '#4338CA', sortOrder: 70 },
  { id: 'cat_seed_exp_travel', parentId: null, name: 'Travel', txType: 'EXPENSE', iconName: 'globe', colorHex: '#0F766E', sortOrder: 80 },
  { id: 'cat_seed_exp_gifts', parentId: null, name: 'Gifts & Donations', txType: 'EXPENSE', iconName: 'gift', colorHex: '#059669', sortOrder: 90 },
  { id: 'cat_seed_exp_other', parentId: null, name: 'Other Expense', txType: 'EXPENSE', iconName: 'category', colorHex: '#475569', sortOrder: 100 },

  // INCOME — Top-Level & Subcategories
  { id: 'cat_seed_inc_salary', parentId: null, name: 'Salary', txType: 'INCOME', iconName: 'briefcase', colorHex: '#059669', sortOrder: 10 },
  { id: 'cat_seed_inc_salary_monthly', parentId: 'cat_seed_inc_salary', name: 'Monthly Pay', txType: 'INCOME', iconName: 'briefcase', colorHex: '#059669', sortOrder: 11 },
  { id: 'cat_seed_inc_salary_bonus', parentId: 'cat_seed_inc_salary', name: 'Bonus', txType: 'INCOME', iconName: 'trendingUp', colorHex: '#059669', sortOrder: 12 },

  { id: 'cat_seed_inc_freelance', parentId: null, name: 'Business & Freelance', txType: 'INCOME', iconName: 'layers', colorHex: '#0F766E', sortOrder: 20 },
  { id: 'cat_seed_inc_investments', parentId: null, name: 'Investments', txType: 'INCOME', iconName: 'trendingUp', colorHex: '#2563EB', sortOrder: 30 },
  { id: 'cat_seed_inc_investments_dividends', parentId: 'cat_seed_inc_investments', name: 'Dividends & Interest', txType: 'INCOME', iconName: 'trendingUp', colorHex: '#2563EB', sortOrder: 31 },

  { id: 'cat_seed_inc_gifts', parentId: null, name: 'Gifts & Cashback', txType: 'INCOME', iconName: 'gift', colorHex: '#6D28D9', sortOrder: 40 },
  { id: 'cat_seed_inc_other', parentId: null, name: 'Other Income', txType: 'INCOME', iconName: 'wallet', colorHex: '#475569', sortOrder: 50 },
];
