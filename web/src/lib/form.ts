import { createSignal, untrack } from 'solid-js'
import type { z } from 'zod'

type FieldErrors<V> = Partial<Record<keyof V, string>>

export function createForm<V extends Record<string, unknown>>(options: {
  schema: () => z.ZodType<V>
  initial: () => V
}) {
  const [values, setValues] = createSignal(untrack(options.initial) as Exclude<V, Function>)
  const [errors, setErrors] = createSignal({} as Exclude<FieldErrors<V>, Function>)
  const [submitting, setSubmitting] = createSignal(false)
  let inFlight = false

  function validate(values: V) {
    const result = options.schema().safeParse(values)
    const errors: FieldErrors<V> = {}
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof V
        errors[key] ??= issue.message
      }
    }
    return { result, errors }
  }

  function setValue<K extends keyof V>(name: K, value: V[K], validateField = false) {
    const next = { ...values(), [name]: value }
    setValues(() => next)
    if (validateField || errors()[name]) {
      const message = validate(next).errors[name]
      setErrors((previous) => ({ ...previous, [name]: message }))
    }
  }

  function field<K extends keyof V & string>(name: K) {
    return {
      name,
      get value() {
        return String(values()[name] ?? '')
      },
      onValueChange: (value: string) => setValue(name, value as V[K]),
    }
  }

  function submit(save: (values: V) => void | Promise<void>, onInvalid?: (errors: FieldErrors<V>) => void) {
    return async (event: SubmitEvent) => {
      event.preventDefault()
      if (inFlight) return
      const validation = validate(values())
      setErrors(() => validation.errors)
      if (!validation.result.success) {
        onInvalid?.(validation.errors)
        const form = event.currentTarget
        if (form instanceof HTMLFormElement) {
          const firstInvalid = Object.keys(validation.errors)[0]
          const control = form.elements.namedItem(firstInvalid)
          if (control instanceof HTMLElement) control.focus()
        }
        return
      }
      inFlight = true
      setSubmitting(true)
      try {
        await save(validation.result.data)
      } finally {
        inFlight = false
        setSubmitting(false)
      }
    }
  }

  return { values, errors, submitting, setValue, field, submit, clearErrors: () => setErrors({}) }
}
