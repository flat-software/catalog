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
  readonly surface?: boolean;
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
  gap-1.5
  px-2!
  text-[13px]
  ${{
    surface: {
      true: `bg-panel text-muted shadow-[var(--surface-shadow)] hover:bg-stone-50 hover:text-ink hover:shadow-[var(--surface-shadow-hover)] data-popup-open:bg-stone-50! data-popup-open:text-ink! data-popup-open:shadow-[var(--surface-shadow-hover)]! dark:hover:bg-(--hover-panel) dark:data-popup-open:bg-(--hover-panel)!`,
      false: `hover:bg-black/[0.06] data-popup-open:bg-black/[0.06]! data-popup-open:text-ink! dark:hover:bg-white/[0.08] dark:data-popup-open:bg-white/[0.08]!`,
    },
  }}
`;

const TriggerValue = tiwi(BaseSelect.Value)`
  truncate
  leading-snug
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
  rounded-md
  px-2.5
  py-1.5
  text-[13px]
  font-normal
  text-zinc-700
  outline-none
  select-none
  cursor-pointer
  transition-colors
  data-highlighted:bg-coral-50
  data-highlighted:text-zinc-950
  data-selected:font-medium
  data-selected:text-zinc-950
  dark:text-zinc-300
  dark:data-highlighted:bg-coral-500/10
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
  const {
    value,
    label,
    selectedLabel,
    leadingIcon,
    align = "end",
    surface = false,
    children,
    onValueChange,
  } = props;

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
            variant="ghost"
            size="sm"
            $surface={surface ? "true" : "false"}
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
