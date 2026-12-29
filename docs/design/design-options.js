// Варианты для сравнения. Утверждённые значения живут отдельно в rodnik-preferences.json.
export const rules = {
  palette: ['honey', 'spring', 'leaf'],
  light: { min: 15, max: 90, step: 1 },
  type: ['serif', 'sans'],
  text: { min: 16, max: 22, step: 1 },
  size: { min: 75, max: 115, step: 1 },
  overlap: { min: 5, max: 25, step: 1 },
  line: { min: 10, max: 35, step: 1 },
  glow: { min: 0, max: 100, step: 1 },
  leading: { min: 135, max: 185, step: 1 },
}

export const baseline = {
  palette: 'honey', light: 51, type: 'serif', text: 18,
  size: 100, overlap: 14, line: 18, glow: 45, leading: 155,
}
