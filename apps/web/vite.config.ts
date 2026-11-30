import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// react-devbelt checks `process.env.NODE_ENV !== "production"` and drops itself from production
// builds. This site is the one place that should keep it, so only the package's own files are
// rewritten. React and the rest of the page still build for production.
function keepDevBelt(): Plugin {
  return {
    name: "keep-devbelt",
    enforce: "pre",
    apply: "build",
    transform(code, id) {
      if (!/react-devbelt[\\/]dist[\\/]/.test(id)) return;
      return code
        .replaceAll('process.env.NODE_ENV !== "production"', "true")
        .replaceAll('process.env.NODE_ENV === "production"', "false");
    },
  };
}

export default defineConfig({ plugins: [keepDevBelt(), react()] });
