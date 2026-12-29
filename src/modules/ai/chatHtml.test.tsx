// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

// @vitest-environment jsdom
import "@/test/dom";
import { render } from "@testing-library/react";
import { Streamdown } from "streamdown";
import { expect, it } from "vitest";

// parse5 and hast-util-raw are lifted together in pnpm-workspace.yaml: a
// mismatched pair throws on the first HTML tag of a chat message.
it("renders HTML inside a chat message", () => {
  const { container } = render(<Streamdown>{"Press <kbd>Ctrl</kbd> &amp; go"}</Streamdown>);
  expect(container.querySelector("kbd")?.textContent).toBe("Ctrl");
});
