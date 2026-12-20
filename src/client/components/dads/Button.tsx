// Adapted from digital-go-jp/design-system-example-components-react (MIT). See public/dads-license.txt.
import type { ComponentProps } from "react";
import { Slot } from "./Slot";

export type ButtonVariant = "solid-fill" | "outline" | "danger";
export type ButtonSize = "lg" | "md" | "sm" | "xs";

export const buttonBaseStyle = `
  flex items-center [:where(&)]:justify-center [:where(&)]:gap-x-1 [:where(&)]:w-fit max-w-full
  underline-offset-[calc(3/16*1rem)]
  focus-visible:outline focus-visible:outline-4 focus-visible:outline-black focus-visible:outline-offset-[calc(2/16*1rem)] focus-visible:ring-[calc(2/16*1rem)] focus-visible:ring-yellow-300
  disabled:pointer-events-none disabled:forced-colors:border-[GrayText] disabled:forced-colors:text-[GrayText]
`;

export const buttonVariantStyle: { [key in ButtonVariant]: string } = {
  "solid-fill": `
    border-4
    border-double
    border-transparent
    bg-key-900
    text-white
    hover:bg-key-1000
    hover:underline
    active:bg-key-1200
    active:underline
    disabled:bg-solid-gray-300
    disabled:text-solid-gray-50
  `,
  outline: `
    border
    border-current
    bg-white
    text-key-900
    hover:bg-key-200
    hover:text-key-1000
    hover:underline
    active:bg-key-300
    active:text-key-1200
    active:underline
    disabled:bg-white
    disabled:text-solid-gray-300
  `,
  danger: `
    border border-current bg-white text-danger
    hover:bg-[#fff0f2] hover:underline
    disabled:text-solid-gray-420
  `,
};

export const buttonSizeStyle: { [key in ButtonSize]: string } = {
  lg: "min-w-[calc(136/16*1rem)] min-h-14 rounded-lg [:where(&)]:px-4 data-[variant=solid-fill]:px-3 py-3 text-base [:where(&)]:leading-none font-bold",
  md: "[:where(&)]:min-w-24 min-h-12 rounded-lg [:where(&)]:px-4 data-[variant=solid-fill]:px-3 py-2 text-base [:where(&)]:leading-none font-bold",
  sm: "relative min-w-20 min-h-9 rounded-md px-3 data-[variant=solid-fill]:px-2 py-0.5 text-base [:where(&)]:leading-none font-bold after:absolute after:inset-x-0 after:-inset-y-full after:m-auto after:h-[44px]",
  xs: "relative min-w-[4.5rem] min-h-7 rounded-sm px-2 data-[variant=solid-fill]:px-1 py-0.5 text-base [:where(&)]:leading-none font-bold after:absolute after:inset-x-0 after:-inset-y-full after:m-auto after:h-[44px]",
};

export type ButtonProps = {
  className?: string;
  variant: ButtonVariant;
  size?: ButtonSize;
} & (({ asChild?: false } & ComponentProps<"button">) | { asChild: true; children: React.ReactNode });

export const Button = (props: ButtonProps) => {
  const { asChild, children, className, variant, size = "md", ...rest } = props;

  const classNames = `${buttonBaseStyle} ${buttonSizeStyle[size]} ${buttonVariantStyle[variant]} ${className ?? ""}`;

  if (asChild) {
    return (
      <Slot className={classNames} data-variant={variant} {...rest}>
        {children}
      </Slot>
    );
  }

  return (
    <button className={classNames} data-variant={variant} {...rest}>
      {children}
    </button>
  );
};
