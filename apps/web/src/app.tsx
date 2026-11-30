import { lazy, Suspense, useEffect, useState } from "react";

const Demo = lazy(() => import("./demo"));

const repo = "https://github.com/ArtifactyNight/react-devbelt";

// Waits until the browser is idle, so the toolbar never competes with the first paint.
function useIdle() {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const run = () => setIdle(true);
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(run, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(run, 800);
    return () => clearTimeout(id);
  }, []);
  return idle;
}

const calls: { label: string; run: () => unknown }[] = [
  { label: "GET 200", run: () => fetch("/demo/todos.json") },
  { label: "GET 404", run: () => fetch("/demo/missing.json") },
  { label: "console.warn", run: () => console.warn("This looks suspicious") },
  { label: "console.error", run: () => console.error("Something broke", new Error("boom")) },
  { label: "Unhandled rejection", run: () => Promise.reject(new Error("nobody caught this")) },
];

export function App() {
  const idle = useIdle();
  return (
    <main>
      <h1>react-devbelt</h1>
      <p className="lead">
        A dev toolbar for React and Next.js. Network, console, viewport, grab. One belt.
      </p>
      <pre>
        <code>npx react-devbelt init</code>
      </pre>
      <nav className="links">
        <a href={repo}>GitHub</a>
        <a href="https://www.npmjs.com/package/react-devbelt">npm</a>
        <a href={`${repo}#readme`}>Docs</a>
      </nav>

      <section>
        <h2>Try it on this page</h2>
        <p>
          The Belt is floating at the bottom of the screen. Fire something below, then open
          Network or Console. Press <kbd>G</kbd> to grab an element, or <kbd>2</kbd>–<kbd>6</kbd>{" "}
          to frame the page as a device.
        </p>
        <div className="buttons">
          {calls.map((c) => (
            <button key={c.label} type="button" onClick={() => void c.run()}>
              {c.label}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>Screenshots</h2>
        <img
          src="/images/network.png"
          alt="The Belt over a page, with the Network window open showing requests and a waterfall"
          width="1800"
          height="1125"
          loading="lazy"
        />
        <div className="shots">
          <img src="/images/console.png" alt="The Console window listing an error and a warning" width="1800" height="1125" loading="lazy" />
          <img src="/images/viewport.png" alt="The page framed as a phone with the Viewport size buttons in the Belt" width="1800" height="1125" loading="lazy" />
        </div>
      </section>

      {idle && (
        <Suspense fallback={null}>
          <Demo />
        </Suspense>
      )}
    </main>
  );
}
