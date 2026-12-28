import {Select as BaseSelect} from "@base-ui/react/select";
import {Check, ChevronDown} from "lucide-react";
import {type FC, type ReactNode} from "react";
import tiwi from "tiwi";
import {Button} from "./Button";

//
// Props.
//

export interface SelectProps<Value extends string> {
  readonly value: Value;
  readonly label: string;
  readonly selectedLabel: ReactNode;
  readonly leadingIcon?: ReactNode;
  readonly align?: "start" | "center" | "end";
  readonly children: ReactNode;
  readonly onValueChange: (value: Value) => void;
}

export interface SelectItemProps {
  readonly value: string;
  readonly children: ReactNode;
}

//
// Style.
//

const TriggerButton = tiwi(Button)`
  h-9
  gap-1.5
  px-2.5
  text-xs
  sm:text-xs
`;

const TriggerValue = tiwi(BaseSelect.Value)`
  truncate
`;

const TriggerIcon = tiwi(ChevronDown)`
  text-zinc-400
  dark:text-zinc-500
  transition-transform
  duration-150
  [[data-popup-open]_&]:rotate-180
`;

const SelectPositioner = tiwi(BaseSelect.Positioner)`
  z-50
  outline-none
`;

const SelectPopup = tiwi(BaseSelect.Popup)`
  min-w-(--anchor-width)
  w-max
  max-h-(--available-height)
  origin-(--transform-origin)
  overflow-hidden
  rounded-xl
  border
  border-stone-200/90
  bg-white/95
  p-1
  shadow-lg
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
  dark:border-zinc-800
  dark:bg-zinc-900/95
  dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)]
`;

const SelectList = tiwi(BaseSelect.List)`
  overflow-y-auto
  overscroll-contain
  outline-none
`;

const SelectItemRow = tiwi(BaseSelect.Item)`
  grid
  grid-cols-[minmax(0,1fr)_auto]
  items-center
  gap-3
  rounded-lg
  px-2.5
  py-1.5
  text-xs
  font-medium
  text-zinc-700
  outline-none
  select-none
  cursor-pointer
  transition-colors
  data-highlighted:bg-stone-100
  data-highlighted:text-zinc-950
  data-selected:text-zinc-950
  dark:text-zinc-300
  dark:data-highlighted:bg-zinc-800
  dark:data-highlighted:text-zinc-50
  dark:data-selected:text-zinc-50
`;

const SelectItemLabel = tiwi(BaseSelect.ItemText)`
  truncate
`;

const SelectItemCheck = tiwi(BaseSelect.ItemIndicator)`
  inline-flex
  items-center
  justify-center
  text-coral-600
  dark:text-coral-400
`;

//
// Item.
//

export const SelectItem: FC<SelectItemProps> = props => {
  const {value, children} = props;

  return (
    <SelectItemRow value={value}>
      <SelectItemLabel>{children}</SelectItemLabel>
      <SelectItemCheck>
        <Check size={14} />
      </SelectItemCheck>
    </SelectItemRow>
  );
};

//
// Component.
//

export function Select<Value extends string>(props: SelectProps<Value>): ReactNode {
  const {value, label, selectedLabel, leadingIcon, align = "end", children, onValueChange} = props;

  const handleValueChange = (nextValue: Value | null): void => {
    if (nextValue === null) {
      return;
    }
    onValueChange(nextValue);
  };

  return (
    <BaseSelect.Root<Value>
      value={value}
      modal={false}
      onValueChange={handleValueChange}
    >
      <BaseSelect.Trigger
        render={
          <TriggerButton
            variant="outline"
            size="sm"
            shape="pill"
            aria-label={label}
          />
        }
      >
        {leadingIcon}
        <TriggerValue>{selectedLabel}</TriggerValue>
        <TriggerIcon size={13} />
      </BaseSelect.Trigger>

      <BaseSelect.Portal>
        <SelectPositioner sideOffset={6} align={align} alignItemWithTrigger={false}>
          <SelectPopup>
            <SelectList>{children}</SelectList>
          </SelectPopup>
        </SelectPositioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
