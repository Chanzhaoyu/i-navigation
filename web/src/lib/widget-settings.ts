const WIDGET_SETTINGS_EVENT = 'nav:open-widget-settings'
const WIDGET_SETTINGS_KEY = 'nav.widgets.open'

export function requestWidgetSettings() {
  sessionStorage.setItem(WIDGET_SETTINGS_KEY, '1')
  window.dispatchEvent(new Event(WIDGET_SETTINGS_EVENT))
}

export function consumeWidgetSettingsRequest() {
  const requested = sessionStorage.getItem(WIDGET_SETTINGS_KEY) === '1'
  sessionStorage.removeItem(WIDGET_SETTINGS_KEY)
  return requested
}

export function onWidgetSettingsRequested(listener: () => void) {
  window.addEventListener(WIDGET_SETTINGS_EVENT, listener)
  return () => window.removeEventListener(WIDGET_SETTINGS_EVENT, listener)
}
