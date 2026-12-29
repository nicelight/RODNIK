// Варианты для сравнения. Утверждённые значения живут отдельно в rodnik-preferences.json.
export const rules = {
  palette: ['honey', 'spring', 'leaf'],
  light: { min: 15, max: 90, step: 1 },
  type: ['serif', 'sans'],
  text: { min: 16, max: 22, step: 1 },
  size: { min: 75, max: 115, step: 1 },
  overlap: { min: 5, max: 38, step: 1 },
  line: { min: 10, max: 35, step: 1 },
  glow: { min: 0, max: 100, step: 1 },
  leading: { min: 135, max: 185, step: 1 },
  cardWidth: { min: 32, max: 48, step: 1 },
  sheetHeight: { min: 52, max: 82, step: 1 },
  framing: ['wide', 'full'],
}

// Ранее сохранённое оформление могло ещё не содержать проб карточки.
export const cardDefaults = { cardWidth: 38, sheetHeight: 62, framing: 'wide' }

export const baseline = {
  palette: 'honey', light: 51, type: 'serif', text: 18,
  size: 100, overlap: 38, line: 18, glow: 45, leading: 155,
  ...cardDefaults,
}
