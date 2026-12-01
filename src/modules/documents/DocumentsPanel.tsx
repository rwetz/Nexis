// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/**
 * The Documents pack's home: every markdown and Word file in the workspace,
 * plus New and Open. Rows open the rich editor directly. The explorer keeps
 * its own routing (markdown to the preview, .docx to the editor), so this
 * panel is the one place a markdown file opens straight into rich editing.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { PanelEmptyGlyph, PanelEmptyState } from "@/components/ui/PanelEmptyState";
import { basename, displayDirname } from "@/lib/path";
import { cn } from "@/lib/utils";
import { filesystem } from "@/platform/filesystem";
import { openFiles } from "@/platform/dialogs";
import type { DocumentFormat } from "@/modules/tabs";
import { jsonToDocx } from "./lib/docxFormat";
import { documentFormatFor, newDocumentPath } from "./lib/paths";
import { formatError } from "@/lib/errors";

type Props = {
  workspaceRoot: string | null;
  onOpenDocument: (path: string, format: DocumentFormat) => void;
  /** The document in front, marked in the list. */
  activePath?: string | null;
};

type Row = { path: string; rel: string; format: DocumentFormat };

const LIST_CAP = 500;
const exists = (p: string) => filesystem.stat(p).then(() => true, () => false);

/** The workspace's markdown and Word files, rescanned when `reloadKey` changes. */
function useWorkspaceDocuments(workspaceRoot: string | null, reloadKey: number) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!workspaceRoot) return;
    let cancelled = false;
    filesystem
      .glob({ pattern: "**/*.{md,markdown,docx}", root: workspaceRoot, maxResults: LIST_CAP })
      .then((res) => {
        if (cancelled) return;
        const next: Row[] = [];
        for (const hit of res.hits) {
          const format = documentFormatFor(hit.path);
          // Office writes `~$name.docx` lock files beside an open document.
          if (format && !basename(hit.path).startsWith("~$")) next.push({ ...hit, format });
        }
        next.sort((a, b) => a.rel.localeCompare(b.rel));
        setRows(next);
        setTruncated(res.truncated);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceRoot, reloadKey]);
  return { rows, truncated, error };
}

function DocumentRow({
  row,
  active,
  onOpen,
}: {
  row: Row;
  active: boolean;
  onOpen: (path: string, format: DocumentFormat) => void;
}) {
  const dir = displayDirname(row.rel);
  return (
    <button
      type="button"
      aria-current={active ? "true" : undefined}
      onClick={() => onOpen(row.path, row.format)}
      className={cn(
        "flex w-full items-center gap-2 px-3 py-1.5 text-left transition-colors",
        active ? "bg-primary/10" : "hover:bg-muted/50",
      )}
    >
      <Icon
        name={row.format === "docx" ? "document" : "file-edit"}
        className={cn("shrink-0", active ? "text-primary" : "text-muted-foreground/60")}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-foreground">{basename(row.path)}</span>
        {dir ? <span className="block truncate text-caption text-muted-foreground/60">{dir}</span> : null}
      </span>
    </button>
  );
}

/** The list, or whichever empty state applies. */
function DocumentList({
  hasWorkspace,
  rows,
  visible,
  truncated,
  error,
  filtered,
  activePath,
  onOpen,
}: {
  hasWorkspace: boolean;
  rows: Row[] | null;
  visible: Row[];
  truncated: boolean;
  error: string | null;
  filtered: boolean;
  activePath: string | null;
  onOpen: (path: string, format: DocumentFormat) => void;
}) {
  if (!hasWorkspace) {
    return (
      <PanelEmptyState
        art={<PanelEmptyGlyph icon="document" />}
        title="No workspace open"
        description="Open a folder to list its documents, or use Open to pick a file."
      />
    );
  }
  if (error) {
    return <PanelEmptyState art={<PanelEmptyGlyph icon="alert" />} title="Could not list documents" description={error} />;
  }
  if (rows === null) return <PanelEmptyState title="Looking for documents..." />;
  if (visible.length === 0) {
    return (
      <PanelEmptyState
        art={<PanelEmptyGlyph icon={filtered ? "search" : "document"} />}
        title={filtered ? "No matching documents" : "No documents yet"}
        description={filtered ? undefined : "Markdown and Word files in this workspace show up here."}
      />
    );
  }
  return (
    <div className="nexis-scrollbar flex-1 overflow-y-auto py-1">
      {visible.map((row) => (
        <DocumentRow key={row.path} row={row} active={row.path === activePath} onOpen={onOpen} />
      ))}
      {truncated ? (
        <p className="px-3 py-2 text-caption text-muted-foreground">
          Showing the first {LIST_CAP}. Filter to narrow the list.
        </p>
      ) : null}
    </div>
  );
}

export function DocumentsPanel({ workspaceRoot, onOpenDocument, activePath = null }: Props) {
  const [query, setQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const { rows, truncated, error } = useWorkspaceDocuments(workspaceRoot, reloadKey);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? (rows ?? []).filter((r) => r.rel.toLowerCase().includes(q)) : (rows ?? []);
  }, [rows, query]);

  const create = useCallback(
    async (format: DocumentFormat) => {
      if (!workspaceRoot) return;
      try {
        const path = await newDocumentPath(workspaceRoot, format, exists);
        if (format === "docx") {
          await filesystem.writeFileBytes(path, await jsonToDocx({ type: "doc", content: [] }));
        } else {
          await filesystem.writeFile(path, "", "documents");
        }
        setReloadKey((k) => k + 1);
        onOpenDocument(path, format);
      } catch (e) {
        toast.error("Could not create the document", {
          description: formatError(e),
        });
      }
    },
    [workspaceRoot, onOpenDocument],
  );

  const openExisting = useCallback(async () => {
    const picked = await openFiles({
      multiple: false,
      filters: [{ name: "Documents", extensions: ["md", "markdown", "docx"] }],
    });
    const path = Array.isArray(picked) ? picked[0] : picked;
    const format = path ? documentFormatFor(path) : null;
    if (path && format) onOpenDocument(path, format);
  }, [onOpenDocument]);

  return (
    <div className="flex h-full flex-col overflow-hidden text-ui">
      <div className="flex shrink-0 items-center justify-between border-b border-border/50 bg-gradient-to-r from-primary/[0.04] to-transparent px-3 py-2">
        <span className="text-caption font-semibold uppercase tracking-wider text-muted-foreground/70">
          In this workspace
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Refresh"
          title="Refresh"
          onClick={() => setReloadKey((k) => k + 1)}
        >
          <Icon name="refresh" size="xs" />
        </Button>
      </div>

      <div className="grid shrink-0 grid-cols-3 gap-1 border-b border-border/40 p-2">
        <Button variant="outline" size="xs" disabled={!workspaceRoot} onClick={() => void create("markdown")}>
          <Icon name="file-add" size="xs" />
          Markdown
        </Button>
        <Button variant="outline" size="xs" disabled={!workspaceRoot} onClick={() => void create("docx")}>
          <Icon name="file-add" size="xs" />
          Word
        </Button>
        <Button variant="outline" size="xs" onClick={() => void openExisting()}>
          <Icon name="folder-open" size="xs" />
          Open
        </Button>
      </div>

      {rows && rows.length > 0 ? (
        <div className="shrink-0 border-b border-border/40 px-2 py-1.5">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter documents"
            placeholder="Filter documents"
            spellCheck={false}
            className="w-full rounded-md border border-transparent bg-muted/40 px-2 py-1 text-caption outline-none placeholder:text-muted-foreground/40 focus:border-border/60 focus:ring-1 focus:ring-primary/40"
          />
        </div>
      ) : null}

      <DocumentList
        hasWorkspace={!!workspaceRoot}
        rows={rows}
        visible={visible}
        truncated={truncated}
        error={error}
        filtered={!!query}
        activePath={activePath}
        onOpen={onOpenDocument}
      />
    </div>
  );
}
