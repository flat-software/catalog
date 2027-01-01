import {Button as BaseUIButton} from "@base-ui/react/button";
import {type ComponentProps, type FC, type ReactElement, type ReactNode, type Ref} from "react";
import tiwi from "tiwi";

//
// Props.
//

export type ButtonVariant = "primary" | "secondary" | "solid" | "outline" | "ghost";
export type ButtonSize = "sm" | "md" | "lg" | "icon" | "iconSm";
export type ButtonShape = "default" | "rounded" | "pill";

type BaseButtonProps = ComponentProps<typeof BaseUIButton>;

export interface ButtonBaseProps extends Omit<BaseButtonProps, "ref"> {
  readonly ref?: Ref<HTMLElement>;
}

export interface ButtonProps extends Omit<ButtonBaseProps, "render"> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly shape?: ButtonShape;
  readonly render?: ReactElement;
  readonly children?: ReactNode;
}

//
// Style.
//

const ButtonBaseLayout = tiwi(BaseUIButton)`
  inline-flex
  cursor-pointer
  items-center
  justify-center
  outline-none
  transition-colors
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-coral-500
  disabled:pointer-events-none
  disabled:opacity-50
`;

const ButtonLayout = tiwi(ButtonBaseLayout)`
  font-medium
  whitespace-nowrap
  max-w-full
  shrink-0
  [&_svg]:shrink-0

  ${{
    $defaultVariants: {
      variant: "secondary",
      size: "md",
      shape: "default",
    },
    variant: {
      primary: `action-primary font-semibold`,
      secondary: `
        border
        border-black/[0.11]
        bg-panel
        text-ink
        shadow-[0_1px_2px_rgb(20_18_15/6%)]
        hover:bg-[#f5f4ef]
        hover:border-black/[0.16]
        dark:border-white/[0.10]
        dark:bg-white/[0.07]
        dark:shadow-none
        dark:hover:bg-white/[0.12]
        dark:hover:border-white/[0.14]
      `,
      solid: `
        bg-zinc-950
        text-white
        hover:bg-zinc-800
        dark:bg-zinc-100
        dark:text-zinc-950
        dark:hover:bg-white
      `,
      outline: `border border-rule bg-panel text-ink hover:bg-wash`,
      ghost: `text-muted hover:bg-black/[0.06] hover:text-ink dark:hover:bg-white/[0.08]`,
    },
    size: {
      sm: `
        h-8
        gap-1.5
        px-3
        text-xs
      `,
      md: `
        h-9
        gap-1.5
        px-3.5
        text-[13px]
      `,
      lg: `
        h-10
        gap-1.5
        px-4
        text-sm
      `,
      icon: `
        size-8.5
      `,
      iconSm: `
        size-7.5
      `,
    },
    shape: {
      default: `rounded-[7px]`,
      rounded: `rounded-[7px]`,
      pill: `rounded-full`,
    },
  }}
`;

//
// Component.
//

export const ButtonBase: FC<ButtonBaseProps> = props => {
  const {render, nativeButton, type, ...rest} = props;
  const isNativeButton = nativeButton ?? render === undefined;

  // `rest` carries extra attributes when Base UI composes a trigger or close
  // control by cloning this element (`aria-haspopup`, `aria-controls`,
  // `data-popup-open`, event handlers). Forwarding `rest` keeps composition intact.
  return (
    <ButtonBaseLayout
      {...rest}
      render={render}
      nativeButton={isNativeButton}
      type={isNativeButton ? (type ?? "button") : type}
    />
  );
};

export const Button: FC<ButtonProps> = props => {
  const {variant, size, shape, render, nativeButton, type, ...rest} = props;
  const isNativeButton = nativeButton ?? render === undefined;

  return (
    <ButtonLayout
      {...rest}
      $variant={variant}
      $size={size}
      $shape={shape}
      render={render}
      nativeButton={isNativeButton}
      type={isNativeButton ? (type ?? "button") : type}
    />
  );
};
