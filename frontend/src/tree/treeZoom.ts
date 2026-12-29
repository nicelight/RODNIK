// Нормализуем единицы колеса в CSS-пиксели. 100 px дают шаг 5% дерева или 10% портрета.
export function wheelPixels(delta: number, mode: number) {
  return delta * (mode === 1 ? 16 : mode === 2 ? 800 : 1)
}

export function treeScale(current: number, delta: number) {
  return Math.max(.65, Math.min(1.6, current - delta / 2000))
}

export function portraitScale(current: number, delta: number) {
  return Math.max(.5, Math.min(2, current - delta / 1000))
}
