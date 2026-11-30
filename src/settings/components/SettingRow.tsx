// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { settingAnchorId } from "../settingsIndex";

type Props = {
  title: ReactNode;
  description?: string;
  children: React.ReactNode;
  className?: string;
  /** Search anchor (`data-setting-id`). Defaults to the title's anchor id when
   *  the title is a plain string; pass one when the title is markup. */
  settingId?: string;
};

export function SettingRow({ title, description, children, className, settingId }: Props) {
  const anchor = settingId ?? (typeof title === "string" ? settingAnchorId(title) : undefined);
  return (
    <div
      data-setting-id={anchor}
      className={cn(
        "flex items-start justify-between gap-4 rounded-lg border border-border/60 bg-card/60 px-3 py-2.5",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-ui font-medium">{title}</span>
        {description ? (
          <span className="text-caption leading-relaxed text-muted-foreground">
            {description}
          </span>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  );
}
