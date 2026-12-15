/** Expense categories — keep in step with lib/ai/receipt.ts EXPENSE_CATEGORIES. */
export const EXPENSE_CATEGORIES = [
  'utilities',
  'repairs',
  'supplies',
  'council_tax',
  'insurance',
  'cleaning_supply',
  'other',
] as const

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

export const CATEGORY_LABEL: Record<string, string> = {
  utilities: 'Utilities',
  repairs: 'Repairs',
  supplies: 'Supplies',
  council_tax: 'Council tax',
  insurance: 'Insurance',
  cleaning_supply: 'Cleaning supplies',
  other: 'Other',
}

export const CATEGORY_OPTIONS = EXPENSE_CATEGORIES.map((value) => ({ value, label: CATEGORY_LABEL[value] }))
