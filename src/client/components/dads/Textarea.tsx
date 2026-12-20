// Adapted from digital-go-jp/design-system-example-components-react (MIT). See public/dads-license.txt.
import type { ComponentProps } from "react";

export type TextareaProps = Omit<ComponentProps<"textarea">, "placeholder"> & {
  isError?: boolean;
};

export const Textarea = (props: TextareaProps) => {
  const { className, isError, readOnly, ...rest } = props;

  return (
    // The zero-width space exposes the first-line baseline in Safari.
    <span
      className={String.raw`block text-base leading-[1.7] font-normal before:block before:h-0 before:pt-4 before:-mb-4 before:content-['\200B']`}
    >
      <textarea
        className={`
        block min-w-0 w-full max-w-full rounded-lg border bg-white p-4 border-solid-gray-600 text-base leading-[1.7] font-normal text-solid-gray-800
        hover:[&:read-write]:border-black
        aria-[invalid=true]:border-error-1 aria-[invalid=true]:[&:read-write]:hover:border-red-1000
        focus:outline focus:outline-4 focus:outline-black focus:outline-offset-[calc(2/16*1rem)] focus:ring-[calc(2/16*1rem)] focus:ring-yellow-300
        read-only:border-dashed
        disabled:border-solid-gray-300 disabled:border-solid disabled:bg-solid-gray-50 disabled:text-solid-gray-420 disabled:pointer-events-none disabled:forced-colors:text-[GrayText] disabled:forced-colors:border-[GrayText]
        ${className ?? ""}
      `}
        aria-invalid={isError || undefined}
        readOnly={readOnly}
        {...rest}
      />
    </span>
  );
};
