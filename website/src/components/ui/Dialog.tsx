import {Dialog as BaseDialog} from "@base-ui/react/dialog";
import {type ComponentProps, type FC, type ReactNode} from "react";
import tiwi from "tiwi";
import {Button} from "./Button";

//
// Props.
//

export interface DialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly children: ReactNode;
}

export interface BareDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly ariaLabel: string;
  readonly children: ReactNode;
}

export type DialogCloseProps = ComponentProps<typeof BaseDialog.Close>;

//
// Style.
//

const Backdrop = tiwi(BaseDialog.Backdrop)`
  fixed
  inset-0
  z-50
  transition-opacity
  duration-150
  ease-out
  data-starting-style:opacity-0
  data-ending-style:opacity-0
  data-ending-style:duration-120
  data-ending-style:ease-in

  ${{
    $defaultVariants: {
      tone: "default",
    },
    tone: {
      default: `
        bg-black/60
        backdrop-blur-xs
      `,
      dark: `
        bg-black/90
        backdrop-blur-sm
      `,
    },
  }}
`;

const PopupBase = tiwi(BaseDialog.Popup)`
  fixed
  z-50
  outline-none
  transition-[transform,opacity]
  duration-150
  ease-out
  data-starting-style:scale-[0.98]
  data-starting-style:opacity-0
  data-ending-style:scale-[0.98]
  data-ending-style:opacity-0
  data-ending-style:duration-120
  data-ending-style:ease-in
`;

const Popup = tiwi(PopupBase)`
  top-1/2
  left-1/2
  -translate-x-1/2
  -translate-y-1/2
  flex
  max-h-[85vh]
  w-[calc(100vw-2rem)]
  max-w-2xl
  flex-col
  overflow-hidden
  rounded-2xl
  border
  border-stone-200
  bg-white
  text-zinc-900
  shadow-2xl
  dark:border-zinc-800
  dark:bg-zinc-900
  dark:text-zinc-100
`;

const BarePopup = tiwi(PopupBase)`
  inset-0
  flex
  items-center
  justify-center
  p-4
  sm:p-8
  pointer-events-none
`;

export const DialogHeader = tiwi.div`
  flex
  items-center
  justify-between
  gap-4
  border-b
  border-stone-200
  px-5
  py-4
  dark:border-zinc-800
`;

export const DialogBody = tiwi.div`
  flex-1
  overflow-y-auto
  bg-stone-50/60
  px-5
  py-4
  dark:bg-zinc-950/40
`;

export const DialogFooter = tiwi.div`
  flex
  justify-end
  gap-2
  border-t
  border-stone-200
  px-5
  py-3
  dark:border-zinc-800
`;

export const DialogTitle = tiwi(BaseDialog.Title)`
  truncate
  text-base
  font-semibold
  tracking-tight
  text-zinc-950
  dark:text-zinc-50
`;

export const DialogDescription = tiwi(BaseDialog.Description)`
  text-sm
  leading-relaxed
  text-zinc-600
  dark:text-zinc-300
`;

//
// Component.
//

export const Dialog: FC<DialogProps> = props => {
  const {open, onOpenChange, children} = props;

  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <Backdrop $tone="default" />
        <Popup>{children}</Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
};

export const BareDialog: FC<BareDialogProps> = props => {
  const {open, onOpenChange, ariaLabel, children} = props;

  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <Backdrop $tone="dark" />
        <BarePopup aria-label={ariaLabel}>{children}</BarePopup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
};

export const DialogClose: FC<DialogCloseProps> = props => {
  const {render, children, ...rest} = props;

  return (
    <BaseDialog.Close
      {...rest}
      render={render ?? <Button variant="secondary" size="sm" />}
    >
      {children}
    </BaseDialog.Close>
  );
};
