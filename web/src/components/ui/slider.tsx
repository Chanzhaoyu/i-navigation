import { Slider as UiSlider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from '@ui-sdk/solid/slider'
import { omit, type ComponentProps } from 'solid-js'

export function Slider(props: ComponentProps<typeof UiSlider<number[]>> & { 'aria-label': string }) {
  const rest = omit(props, 'aria-label')
  return (
    <UiSlider {...rest}>
      <SliderControl>
        <SliderTrack>
          <SliderIndicator />
          <SliderThumb aria-label={props['aria-label']} />
        </SliderTrack>
      </SliderControl>
    </UiSlider>
  )
}
