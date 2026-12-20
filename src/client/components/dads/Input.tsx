// Adapted from digital-go-jp/design-system-example-components-react (MIT). See public/dads-license.txt.
import type { ComponentProps } from "react";

export type InputBlockSize = "lg" | "md" | "sm";

export type InputProps = ComponentProps<"input"> & {
  isError?: boolean;
  blockSize?: InputBlockSize;
};

export const Input = (props: InputProps) => {
  const { className, readOnly, isError, blockSize = "md", ...rest } = props;

  return (
    <input
      className={`
        min-w-0 [:where(&)]:w-full max-w-full rounded-lg border bg-white px-4 py-3 border-solid-gray-600 text-base leading-none font-normal text-solid-gray-800
        hover:[&:read-write]:border-black
        data-[size=sm]:h-10 data-[size=md]:h-12 data-[size=lg]:h-14
        aria-[invalid=true]:border-error-1 aria-[invalid=true]:[&:read-write]:hover:border-red-1000
        focus:outline focus:outline-4 focus:outline-black focus:outline-offset-[calc(2/16*1rem)] focus:ring-[calc(2/16*1rem)] focus:ring-yellow-300
        read-only:border-dashed
        disabled:border-solid-gray-300 disabled:!border-solid disabled:bg-solid-gray-50 disabled:text-solid-gray-420 disabled:pointer-events-none disabled:forced-colors:text-[GrayText] disabled:forced-colors:border-[GrayText]
        ${className ?? ""}
      `}
      aria-invalid={isError || undefined}
      data-size={blockSize}
      readOnly={readOnly}
      {...rest}
    />
  );
};
