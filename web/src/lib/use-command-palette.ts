import { createSignal, onSettled } from 'solid-js'
export function useCommandPalette() {
  const [open, setOpen] = createSignal(false)

  onSettled(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return { get open() { return open() }, setOpen }
}
