import {Collapsible as BaseCollapsible} from "@base-ui/react/collapsible";
import tiwi from "tiwi";

//
// Style.
//

export const CollapsibleRoot = tiwi(BaseCollapsible.Root)`
  block
`;

export const CollapsibleTrigger = tiwi(BaseCollapsible.Trigger)`
  inline-flex
  cursor-pointer
  items-center
  gap-1.5
  rounded-md
  text-sm
  font-medium
  text-coral-600
  hover:text-coral-700
  dark:text-coral-400
  dark:hover:text-coral-300
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-coral-500
  transition-colors
`;

export const CollapsiblePanel = tiwi(BaseCollapsible.Panel)`
  h-(--collapsible-panel-height)
  overflow-hidden
  transition-[height,opacity]
  duration-200
  ease-out
  data-starting-style:h-0
  data-starting-style:opacity-0
  data-ending-style:h-0
  data-ending-style:opacity-0
`;
