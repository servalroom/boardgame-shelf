// Adapted from digital-go-jp/design-system-example-components-react (MIT). See public/dads-license.txt.
import type { ComponentProps } from "react";
export function Radio(props: Omit<ComponentProps<"input">, "type" | "size">) {
  return (
    <span className="flex size-6 shrink-0 items-center justify-center rounded-full has-[input:hover:not(:focus):not(:disabled)]:bg-solid-gray-420">
      <input
        className={`
          appearance-none size-[calc(5/6*100%)] rounded-full border-solid-gray-600 bg-white
          hover:border-black
          focus:outline focus:outline-4 focus:outline-black focus:outline-offset-[calc(2/16*1rem)] focus:ring-[calc(2/16*1rem)] focus:ring-yellow-300
          checked:border-key-900 checked:before:bg-key-900 checked:hover:border-key-1100 checked:hover:before:bg-key-1100
          before:hidden before:size-full before:bg-white before:[clip-path:circle(calc(5/16*100%))]
          checked:before:block
          border-2
          disabled:!border-solid-gray-300 disabled:!bg-solid-gray-50 disabled:checked:before:!bg-solid-gray-300
          forced-colors:!border-[ButtonText] forced-colors:checked:!border-[Highlight] forced-colors:checked:before:!bg-[Highlight] forced-colors:disabled:!border-[GrayText] forced-colors:disabled:checked:before:!bg-[GrayText]
        `}
        type="radio"
        {...props}
      />
    </span>
  );
}
