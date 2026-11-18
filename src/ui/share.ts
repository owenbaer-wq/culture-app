export function toast(msg: string) {
  window.dispatchEvent(new CustomEvent('toast', { detail: msg }))
}

export async function shareText(text: string) {
  try {
    if (navigator.share) {
      await navigator.share({ text })
      return
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return
  }
  try {
    await navigator.clipboard.writeText(text)
    toast('Copied to clipboard')
  } catch {
    toast('Could not share')
  }
}
