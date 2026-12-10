import { useState } from "react";
import { LuCrosshair, LuGlobe, LuTerminal } from "react-icons/lu";

type Trigger = {
  id: string;
  label: string;
  tone?: "ok" | "warn" | "bad";
  counted?: boolean;
  run: () => void;
};

const groups: {
  title: string;
  Icon: typeof LuGlobe;
  note: string;
  triggers: Trigger[];
}[] = [
  {
    title: "Network",
    Icon: LuGlobe,
    note: "Requests with bodies, timing and cURL.",
    triggers: [
      { id: "ok", label: "GET 200", tone: "ok", run: () => void fetch("/demo/todos.json") },
      {
        id: "missing",
        label: "GET 404",
        tone: "bad",
        // Accept: JSON skips the dev server's HTML fallback, so this is a real 404.
        run: () =>
          void fetch("/demo/missing.json", { headers: { Accept: "application/json" } }),
      },
    ],
  },
  {
    title: "Console",
    Icon: LuTerminal,
    note: "Logs and errors with their stack.",
    triggers: [
      {
        id: "warn",
        label: "warn",
        tone: "warn",
        run: () => console.warn("Cart total is negative: -12.40"),
      },
      {
        id: "error",
        label: "error",
        tone: "bad",
        run: () =>
          console.error("Checkout failed", new Error("Payment provider timed out")),
      },
      {
        id: "rejection",
        label: "rejection",
        tone: "bad",
        run: () => void Promise.reject(new Error("Nobody caught this promise")),
      },
    ],
  },
  {
    title: "Grab",
    Icon: LuCrosshair,
    note: "Click any element to copy it for AI.",
    triggers: [
      {
        id: "grab",
        label: "Start grab",
        counted: false,
        // Loaded on click, so the page itself never ships the toolbar up front.
        run: () => void import("react-devbelt/plugins").then((m) => m.setGrabbing(true)),
      },
    ],
  },
];

// Buttons that give the Belt something to show, one group per Plugin.
export function Playground() {
  const [counts, setCounts] = useState<Record<string, number>>({});

  return (
    <section className="playground" aria-labelledby="playground-title">
      <header className="pg-head">
        <h2 id="playground-title">Try it on this page</h2>
        <span>The Belt is docked at the bottom.</span>
      </header>
      <div className="pg-grid">
        {groups.map(({ title, Icon, note, triggers }) => (
          <div className="pg-group" key={title}>
            <div className="pg-title">
              <Icon aria-hidden="true" /> {title}
            </div>
            <p className="pg-note">{note}</p>
            <div className="pg-triggers">
              {triggers.map((t) => {
                const count = counts[t.id] ?? 0;
                return (
                  <button
                    key={t.id}
                    className="pg-btn"
                    data-tone={t.tone}
                    onClick={() => {
                      t.run();
                      setCounts((c) => ({ ...c, [t.id]: (c[t.id] ?? 0) + 1 }));
                    }}
                  >
                    <span className="pg-dot" aria-hidden="true" />
                    {t.label}
                    {t.counted !== false && count > 0 && (
                      <span className="pg-count" key={count}>
                        ×{count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
