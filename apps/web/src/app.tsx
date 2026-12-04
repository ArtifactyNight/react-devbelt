import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@ui-sdk/react/accordion";
import { Button } from "@ui-sdk/react/button";
import {
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@ui-sdk/react/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import { FaGithub } from "react-icons/fa6";
import {
  LuArrowRight,
  LuBookOpen,
  LuCheck,
  LuChevronDown,
  LuCopy,
  LuCrosshair,
  LuNetwork,
  LuPause,
  LuPlay,
  LuPuzzle,
  LuTerminal,
} from "react-icons/lu";
import { SiNpm } from "react-icons/si";

const Demo = lazy(() => import("./demo"));

const repo = "https://github.com/ArtifactyNight/react-devbelt";
const npm = "https://www.npmjs.com/package/react-devbelt";
const install = "npx react-devbelt init";

const rise = (i: number) => ({ "--i": i }) as CSSProperties;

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

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            className="icon-btn"
            data-copied={copied}
            onClick={copy}
            aria-label="Copy command"
          />
        }
      >
        <span className="copy" aria-hidden="true">
          <LuCopy />
        </span>
        <span className="check" aria-hidden="true">
          <LuCheck />
        </span>
      </TooltipTrigger>
      <TooltipContent>{copied ? "Copied" : "Copy"}</TooltipContent>
    </Tooltip>
  );
}

const shots = [
  {
    id: "network",
    label: "Network",
    icon: LuNetwork,
    src: "/videos/network.mp4",
    poster: "/images/network.png",
    note: "Every fetch and XHR, with bodies, a list beside the detail, cURL export and replay.",
  },
  {
    id: "console",
    label: "Console",
    icon: LuTerminal,
    src: "/videos/console.mp4",
    poster: "/images/console.png",
    note: "Errors, warnings and unhandled rejections, with stacks.",
  },
  {
    id: "grab",
    label: "Grab",
    icon: LuCrosshair,
    src: "/videos/grab.mp4",
    poster: undefined,
    note: "Point at an element and copy it with its component stack and source location.",
  },
] as const;

const prefersReducedMotion = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

// Each clip plays once while a bar fills along its tab, then the next one starts. Hovering the
// stage or the pause button stops the tour. Reduced motion loops the clip instead of advancing.
function Showcase() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const loop = prefersReducedMotion();
  const current = shots[index];

  useEffect(() => {
    if (!video) return;
    if (paused || hovering) video.pause();
    else void video.play().catch(() => {});
  }, [video, paused, hovering]);

  useEffect(() => {
    if (!video) return;
    let raf = 0;
    const tick = () => {
      const p = video.duration ? video.currentTime / video.duration : 0;
      rootRef.current?.style.setProperty("--p", String(p));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [video]);

  return (
    <div
      className="showcase"
      ref={rootRef}
      onPointerEnter={() => setHovering(true)}
      onPointerLeave={() => setHovering(false)}
    >
      <Tabs
        value={current.id}
        onValueChange={(next) => {
          const i = shots.findIndex((s) => s.id === next);
          if (i >= 0) setIndex(i);
        }}
      >
        <TabsList aria-label="Tools">
          {shots.map((s, i) => (
            <TabsTab
              key={s.id}
              value={s.id}
              data-done={i < index ? "" : undefined}
            >
              <s.icon aria-hidden="true" />
              {s.label}
            </TabsTab>
          ))}
        </TabsList>
        {shots.map((s) => (
          <TabsPanel key={s.id} value={s.id}>
            <video
              ref={setVideo}
              src={s.src}
              poster={s.poster}
              aria-label={`${s.label} window open in the Belt`}
              autoPlay
              loop={loop}
              muted
              playsInline
              preload="metadata"
              onEnded={() => setIndex((i) => (i + 1) % shots.length)}
            />
            <button
              type="button"
              className="tour-toggle"
              aria-label={paused ? "Resume tour" : "Pause tour"}
              onClick={() => setPaused((v) => !v)}
            >
              {paused ? (
                <LuPlay aria-hidden="true" />
              ) : (
                <LuPause aria-hidden="true" />
              )}
            </button>
          </TabsPanel>
        ))}
      </Tabs>
      {/* Every note takes part in layout, so the tour never moves the page below. */}
      <div className="stage-note">
        {shots.map((s) => (
          <p key={s.id} data-current={s === current ? "" : undefined}>
            {s.note}
          </p>
        ))}
      </div>
    </div>
  );
}

const features = [
  {
    title: "Network",
    text: "Every fetch and XHR, with bodies, a list beside the detail, cURL export and replay. Auth headers are masked.",
  },
  {
    title: "Console",
    text: "Errors, warnings, uncaught errors and unhandled rejections, with stacks.",
  },
  {
    title: "Viewport",
    text: "Frame the page as a phone, iPad or laptop without leaving the tab.",
  },
  {
    title: "Grab",
    text: "Point at an element and copy it with its component stack and source location.",
  },
  {
    title: "Debug bundle",
    text: "Page, viewport, errors and failed requests in one paste for your AI assistant.",
  },
  {
    title: "Agent tools",
    text: "Browser agents read all of it through WebMCP and window.devbelt. Read-only by default.",
  },
];

const faq = [
  {
    value: "prod",
    q: "Does it end up in my production build?",
    a: "No. <DevBelt /> renders nothing on the server and in production, and a production bundle drops its code. This site keeps it on purpose, so you can try it.",
  },
  {
    value: "frameworks",
    q: "Which frameworks does it work with?",
    a: "React 19 and newer. Next.js 16.3+ captures requests before hydration through withDevBelt. Vite, Create React App and other apps import react-devbelt/install first.",
  },
  {
    value: "secrets",
    q: "Can it see my secrets?",
    a: "It reads request and response bodies and console output. Header credentials are masked, and values whose key looks secret are redacted in the toolbar, Agent tools and the Debug bundle. Agent tools are read-only unless you turn writes on per plugin.",
  },
  {
    value: "plugins",
    q: "Can I add my own tool?",
    a: "Yes. The built-ins are plugins too. The plugin API is apiVersion 1 and may change before 1.0.",
  },
];

const calls: { label: string; run: () => unknown }[] = [
  { label: "fetch 200", run: () => fetch("/demo/todos.json") },
  { label: "fetch 404", run: () => fetch("/demo/missing.json") },
  { label: "console.warn", run: () => console.warn("This looks suspicious") },
  {
    label: "console.error",
    run: () => console.error("Something broke", new Error("boom")),
  },
  {
    label: "unhandled rejection",
    run: () => Promise.reject(new Error("nobody caught this")),
  },
];

export function App() {
  const idle = useIdle();

  return (
    <>
      <div className="wrap">
        <header className="top rise" style={rise(0)}>
          <a className="brand" href="/">
            <span className="brand-mark" aria-hidden="true" />
            react-devbelt
          </a>
          <nav className="nav" aria-label="Links">
            <a href={`${repo}/blob/main/docs/guide.md`}>
              <LuBookOpen aria-hidden="true" />{" "}
              <span className="label">Docs</span>
            </a>
            <a href={npm}>
              <SiNpm aria-hidden="true" /> <span className="label">npm</span>
            </a>
            <a href={repo}>
              <FaGithub aria-hidden="true" />{" "}
              <span className="label">GitHub</span>
            </a>
          </nav>
        </header>

        <main>
          <div className="hero">
            <div className="hero-copy">
              <h1 className="rise" style={rise(2)}>
                The toolbar your dev server was missing.
              </h1>
              <p className="lead rise" style={rise(3)}>
                Network, console, viewport, grab. One belt that floats over your
                app and ships none of itself to production.
              </p>
              <div className="install rise" style={rise(4)}>
                <span>
                  <span className="prompt">$</span>
                  <code>{install}</code>
                </span>
                <CopyButton text={install} />
              </div>
              <div className="actions rise" style={rise(5)}>
                <Button
                  className="btn primary"
                  render={<a href={`${repo}#-install`} />}
                >
                  Get started <LuArrowRight aria-hidden="true" />
                </Button>
                <Button className="btn" render={<a href={repo} />}>
                  <FaGithub aria-hidden="true" /> GitHub
                </Button>
              </div>
            </div>
            <div className="hero-shot rise" style={rise(4)}>
              <Showcase />
            </div>
          </div>

          <section aria-labelledby="what">
            <h2 id="what">Everything you reach for, in one place.</h2>
            <p className="sub">
              Tools open as windows over your page. Shadow root, own stylesheet:
              your CSS stays untouched. The built-ins are plugins too. Storage,
              Breakpoint, Capture and TanStack Query are opt-in, and you can
              write your own.
            </p>
            <dl className="specs">
              {features.map((f) => (
                <div className="spec" key={f.title}>
                  <dt>{f.title}</dt>
                  <dd>{f.text}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="faq">
            <h2 id="faq">Before you add it.</h2>
            <Accordion defaultValue={["prod"]}>
              {faq.map((f) => (
                <AccordionItem key={f.value} value={f.value}>
                  <AccordionHeader>
                    <AccordionTrigger>
                      {f.q}
                      <LuChevronDown aria-hidden="true" />
                    </AccordionTrigger>
                  </AccordionHeader>
                  <AccordionPanel>
                    <p>{f.a}</p>
                  </AccordionPanel>
                </AccordionItem>
              ))}
            </Accordion>
          </section>

          <section aria-labelledby="try">
            <div className="try">
              <h2 id="try">Try it on this page.</h2>
              <p className="sub">
                The Belt is at the bottom of your screen. Fire something, then
                open Network or Console. Press <kbd>G</kbd> to grab an element,{" "}
                <kbd>2</kbd>–<kbd>6</kbd> to frame the page.
              </p>
              <div className="chips">
                {calls.map((c) => (
                  <Button key={c.label} onClick={() => void c.run()}>
                    {c.label}
                  </Button>
                ))}
              </div>
              <p className="hint">
                This site is the one place the Belt stays in a production build,
                on purpose.
              </p>
            </div>
          </section>
        </main>

        <footer>
          <span>MIT licensed. 0.x: the plugin API may change before 1.0.</span>
          <nav aria-label="Footer">
            <a href={repo}>
              <FaGithub aria-hidden="true" /> GitHub
            </a>
            <a href={npm}>
              <SiNpm aria-hidden="true" /> npm
            </a>
            <a href={`${repo}/blob/main/docs/plugins.md`}>
              <LuPuzzle aria-hidden="true" /> Write a plugin
            </a>
          </nav>
        </footer>
      </div>

      {idle && (
        <Suspense fallback={null}>
          <Demo />
        </Suspense>
      )}
    </>
  );
}
