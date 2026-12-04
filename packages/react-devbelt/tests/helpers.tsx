import type { ReactNode } from "react";

import { defaultAiTools } from "../src/plugins/ai-handoff/ai-tools";
import type { ToolbarApi } from "../src/plugin-api";
import { ToolbarContext } from "../src/ui/toolbar/context";

/** A toolbar API that does nothing, for rendering one plugin component alone. */
export function stubApi(overrides: Partial<ToolbarApi> = {}): ToolbarApi {
  return {
    container: document.body,
    root: document,
    openWindow() {},
    closeSettings: () => {},
  closeWindow() {},
    toggleWindow() {},
    debugContext: () => [],
    debugSections: () => [],
    holdEscape: () => () => {},
    setHidden() {},
    isHidden: () => false,
    aiTools: defaultAiTools,
    ...overrides,
  };
}

export function StubToolbar({ children }: { children: ReactNode }) {
  return (
    <ToolbarContext.Provider value={stubApi()}>{children}</ToolbarContext.Provider>
  );
}
