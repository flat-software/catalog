import {Switch as BaseSwitch} from "@base-ui/react/switch";
import type {ComponentProps, FC} from "react";
import tiwi from "tiwi";

//
// Props.
//

export type SwitchProps = ComponentProps<typeof BaseSwitch.Root>;

//
// Style.
//

const SwitchTrack = tiwi(BaseSwitch.Root)`
  relative
  inline-flex
  h-5.5
  w-10
  shrink-0
  cursor-pointer
  items-center
  rounded-full
  border
  border-transparent
  bg-stone-300
  p-0.5
  transition-colors
  duration-150
  outline-none
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-coral-500
  disabled:pointer-events-none
  disabled:opacity-50
  data-checked:bg-coral-600
  dark:bg-zinc-700
  dark:data-checked:bg-coral-500
`;

const SwitchThumb = tiwi(BaseSwitch.Thumb)`
  pointer-events-none
  block
  size-4
  rounded-full
  bg-white
  shadow-xs
  transition-transform
  duration-150
  ease-out
  translate-x-0
  data-checked:translate-x-4.5
`;

//
// Component.
//

export const Switch: FC<SwitchProps> = (props) => {
  return (
    <SwitchTrack {...props}>
      <SwitchThumb />
    </SwitchTrack>
  );
};
