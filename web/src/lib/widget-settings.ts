const requests = new EventTarget()
// A click can arrive before Home mounts; keep it only until Home handles it.
let pending = false

export function requestWidgetSettings() {
  pending = true
  requests.dispatchEvent(new Event('open'))
}

export function onWidgetSettingsRequested(listener: () => void) {
  const deliver = () => {
    if (!pending) return
    pending = false
    listener()
  }
  requests.addEventListener('open', deliver)
  deliver()
  return () => requests.removeEventListener('open', deliver)
}
