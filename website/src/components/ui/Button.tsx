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
  shrink-0
  [&_svg]:shrink-0

  ${{
    $defaultVariants: {
      variant: "secondary",
      size: "md",
      shape: "default",
    },
    variant: {
      primary: `
        border
        border-coral-700/70
        bg-coral-600
        text-white
        hover:bg-coral-700
        dark:border-coral-400/50
        dark:bg-coral-600
        dark:hover:bg-coral-500
      `,
      secondary: `
        border
        border-stone-300/90
        bg-stone-50
        text-zinc-800
        hover:bg-stone-100
        dark:border-zinc-700
        dark:bg-zinc-800/80
        dark:text-zinc-100
        dark:hover:bg-zinc-800
      `,
      solid: `
        bg-zinc-950
        text-white
        shadow-xs
        hover:bg-zinc-800
        dark:bg-zinc-100
        dark:text-zinc-950
        dark:hover:bg-white
      `,
      outline: `
        border
        border-stone-200
        bg-white
        text-zinc-700
        hover:border-stone-300
        hover:bg-stone-50
        dark:border-zinc-800
        dark:bg-zinc-900
        dark:text-zinc-200
        dark:hover:border-zinc-700
        dark:hover:bg-zinc-800
      `,
      ghost: `
        text-zinc-500
        hover:bg-stone-100
        hover:text-zinc-900
        dark:text-zinc-400
        dark:hover:bg-zinc-800
        dark:hover:text-zinc-100
      `,
    },
    size: {
      sm: `
        h-9
        gap-1.5
        px-3.5
        text-xs
        sm:text-sm
      `,
      md: `
        h-10
        gap-1.5
        px-4
        text-sm
      `,
      lg: `
        h-11
        gap-1.5
        px-4
        text-sm
      `,
      icon: `
        size-9
      `,
      iconSm: `
        size-8
      `,
    },
    shape: {
      default: `rounded-xl`,
      rounded: `rounded-lg`,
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
