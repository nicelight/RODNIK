export const portraitMime = new Set(['image/jpeg','image/png','image/gif'])
export const portraitMaxSize = 32 * 1024 * 1024

export function portraitURL(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
  } catch { return false }
}

export async function loadPortraitImage(link: unknown, signal: AbortSignal): Promise<Blob> {
  if (!portraitURL(link)) throw new Error('invalid portrait URL')
  const response = await fetch(link, { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store', signal })
  if (!response.ok) throw new Error('image unavailable')
  const blob = await response.blob()
  if (!portraitMime.has(blob.type)) throw new Error('invalid image')
  return blob
}
