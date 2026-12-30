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
        bg-zinc-950/35 dark:bg-black/60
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
  max-h-[88dvh]
  w-[calc(100vw-1.5rem)]
  max-w-xl
  flex-col
  overflow-hidden
  rounded-[10px]
  bg-panel
  text-ink
  shadow-dialog
  ring-1
  ring-rule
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
  gap-3
  px-4
  sm:px-6
  py-4
  border-b border-rule
`;

export const DialogBody = tiwi.div`
  flex-1
  overflow-y-auto
  overscroll-contain
  px-4
  sm:px-6
  py-5
`;

export const DialogFooter = tiwi.div`
  flex
  justify-end
  gap-2
  border-t
  border-rule
  bg-canvas/70
  px-4
  sm:px-6
  py-3
`;

export const DialogTitle = tiwi(BaseDialog.Title)`
  text-lg
  leading-tight
  font-semibold
  tracking-tight
`;

export const DialogDescription = tiwi(BaseDialog.Description)`
  text-sm
  leading-relaxed
  text-muted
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
