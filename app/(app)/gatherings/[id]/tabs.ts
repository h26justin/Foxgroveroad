export type Tab = 'plan' | 'guests' | 'meals' | 'lists'
export const TABS: { key: Tab; label: string }[] = [
  { key: 'plan', label: 'Day plan' },
  { key: 'guests', label: 'Guests' },
  { key: 'meals', label: 'Meals and tables' },
  { key: 'lists', label: 'Lists' },
]
