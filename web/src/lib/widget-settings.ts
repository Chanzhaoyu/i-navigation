const requests = new EventTarget()
// 点击可能早于首页挂载，先存着，等首页取走一次。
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
