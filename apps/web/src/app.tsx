import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Button } from "@ui-sdk/react/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import { FaGithub } from "react-icons/fa6";
import {
  LuArrowRight,
  LuBookOpen,
  LuCheck,
  LuCopy,
} from "react-icons/lu";
import { SiNpm } from "react-icons/si";
import LightRays from "./light-rays";
import { Playground } from "./playground";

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

function useDarkScheme() {
  const [dark, setDark] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const update = () => setDark(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return dark;
}

// Soft light from the top of the page, behind the hero. Light pages get the ink variant.
function HeroRays() {
  const dark = useDarkScheme();
  return (
    <div className="hero-rays" aria-hidden="true">
      <LightRays
        raysOrigin="top-center"
        raysColor={dark ? "#ffffff" : "#0369a1"}
        lightMode={!dark}
        raysSpeed={0.6}
        lightSpread={0.6}
        rayLength={1.4}
        glow={0.5}
        haze={0.25}
        intensity={dark ? 0.9 : 0.6}
        mouseInfluence={0.05}
        cursorShadow={false}
        clickPulse={false}
      />
    </div>
  );
}

export function App() {
  const idle = useIdle();

  return (
    <>
      <HeroRays />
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
            <h1 className="rise" style={rise(2)}>
              Dev tools that live on your page
            </h1>
            <p className="lead rise" style={rise(3)}>
              A toolbar for React apps in development. See requests, errors and
              the code behind any element, right on the page.
            </p>
            <div className="hero-cta rise" style={rise(4)}>
              <div className="install">
                <span>
                  <span className="prompt">$</span>
                  <code>{install}</code>
                </span>
                <CopyButton text={install} />
              </div>
              <a className="hero-link" href={`${repo}#-install`}>
                Get started <LuArrowRight aria-hidden="true" />
              </a>
            </div>
            <div className="hero-demo rise" style={rise(5)}>
              <Playground />
            </div>
          </div>
        </main>
      </div>

      {idle && (
        <Suspense fallback={null}>
          <Demo />
        </Suspense>
      )}
    </>
  );
}
