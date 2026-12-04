// Shared by the right-click menu of a tool and the `MenuSection`s plugins put in it.
export const menuContentClass =
  "m-0 max-h-(--available-height) min-w-56 scrollbar-slim scroll-fade-surface overflow-y-auto rounded-xl border border-line bg-surface p-1 text-xs text-fg shadow-2xl";
export const menuLabelClass =
  "px-2 pt-1.5 pb-1 text-[10px] tracking-wide text-fg-tertiary uppercase";
export const menuItemClass =
  "relative flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 outline-none";
// kept mounted so labels line up; hidden while unchecked
export const menuIndicatorClass =
  "inline-flex size-3.5 items-center justify-center data-unchecked:invisible";
// the leading icon of a menu row
export const menuIconClass = "size-3.5 shrink-0 text-fg-icon";
export const menuSeparatorClass = "my-1 h-px bg-hover";
