import type { ReactNode, RefObject } from "react";

export function BottomSheet({
  dialog,
  title,
  children,
  onApply,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  title: string;
  children: ReactNode;
  onApply: () => void;
}) {
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto mb-0 max-h-[90dvh] w-full max-w-xl overscroll-contain rounded-t-2xl bg-white text-ink shadow-xl backdrop:bg-black/40"
    >
      <form
        className="space-y-4 px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        onSubmit={(event) => {
          event.preventDefault();
          onApply();
          dialog.current?.close();
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button
            type="button"
            aria-label="閉じる"
            className="size-11 rounded-full text-2xl hover:bg-tint"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        {children}
      </form>
    </dialog>
  );
}
