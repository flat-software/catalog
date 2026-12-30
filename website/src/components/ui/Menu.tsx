import {Menu as BaseMenu} from "@base-ui/react/menu";
import tiwi from "tiwi";

//
// Re-exports & Styled Primitives.
//

export const MenuRoot = BaseMenu.Root;
export const MenuTrigger = BaseMenu.Trigger;
export const MenuPortal = BaseMenu.Portal;

export const MenuPositioner = tiwi(BaseMenu.Positioner)`
  z-50
  outline-none
`;

export const MenuPopup = tiwi(BaseMenu.Popup)`
  min-w-56
  w-max
  max-w-[calc(100vw-2rem)]
  origin-(--transform-origin)
  overflow-hidden
  rounded-[10px]
  border
  border-rule
  bg-panel
  p-1
  shadow-dialog
  backdrop-blur-md
  outline-none
  transition-[transform,opacity]
  duration-150
  ease-out
  data-starting-style:scale-[0.97]
  data-starting-style:opacity-0
  data-ending-style:scale-[0.97]
  data-ending-style:opacity-0
  data-ending-style:duration-100
  data-ending-style:ease-in
`;

export const MenuItem = tiwi(BaseMenu.Item)`
  flex
  w-full
  items-center
  gap-2.5
  rounded-md
  px-2.5
  py-2
  text-[13px]
  font-medium
  text-zinc-700
  outline-none
  select-none
  cursor-pointer
  transition-colors
  data-highlighted:bg-coral-50
  data-highlighted:text-zinc-950
  dark:text-zinc-200
  dark:data-highlighted:bg-coral-500/10
  dark:data-highlighted:text-zinc-50
  [&_svg]:shrink-0
`;

export const MenuSeparator = tiwi(BaseMenu.Separator)`
  my-1
  h-px
  bg-stone-200/80
  dark:bg-zinc-800
`;
