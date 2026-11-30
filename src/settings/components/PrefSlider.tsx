// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Minimum gap between live writes while the thumb is being dragged. */
export const LIVE_WRITE_INTERVAL_MS = 90;
/** How long a settled draft waits for the store's echo before letting go. */
const ECHO_GRACE_MS = 400;

type Props = {
  /** The stored preference value. */
  value: number;
  /** Persists a value. Every preference setter goes through `writePref`
   *  (a disk save plus a cross-window event), so this is the slow part. */
  commit: (value: number) => Promise<void> | void;
  min: number;
  max: number;
  step: number;
  label: string;
  /** Formats the readout beside the label. */
  format?: (value: number) => string;
  /** Optional hint under the label. */
  description?: string;
  /** Labels for the two ends of the track. */
  minLabel?: string;
  maxLabel?: string;
  /** Value restored by the Reset button; omitted means no button. */
  resetTo?: number;
  disabled?: boolean;
  className?: string;
  /**
   * Write while dragging (throttled), or only on release. Turn it off when
   * applying the value is itself expensive: UI zoom re-lays-out the whole
   * window and refits every terminal, which at ~10 Hz blocks the main thread
   * the slider runs on. The thumb and readout still follow the pointer.
   */
  live?: boolean;
};

/**
 * A slider bound to a stored preference without binding the thumb to the
 * store. The plain pattern, `value={[pref]} onValueChange={setPref}`, writes
 * the preference file on every pointer move and only moves the thumb once that
 * write's `prefs-changed` event comes back, so the thumb trails the pointer
 * and the writes queue up behind each other (the UI zoom slider felt broken).
 *
 * Here the thumb follows a local draft, live writes are throttled with at most
 * one in flight (the newest value wins, nothing queues), and release always
 * writes the final value.
 */
export function PrefSlider({
  value,
  commit,
  min,
  max,
  step,
  label,
  format = (v) => String(v),
  description,
  minLabel,
  maxLabel,
  resetTo,
  disabled,
  className,
  live = true,
}: Props) {
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;

  // Latest `commit` for the throttled writer. Synced in a layout effect, not
  // during render (render can be replayed or discarded), and before paint, so
  // no pointer or key event can reach a write with a stale callback.
  const commitRef = useRef(commit);
  useLayoutEffect(() => {
    commitRef.current = commit;
  }, [commit]);
  const inFlight = useRef(false);
  const pending = useRef<number | null>(null);
  const lastWrite = useRef(0);
  // The last value handed to `commit`, so a release that repeats it (the
  // keyboard fires change and commit for the same step) is not saved twice.
  const lastSent = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bumped when the write queue drains, so the draft is re-checked even if the
  // store's echo arrived while a write was still settling.
  const [drained, setDrained] = useState(0);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const flush = () => {
    if (inFlight.current || pending.current === null) return;
    if (pending.current === lastSent.current) {
      pending.current = null;
      setDrained((n) => n + 1);
      return;
    }
    const wait = LIVE_WRITE_INTERVAL_MS - (Date.now() - lastWrite.current);
    if (wait > 0) {
      if (!timer.current) {
        timer.current = setTimeout(() => {
          timer.current = null;
          flush();
        }, wait);
      }
      return;
    }
    const next = pending.current;
    pending.current = null;
    lastSent.current = next;
    inFlight.current = true;
    lastWrite.current = Date.now();
    Promise.resolve(commitRef.current(next))
      .catch(() => undefined)
      .finally(() => {
        inFlight.current = false;
        flush();
        if (!inFlight.current && pending.current === null) setDrained((n) => n + 1);
      });
  };

  // Once the store holds something else (changed elsewhere), the same value
  // has to be writable again.
  useEffect(() => {
    if (lastSent.current !== null && Math.abs(lastSent.current - value) >= step / 2 && !inFlight.current) {
      lastSent.current = null;
    }
  }, [value, step]);

  const write = (next: number) => {
    pending.current = next;
    flush();
  };

  // A release always lands, even inside the throttle window: skip the wait.
  const writeNow = (next: number) => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    lastWrite.current = 0;
    write(next);
  };

  // Hand the thumb back to the store once nothing is waiting to be written,
  // so a change made elsewhere (another window, the zoom shortcuts) moves it.
  // Immediately when the store already agrees; otherwise after a short grace
  // period, because the prefs-changed echo can land after the write resolves
  // and letting go early would flash the old value.
  useEffect(() => {
    if (draft === null || inFlight.current || pending.current !== null) return;
    if (Math.abs(draft - value) < step / 2) {
      setDraft(null);
      return;
    }
    const t = setTimeout(() => {
      if (!inFlight.current && pending.current === null) setDraft(null);
    }, ECHO_GRACE_MS);
    return () => clearTimeout(t);
  }, [draft, value, step, drained]);

  const showReset = resetTo !== undefined && Math.abs(shown - resetTo) >= step / 2;

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-ui text-foreground/85">{label}</span>
          {description ? (
            <span className="text-caption leading-relaxed text-muted-foreground">{description}</span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {showReset ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setDraft(resetTo);
                writeNow(resetTo);
              }}
              className="text-caption text-muted-foreground transition-colors hover:text-foreground"
            >
              Reset
            </button>
          ) : null}
          <span className="min-w-10 text-right tabular-nums text-caption text-muted-foreground" aria-hidden>
            {format(shown)}
          </span>
        </div>
      </div>
      <Slider
        aria-label={label}
        aria-valuetext={format(shown)}
        value={[shown]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={(v) => {
          const next = v[0] ?? shown;
          setDraft(next);
          if (live) write(next);
        }}
        onValueCommit={(v) => {
          const next = v[0] ?? shown;
          setDraft(next);
          writeNow(next);
        }}
      />
      {minLabel || maxLabel ? (
        <div className="flex justify-between text-micro text-muted-foreground/80" aria-hidden>
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      ) : null}
    </div>
  );
}
