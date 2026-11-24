import { Switch as UiSwitch, SwitchThumb } from '@ui-sdk/solid/switch'
import type { ComponentProps } from 'solid-js'

export function Switch(props: ComponentProps<typeof UiSwitch>) {
  return (
    <UiSwitch {...props}>
      <SwitchThumb />
    </UiSwitch>
  )
}
