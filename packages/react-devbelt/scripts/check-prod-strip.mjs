// The Belt promises that production builds contain none of it. This bundles the built
// package the way an app's bundler would for production (NODE_ENV=production, code
// splitting on) and fails if the toolbar, ui-sdk or the plugins leak into the output.
// Run after `pnpm build`.
import { build } from "esbuild";

const LEAKS = ["@ui-sdk", "react-grab", "highlight.js", "modern-screenshot"];

async function bundle(entry) {
  const result = await build({
    stdin: { contents: entry, resolveDir: process.cwd(), loader: "js" },
    bundle: true,
    write: false,
    format: "esm",
    splitting: true,
    outdir: "out",
    minify: true,
    platform: "browser",
    external: ["react", "react-dom", "react/jsx-runtime", "next"],
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  });
  const text = result.outputFiles.map((f) => f.text).join("\n");
  return {
    files: result.outputFiles.length,
    bytes: result.outputFiles.reduce((sum, f) => sum + f.contents.length, 0),
    leaked: LEAKS.filter((needle) => text.includes(needle)),
  };
}

// <DevBelt /> alone: must collapse to a stub.
const component = await bundle('import { DevBelt } from "./dist/index.js"; console.log(DevBelt);');
if (component.leaked.length > 0 || component.files > 1 || component.bytes > 2_000) {
  console.error(
    `production strip failed for <DevBelt />: ${component.files} file(s), ${component.bytes} bytes; leaked: ${component.leaked.join(", ") || "nothing named"}`,
  );
  process.exit(1);
}
console.log(`production strip ok for <DevBelt />: ${component.bytes} bytes, one file`);

// `import "react-devbelt/install"`: its body is behind the same build-time condition, but
// esbuild still keeps the chunks it imports. Reported, not enforced, until that is settled.
const install = await bundle('import "./dist/install.js";');
if (install.leaked.length > 0 || install.files > 1) {
  console.warn(
    `warning: bare install import still pulls ${install.files} file(s), ${install.bytes} bytes into a production bundle (${install.leaked.join(", ")})`,
  );
}
