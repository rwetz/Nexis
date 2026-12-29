// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { useCallback, useRef } from "react";
import { cn } from "@/lib/utils";

/** The ring's colours, every 30 degrees of OKLCH hue, so the angle under the pointer is the hue the filter uses. */
const RING = `conic-gradient(in oklch longer hue, ${Array.from({ length: 13 }, (_, i) => `oklch(0.72 0.16 ${i * 30}) ${i * 30}deg`).join(", ")})`;

/** Pointer position on the ring as an OKLCH hue: 0 at the top, clockwise. */
export function hueAt(x: number, y: number, rect: { left: number; top: number; width: number; height: number }): number {
  const dx = x - (rect.left + rect.width / 2);
  const dy = y - (rect.top + rect.height / 2);
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return Math.round(deg < 0 ? deg + 360 : deg);
}

/**
 * Pick a hue to find themes by. A small colour ring: click or drag on it, or
 * use the arrow keys (15 degrees a step); Delete, Backspace or Escape clears.
 */
export function HueWheel({
  value,
  onChange,
  size = 44,
  className,
}: {
  value: number | null;
  onChange: (hue: number | null) => void;
  size?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pick = useCallback(
    (e: React.PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      onChange(hueAt(e.clientX, e.clientY, el.getBoundingClientRect()));
    },
    [onChange],
  );
  const marker = value === null ? null : (() => {
    const r = size / 2 - 5;
    const a = ((value - 90) * Math.PI) / 180;
    return { left: size / 2 + r * Math.cos(a), top: size / 2 + r * Math.sin(a) };
  })();

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label="Find themes by hue"
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={value ?? undefined}
      aria-valuetext={value === null ? "Any hue" : `Hue ${value} degrees`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e);
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 45 : 15;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") onChange(((value ?? 0) + step) % 360);
        else if (e.key === "ArrowLeft" || e.key === "ArrowDown") onChange(((value ?? 0) - step + 360) % 360);
        else if (e.key === "Delete" || e.key === "Backspace" || e.key === "Escape") onChange(null);
        else return;
        e.preventDefault();
      }}
      className={cn(
        "relative shrink-0 cursor-crosshair touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      style={{
        width: size,
        height: size,
        background: RING,
        // A ring, not a disc: the middle shows the scene behind.
        mask: "radial-gradient(circle, transparent 52%, #000 54%)",
        WebkitMask: "radial-gradient(circle, transparent 52%, #000 54%)",
      }}
    >
      {marker ? (
        <span
          aria-hidden
          className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.45)]"
          style={{ left: marker.left, top: marker.top, background: `oklch(0.72 0.16 ${value})` }}
        />
      ) : null}
    </div>
  );
}
