// CSS mirrors of the spring tiers in ../vendor/fluid-functionalism/springs.ts, for motion that
// CSS drives rather than Motion: ui-sdk popups (data-starting-style / data-ending-style) and the
// toolbar's collapse. Each tier keeps its enter duration and its quicker exit, on the ease-out
// curve the springs settle like. Tailwind reads these strings from source, so keep them literal.

/** The ease-out every CSS transition here uses. */
export const easeOutClass = "ease-[cubic-bezier(0.23,1,0.32,1)]";

/**
 * A large surface that grows in from where it points (a Window as a popover): `spring.slow`
 * in (240ms), scaling from its anchor. It leaves on the exit tween (160ms), sliding toward the
 * edge the toolbar is docked on: see `surfaceExitClass`. Reduced motion keeps only the fades.
 */
export const surfaceMotionClass =
  "origin-(--transform-origin) transition-[opacity,scale,translate] duration-240 ease-[cubic-bezier(0.23,1,0.32,1)] data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-160 motion-reduce:data-starting-style:scale-100 motion-reduce:data-ending-style:translate-none";

/** Where a closing surface slides: toward the docked edge, back into the toolbar. */
export const surfaceExitClass = {
  bottom: "data-ending-style:translate-y-3",
  top: "data-ending-style:-translate-y-3",
  left: "data-ending-style:-translate-x-3",
  right: "data-ending-style:translate-x-3",
} as const;

/** The toolbar opening (`spring.slow`, 240ms) or folding away (its exit, 160ms). */
export const foldDurationClass = (folded: boolean) => (folded ? "duration-160" : "duration-240");
