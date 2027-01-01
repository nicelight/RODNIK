export interface TelegramBackButton {
  show(): void
  hide(): void
  onClick(handler: () => void): void
  offClick(handler: () => void): void
}

export function bindTelegramBack(close: () => void) {
  const back = window.Telegram?.WebApp?.BackButton
  if (!back) return
  back.onClick(close)
  back.show()
  return () => {
    back.offClick(close)
    back.hide()
  }
}
