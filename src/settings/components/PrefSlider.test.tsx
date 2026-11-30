// @vitest-environment jsdom
// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import "@/test/dom";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { PrefSlider } from "./PrefSlider";

/** A deferred write, so a test can hold a preference save "in flight". */
function slowStore(initial: number) {
  const writes: number[] = [];
  const resolvers: (() => void)[] = [];
  let setValue: (v: number) => void = () => {};
  function Harness() {
    const [value, set] = useState(initial);
    setValue = set;
    return (
      <PrefSlider
        label="UI zoom level"
        value={value}
        commit={(v) => {
          writes.push(v);
          return new Promise<void>((resolve) =>
            resolvers.push(() => {
              set(v); // the prefs-changed echo
              resolve();
            }),
          );
        }}
        min={0.5}
        max={2}
        step={0.05}
        format={(v) => `${Math.round(v * 100)}%`}
        resetTo={1}
      />
    );
  }
  return {
    writes,
    Harness,
    settleNext: async () => {
      await act(async () => {
        resolvers.shift()?.();
      });
    },
    setExternally: (v: number) => act(() => setValue(v)),
  };
}

describe("PrefSlider", () => {
  test("the thumb moves at once, before the write has landed", async () => {
    const store = slowStore(1);
    render(<store.Harness />);
    const user = userEvent.setup();
    const thumb = screen.getByRole("slider", { name: "UI zoom level" });
    await user.click(thumb);
    await user.keyboard("{ArrowRight}");
    expect(thumb).toHaveAttribute("aria-valuenow", "1.05");
    expect(thumb).toHaveAttribute("aria-valuetext", "105%");
  });

  // The bug this exists for: one write per pointer move, queued behind each
  // other, so the app kept re-zooming long after the drag had stopped.
  test("never queues writes: one in flight, and the newest value wins", async () => {
    const store = slowStore(1);
    render(<store.Harness />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("slider"));
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}");

    expect(store.writes).toEqual([1.05]);
    await store.settleNext();
    // The intermediate values collapsed into the last one, which the
    // keyboard's own commit repeats: that is not written a second time.
    expect(store.writes).toEqual([1.05, 1.2]);
    await store.settleNext();
    expect(store.writes).toHaveLength(2);
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "1.2");
  });

  test("follows a change made elsewhere once nothing is pending", async () => {
    const store = slowStore(1);
    render(<store.Harness />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("slider"));
    await user.keyboard("{ArrowRight}");
    await store.settleNext();

    store.setExternally(1.5); // e.g. the Zoom in shortcut, or another window
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "1.5");
  });

  // UI zoom: applying a value re-lays-out the window and refits every
  // terminal, so a drag must not write at all until the pointer is released.
  test("with live off, a drag writes nothing until release", async () => {
    const commit = vi.fn();
    render(
      <PrefSlider label="Zoom" value={1} commit={commit} min={0.5} max={2} step={0.05} live={false} />,
    );
    const root = document.querySelector<HTMLElement>('[data-slot="slider"]')!;
    root.getBoundingClientRect = () =>
      ({ left: 0, right: 150, width: 150, top: 0, bottom: 10, height: 10, x: 0, y: 0, toJSON() {} }) as DOMRect;
    const pointer = (type: string, clientX: number) =>
      act(() => {
        root.dispatchEvent(
          new PointerEvent(type, { bubbles: true, clientX, pointerId: 1, button: 0, pointerType: "mouse" }),
        );
      });
    root.setPointerCapture = () => {};
    root.hasPointerCapture = () => true;
    root.releasePointerCapture = () => {};

    pointer("pointerdown", 30);
    pointer("pointermove", 60);
    pointer("pointermove", 90);
    expect(commit).not.toHaveBeenCalled();
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "1.4");

    pointer("pointerup", 90);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenLastCalledWith(1.4);
  });

  test("Reset appears off the default and writes it", async () => {
    const commit = vi.fn();
    const { rerender } = render(
      <PrefSlider label="Blur" value={0} commit={commit} min={0} max={64} step={1} resetTo={0} />,
    );
    expect(screen.queryByRole("button", { name: "Reset" })).toBeNull();

    rerender(
      <PrefSlider label="Blur" value={12} commit={commit} min={0} max={64} step={1} resetTo={0} />,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Reset" }));
    expect(commit).toHaveBeenLastCalledWith(0);
  });
});
