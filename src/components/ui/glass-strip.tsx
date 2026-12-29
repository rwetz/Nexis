// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/**
 * The glass capsule a Nexis tab strip or launcher row sits on: nexis-design's
 * own glass (`glassClasses` + `useLiquidGlass`, the material GlassSegmented's
 * track is made of), with Nexis's semantics left to the children.
 *
 * Why not GlassSegmented itself: that is a `radiogroup` with one label per
 * option. The bottom panel and the AI window are real `tablist`s that own
 * `tabpanel`s, carry live status dots and counts, scroll when there are many,
 * and slide their selection with Nexis's gliding rail. So the strip keeps its
 * markup and borrows the material: this capsule for the track, and
 * `GLASS_THUMB` for the selection the rail moves.
 *
 * The capsule sits inside a glass pane, which is a backdrop root, so its
 * refraction bends the pane rather than the scene: one layer of glass in
 * what it blurs (nexis-design RULES R6.12), the design's rim and light on top.
 */

import { glassClasses, useLiquidGlass } from "@nexis/design/ui/liquid-glass";
import { type ComponentProps, useRef } from "react";
import { cn } from "@/lib/utils";

/** The rail's selection, as GlassSegmented draws its resting thumb. */
export const GLASS_THUMB = "bg-(--glass-selection) shadow-[inset_0_0_0_0.5px_var(--glass-edge)]";
/** The rail's hover mark: the same selection, fainter. */
export const GLASS_HOVER = "bg-(--glass-selection) opacity-45";

export function GlassStrip({ className, ...props }: ComponentProps<"div">) {
  const own = useRef<HTMLDivElement>(null);
  useLiquidGlass(own);
  return (
    <div
      ref={own}
      data-slot="glass-strip"
      className={cn(glassClasses("default"), "flex min-w-0 items-center rounded-full p-0.5", className)}
      {...props}
    />
  );
}
