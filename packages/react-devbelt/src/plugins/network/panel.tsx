"use client";

import { MiddleTruncate } from "../../ui/primitives/middle-truncate";
import { PreserveToggle } from "../../ui/primitives/preserve-toggle";
import {
  memo,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Input } from "@ui-sdk/react/input";
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import {
  CheckIcon,
  CopyIcon,
  Maximize2Icon,
  RotateCwIcon,
  TrashIcon,
  XIcon,
} from "lucide-react";

import {
  clearNetworkLog,
  COPY_PARTS_DEFAULT,
  formatAsCurl,
  entryMatches,
  formatAsFetch,
  formatEntryForAgent,
  getNetworkEntries,
  getNetworkPreserve,
  getServerNetworkEntries,
  prettyBody,
  replayEntry,
  setNetworkPreserve,
  statusReason,
  subscribeNetworkLog,
  type CopyParts,
  type NetworkEntry,
} from "./log";
import { readJson, writeJson } from "../../core/storage";
import { JsonCode } from "../../ui/primitives/json-code";
import { chipClass, iconButtonClass } from "../../ui/primitives/styles";
import { ListHighlight } from "../../ui/primitives/list-highlight";

const METHOD_CLASS: Record<string, string> = {
  GET: "text-accent-fg",
  POST: "text-success-fg",
  PUT: "text-warning-fg",
  PATCH: "text-warning-fg",
  DELETE: "text-danger-fg",
};

const FILTER_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

function isFailed(entry: NetworkEntry) {
  return entry.status === 0 || (entry.status ?? 0) >= 400;
}

function formatDuration(ms: number) {
  return ms >= 10_000 ? `${Math.round(ms / 1000)}s` : `${ms}ms`;
}

function statusLabel(entry: NetworkEntry) {
  if (entry.status === null) return "…";
  if (entry.status === 0) return "ERR";
  return String(entry.status);
}

function statusClass(entry: NetworkEntry) {
  if (entry.status === null) return "text-fg-tertiary";
  if (entry.status === 0 || entry.status >= 400) return "text-danger-fg";
  if (entry.status >= 300) return "text-warning-fg";
  return "text-success-fg";
}

function displayPath(url: string) {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

function HeaderList({ headers }: { headers: Record<string, string> }) {
  const rows = Object.entries(headers);
  if (rows.length === 0) return <p className="text-fg-tertiary">None</p>;
  return (
    <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1 font-mono text-[11px]">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-fg-tertiary">{name}</dt>
          <dd className="break-all">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Body({ value, title }: { value: string | null; title: string }) {
  const text = prettyBody(value);
  if (!text) return <p className="text-fg-tertiary">No body</p>;
  return (
    <div className="relative">
      <Dialog>
        <DialogTrigger
          aria-label={`View ${title.toLowerCase()} fullscreen`}
          className={`${iconButtonClass} sticky top-0 float-end ms-2 bg-surface-sticky`}
        >
          <Maximize2Icon className="size-3.5" aria-hidden="true" />
        </DialogTrigger>
        <DialogContent
          data-react-grab-ignore
          className="fixed inset-4 m-0 flex h-auto max-h-none w-auto max-w-none flex-col overflow-hidden rounded-xl border border-line bg-surface p-0 text-xs text-fg shadow-2xl transition-[opacity,scale] duration-[240ms] ease-out data-ending-style:duration-[160ms] backdrop:bg-scrim data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0 motion-reduce:transition-none"
        >
          <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
            <DialogTitle className="min-w-0 flex-1 truncate text-sm font-semibold">
              {title}
            </DialogTitle>
            <Button
              aria-label={`Copy ${title.toLowerCase()}`}
              className={iconButtonClass}
              onClick={() => navigator.clipboard.writeText(text)}
            >
              <CopyIcon className="size-3.5" aria-hidden="true" />
            </Button>
            <DialogClose aria-label="Close" className={iconButtonClass}>
              <XIcon className="size-3.5" aria-hidden="true" />
            </DialogClose>
          </div>
          <div className="min-h-0 flex-1 scrollbar-slim scroll-fade overflow-auto p-4 [&_pre]:text-[13px]">
            <JsonCode code={text} />
          </div>
        </DialogContent>
      </Dialog>
      <JsonCode code={text} />
    </div>
  );
}

const tabClass =
"rounded-md px-2.5 py-1 text-fg-secondary hover:text-fg data-selected:bg-hover data-selected:text-fg focus-visible:outline-none";

const COPY_PARTS_KEY = "network-copy-parts";
const COPY_OPTIONS: { key: keyof CopyParts; label: string }[] = [
  { key: "url", label: "URL" },
  { key: "request", label: "Request body" },
  { key: "response", label: "Response body" },
  { key: "headers", label: "Headers" },
  { key: "context", label: "Page & viewport" },
];

const COPY_PARTS_FIRST_USE: CopyParts = {
  ...COPY_PARTS_DEFAULT,
  headers: true,
};

function readCopyParts(): CopyParts {
  const saved = readJson<Partial<CopyParts> | null>(COPY_PARTS_KEY, null);
  return saved ? { ...COPY_PARTS_DEFAULT, ...saved } : COPY_PARTS_FIRST_USE;
}

function copyText(text: string) {
  void navigator.clipboard.writeText(text);
}

const secondaryCopyClass =
"inline-flex h-7 flex-1 items-center justify-center rounded-md border border-line-strong font-medium text-fg hover:bg-hover focus-visible:outline-none";

function CopyMenu({ entry }: { entry: NetworkEntry }) {
  const [parts, setParts] = useState<CopyParts>(readCopyParts);
  const none = !Object.values(parts).some(Boolean);

  const toggle = (key: keyof CopyParts, checked: boolean) =>
    setParts((current) => {
      const next = { ...current, [key]: checked };
      writeJson(COPY_PARTS_KEY, next);
      return next;
    });

  return (
    <Popover>
      <PopoverTrigger
        aria-label="Copy request for agent"
        className={iconButtonClass}
      >
        <CopyIcon className="size-3.5" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={6}
        data-react-grab-ignore
        className="m-0 w-52 rounded-lg border border-line bg-surface-raised p-3 text-xs text-fg shadow-xl"
      >
        <PopoverTitle className="mb-2 text-xs font-semibold">
          Copy to clipboard
        </PopoverTitle>
        <div className="mb-3 flex flex-col gap-1.5">
          {COPY_OPTIONS.map(({ key, label }) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 hover:bg-hover-subtle"
            >
              <Checkbox
                checked={parts[key]}
                onCheckedChange={(checked) => toggle(key, checked === true)}
                className="inline-flex size-4 items-center justify-center rounded border border-line-control bg-transparent text-fg-inverse focus-visible:outline-none data-checked:border-line-inverse data-checked:bg-inverse"
              >
                <CheckboxIndicator>
                  <CheckIcon className="size-3" aria-hidden="true" />
                </CheckboxIndicator>
              </Checkbox>
              {label}
            </label>
          ))}
        </div>
        <PopoverClose
          disabled={none}
          onClick={() => copyText(formatEntryForAgent(entry, parts))}
          className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded-md bg-inverse font-medium text-fg-inverse hover:bg-inverse-hover focus-visible:outline-none disabled:opacity-40"
        >
          <CopyIcon className="size-3.5" aria-hidden="true" />
          Copy
        </PopoverClose>
        <div className="mt-2 flex gap-2">
          <PopoverClose
            aria-label="Copy as cURL"
            onClick={() => copyText(formatAsCurl(entry))}
            className={secondaryCopyClass}
          >
            cURL
          </PopoverClose>
          <PopoverClose
            aria-label="Copy as fetch"
            onClick={() => copyText(formatAsFetch(entry))}
            className={secondaryCopyClass}
          >
            fetch
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ReplayButton({ entry }: { entry: NetworkEntry }) {
  const icon = <RotateCwIcon className="size-3.5" aria-hidden="true" />;
  if (entry.method === "GET") {
    return (
      <Button
        aria-label="Replay request"
        className={iconButtonClass}
        onClick={() => replayEntry(entry)}
      >
        {icon}
      </Button>
    );
  }
  // Re-sending a write can change data, so ask first.
  return (
    <AlertDialog>
      <AlertDialogTrigger
        aria-label="Replay request"
        className={iconButtonClass}
      >
        {icon}
      </AlertDialogTrigger>
      <AlertDialogBackdrop className="bg-scrim" />
      <AlertDialogContent
        data-react-grab-ignore
        className="m-0 w-[min(380px,calc(100vw-32px))] rounded-xl border border-line bg-surface p-4 text-xs text-fg shadow-2xl"
      >
        <AlertDialogTitle className="text-sm font-semibold [overflow-wrap:anywhere]">
          Replay {entry.method} {displayPath(entry.url)}?
        </AlertDialogTitle>
        <AlertDialogDescription className="mt-1 text-fg-secondary">
          This sends the request again and may change data on the server.
        </AlertDialogDescription>
        <div className="mt-4 flex justify-end gap-2">
          <AlertDialogClose className="inline-flex h-7 items-center rounded-md border border-line-strong px-3 font-medium hover:bg-hover focus-visible:outline-none">
            Cancel
          </AlertDialogClose>
          <AlertDialogClose
            value="confirm"
            onClick={() => replayEntry(entry)}
            className="inline-flex h-7 items-center rounded-md bg-inverse px-3 font-medium text-fg-inverse hover:bg-inverse-hover focus-visible:outline-none"
          >
            Replay
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function EntryDetail({ entry }: { entry: NetworkEntry }) {
  const name = `${entry.method} ${displayPath(entry.url)}`;
  const reason = entry.status ? statusReason(entry.status) : undefined;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="border-b border-line px-3 py-2">
        <div className="flex items-center gap-2">
          <span
            className={`min-w-[3ch] text-xl font-semibold tabular-nums ${statusClass(entry)}`}
          >
            {statusLabel(entry)}
          </span>
          <span className="min-w-0 flex-1 truncate text-fg-secondary">
            {reason ? `${reason} · ` : ""}
            {entry.duration != null ? `${formatDuration(entry.duration)} · ` : ""}
            {new Date(entry.startedAt).toLocaleTimeString()}
          </span>
          <ReplayButton entry={entry} />
          <CopyMenu entry={entry} />
        </div>
        <p className="mt-1 max-h-12 scrollbar-slim overflow-auto font-mono text-[11px] break-all">
          <span className={`font-semibold ${METHOD_CLASS[entry.method] ?? ""}`}>
            {entry.method}
          </span>{" "}
          {entry.url}
        </p>
      </div>
      <Tabs defaultValue="response" className="flex min-h-0 flex-1 flex-col">
        <TabsList
          aria-label="Request details"
          className="flex gap-1 border-b border-line px-2 py-1.5"
        >
          <TabsTab value="response" className={tabClass}>
            Response
          </TabsTab>
          <TabsTab value="request" className={tabClass}>
            Request
          </TabsTab>
          <TabsTab value="headers" className={tabClass}>
            Headers
          </TabsTab>
        </TabsList>
        <TabsPanel value="request" className="min-h-0 flex-1 scrollbar-slim scroll-fade overflow-auto p-3 [scrollbar-gutter:stable]">
          <Body value={entry.requestBody} title={`Request body · ${name}`} />
        </TabsPanel>
        <TabsPanel
          value="response"
          className="min-h-0 flex-1 scrollbar-slim scroll-fade overflow-auto p-3 [scrollbar-gutter:stable]"
        >
          <Body value={entry.responseBody} title={`Response body · ${name}`} />
        </TabsPanel>
        <TabsPanel
          value="headers"
          className="min-h-0 flex-1 space-y-3 scrollbar-slim scroll-fade overflow-auto p-3 [scrollbar-gutter:stable]"
        >
          <h3 className="font-medium text-fg-secondary">Request</h3>
          <HeaderList headers={entry.requestHeaders} />
          <h3 className="font-medium text-fg-secondary">Response</h3>
          <HeaderList headers={entry.responseHeaders} />
        </TabsPanel>
      </Tabs>
    </div>
  );
}

// the selected row: a grey fill one step stronger than hover, above the hover fill
const SELECTED_FILL = "z-0 rounded-md bg-pressed!";

const NetworkRow = memo(function NetworkRow({
  entry,
}: {
  entry: NetworkEntry;
}) {
  return (
    <ListboxItem
      value={String(entry.id)}
      label={`${entry.method} ${displayPath(entry.url)}`}
      className="relative grid cursor-default grid-cols-[3rem_minmax(0,1fr)_2rem] items-center gap-x-2 rounded-md px-2 py-1.5 font-mono text-[11px] text-fg"
    >
      <span
        className={`font-semibold ${METHOD_CLASS[entry.method] ?? "text-fg"}`}
      >
        {entry.method}
      </span>
      <MiddleTruncate text={displayPath(entry.url)} />
      <span className={`text-end tabular-nums ${statusClass(entry)}`}>
        {statusLabel(entry)}
      </span>
      <span className="col-start-2 text-fg-tertiary tabular-nums">
        {entry.duration == null ? "pending" : formatDuration(entry.duration)}
      </span>
    </ListboxItem>
  );
});

function NetworkList({
  visible,
  total,
  selectedId,
  onSelect,
}: {
  visible: NetworkEntry[];
  total: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  return (
    <div className="min-h-0 flex-1 scrollbar-slim overflow-auto [scrollbar-gutter:stable]">
      {visible.length === 0 ? (
        <p className="p-3 text-fg-tertiary">
          {total === 0
            ? "No requests yet. API calls show up here as they happen."
            : "No requests match the filter."}
        </p>
      ) : (
        <Listbox
          aria-label="Requests"
          value={selectedId}
          onValueChange={(value) =>
            onSelect(typeof value === "string" ? value : null)
          }
          className="relative p-1 outline-none"
        >
          {/* hover and selection each glide from row to row instead of blinking */}
          <ListHighlight />
          <ListHighlight attr="data-selected" className={SELECTED_FILL} />
          {visible.map((entry) => (
            <NetworkRow key={entry.id} entry={entry} />
          ))}
        </Listbox>
      )}
    </div>
  );
}

export function useNetworkSummary() {
  const entries = useSyncExternalStore(
    subscribeNetworkLog,
    getNetworkEntries,
    getServerNetworkEntries,
  );
  return {
    total: entries.length,
    failed: entries.reduce((n, e) => (isFailed(e) ? n + 1 : n), 0),
  };
}

export function NetworkPanel() {
  const entries = useSyncExternalStore(
    subscribeNetworkLog,
    getNetworkEntries,
    getServerNetworkEntries,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [methods, setMethods] = useState<string[]>([]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return entries.filter(
      (e) =>
        (!errorsOnly || isFailed(e)) &&
        (methods.length === 0 || methods.includes(e.method)) &&
        entryMatches(e, needle),
    );
  }, [entries, query, errorsOnly, methods]);

  // The detail follows the newest request until a person touches the list or
  // the detail, so new traffic never swaps out what they are reading.
  const selected =
    visible.find((e) => String(e.id) === selectedId) ?? visible[0] ?? null;
  const shownId = selected ? String(selected.id) : null;
  const pin = () => setSelectedId(shownId);
  const failed = entries.reduce((n, e) => (isFailed(e) ? n + 1 : n), 0);

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <div
        className="flex min-h-0 flex-1 @max-[420px]:flex-col"
        onPointerDownCapture={pin}
        onFocusCapture={pin}
      >
        <div className="flex min-h-0 w-[42%] min-w-48 flex-col border-e border-line @max-[420px]:h-1/2 @max-[420px]:w-full @max-[420px]:border-e-0 @max-[420px]:border-b">
          <div className="flex flex-col gap-1.5 border-b border-line p-2">
            <div className="flex items-center gap-1.5">
              <Input
                aria-label="Filter requests"
                enterKeyHint="search"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Search URL, headers or bodies"
                value={query}
                onValueChange={(value) => setQuery(value)}
                className="h-7 min-w-0 flex-1 rounded-md border border-line bg-hover-subtle px-2 text-xs text-fg placeholder:text-fg-disabled focus-visible:outline-2 focus-visible:outline-focus"
              />
              <Button
                aria-label="Clear requests"
                className={iconButtonClass}
                onClick={() => {
                  clearNetworkLog();
                  setSelectedId(null);
                }}
              >
                <TrashIcon className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <Toggle
                aria-label="Errors only"
                pressed={errorsOnly}
                onPressedChange={setErrorsOnly}
                className={chipClass}
              >
                Errors
                <span className="min-w-[3ch] tabular-nums">{failed}</span>
              </Toggle>
              <ToggleGroup
                aria-label="Filter by method"
                multiple
                value={methods}
                onValueChange={setMethods}
                className="flex flex-wrap items-center gap-1"
              >
                {FILTER_METHODS.map((method) => (
                  <Toggle key={method} value={method} className={chipClass}>
                    {method}
                  </Toggle>
                ))}
              </ToggleGroup>
            </div>
          </div>
          <NetworkList
            visible={visible}
            total={entries.length}
            selectedId={shownId}
            onSelect={setSelectedId}
          />
          <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-1">
            <span className="text-fg tabular-nums">
              {visible.length === entries.length
                ? `${entries.length} ${entries.length === 1 ? "request" : "requests"}`
                : `${visible.length} / ${entries.length} ${entries.length === 1 ? "request" : "requests"}`}
            </span>
            <PreserveToggle
              subscribe={subscribeNetworkLog}
              get={getNetworkPreserve}
              set={setNetworkPreserve}
            />
          </div>
        </div>
        {selected ? (
          <EntryDetail key={selected.id} entry={selected} />
        ) : (
          <p className="m-auto p-3 text-fg-tertiary">Nothing to inspect yet.</p>
        )}
      </div>
    </div>
  );
}
