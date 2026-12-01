import { useState } from "react";

// Dev-only break-ui harness: fires the worst realistic data through the same
// boundaries the demo buttons use (fetch, console, localStorage). `?data=worst`
// is kept in the URL so a reload keeps the mode.

type Mode = "demo" | "worst";

const readMode = (): Mode =>
  new URLSearchParams(location.search).get("data") === "worst" ? "worst" : "demo";

const LONG_QUERY = Array.from({ length: 24 }, (_, i) => `filter[${i}]=value-${i}`).join("&");
const LONG_PATH =
  "/api/v2/organizations/northwind-industries-holdings/workspaces/aleksandra-wisniewska-kowalczyk/members/bartholomew.fitzgerald@northwind-industries-holdings.example.com/permissions/effective";

const WORST_URLS = [
  `${LONG_PATH}?${LONG_QUERY}`,
  "/api/ünïcödé/日本語のパス/ครัวครบเครื่อง?q=%F0%9F%91%A9%E2%80%8D%F0%9F%92%BB",
  "/",
  "/api/" + "a".repeat(255),
  "//cdn.example.com:8443/assets/Q3-report-final-v12-final-FINAL.pdf?download=1#page=2",
];

const WORST_LOGS: (() => void)[] = [
  () => console.error("Failed to compile ".concat("./src/features/billing/components/InvoiceTable/InvoiceTableRow/InvoiceTableRowActionsMenu.tsx ".repeat(4))),
  () => console.warn("👩‍💻 مرحبا بالعالم — 日本語のログ — ครัวครบเครื่อง"),
  () => console.error(""),
  () => console.error("<b>not bold</b> &amp; **not markdown** ```fence``` ````four````"),
  () => {
    for (let i = 0; i < 1200; i++) console.warn(`repeat ${i % 3}`);
  },
  () => console.error("x".repeat(60000)),
];

function fill1000() {
  for (let i = 0; i < 1000; i++) localStorage.setItem(`worst:key-${i}`, JSON.stringify({ i }));
  localStorage.setItem("k".repeat(300), "v");
  localStorage.setItem("emoji 👩‍💻 / 日本語", JSON.stringify({ nested: { a: [1, 2, { b: "z".repeat(5000) }] } }));
  localStorage.setItem("empty", "");
  localStorage.setItem("api_token", "x");
}

export function WorstCase() {
  const [mode, setMode] = useState<Mode>(readMode);
  const choose = (next: Mode) => {
    const url = new URL(location.href);
    if (next === "worst") url.searchParams.set("data", "worst");
    else url.searchParams.delete("data");
    history.replaceState(null, "", url);
    setMode(next);
  };
  return (
    <>
      {mode === "worst" ? (
        <section className="section">
          <h2>Worst case</h2>
          <p className="hint">Long URLs, huge logs, 1,000 storage keys. Open each tool and look.</p>
          <div className="row">
            <button onClick={() => WORST_URLS.forEach((u) => void fetch(u).catch(() => {}))}>Worst URLs</button>
            <button
              onClick={() =>
                void fetch("/api/echo", {
                  method: "POST",
                  headers: { "content-type": "application/json", authorization: "Bearer " + "a".repeat(400) },
                  body: JSON.stringify({ title: "t".repeat(200000) }),
                }).catch(() => {})
              }
            >
              Huge body
            </button>
            <button onClick={() => { for (let i = 0; i < 1000; i++) void fetch(`/api/todos?n=${i}`).catch(() => {}); }}>
              1,000 requests
            </button>
            {WORST_LOGS.map((fire, i) => (
              <button key={i} onClick={fire}>Log #{i + 1}</button>
            ))}
            <button onClick={fill1000}>1,000 storage keys</button>
          </div>
        </section>
      ) : null}
      <div
        role="group"
        aria-label="Data set"
        style={{
          position: "fixed", insetInline: 0, bottom: 4, margin: "0 auto", width: "fit-content",
          display: "flex", gap: 2, padding: 2, borderRadius: 999, background: "#e5e5e5",
          font: "12px system-ui", zIndex: 5,
        }}
      >
        {(["demo", "worst"] as const).map((m) => (
          <button
            key={m}
            aria-pressed={mode === m}
            onClick={() => choose(m)}
            style={{
              border: 0, borderRadius: 999, padding: "4px 10px", color: "#111",
              background: mode === m ? "#fff" : "transparent", cursor: "pointer",
            }}
          >
            {m === "demo" ? "Demo data" : "Worst case"}
          </button>
        ))}
      </div>
    </>
  );
}
