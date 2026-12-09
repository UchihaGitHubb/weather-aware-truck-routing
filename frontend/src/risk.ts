export type RiskLevel = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel'

/** From safest to most dangerous. Used by the map, the cards, the list and the legend. */
export const RISK_LEVELS: RiskLevel[] = ['low', 'moderate', 'high', 'severe', 'no_travel']

/** Chosen to stay distinguishable with color blindness; the label always goes with the color. */
export const RISK: Record<RiskLevel, { label: string; color: string }> = {
  low: { label: 'Low', color: '#1a9e76' },
  moderate: { label: 'Moderate', color: '#edb200' },
  high: { label: 'High', color: '#e8701a' },
  severe: { label: 'Severe', color: '#c4213a' },
  no_travel: { label: 'No Travel', color: '#571a6b' },
}
