import type { DevBeltPlugin } from "../plugin-api";
import { bundle } from "./bundle";
import { consolePlugin } from "./console";
import { display } from "./display";
import { grab } from "./grab";
import { network } from "./network";
import { openInEditor } from "./open-in-editor";
import { viewport } from "./viewport";

export { bundle } from "./bundle";
export { breakpoint, type BreakpointOptions } from "./breakpoint";
export { capture, type CaptureOptions } from "./capture";
export { consolePlugin } from "./console";
export { display, type DisplayOptions } from "./display";
export { grab, setGrabbing } from "./grab";
export {
  openInEditor,
  setOpening,
  type EditorChoice,
  type EditorId,
  type OpenInEditorOptions,
} from "./open-in-editor";
export { network } from "./network";
export { storage, type StorageOptions } from "./storage";
export { viewport } from "./viewport";

/** Viewport, Grab, Open in editor, Network, Console, Display and Copy debug bundle, in toolbar order. */
export function defaultPlugins(): DevBeltPlugin[] {
  return [viewport(), grab(), openInEditor(), network(), consolePlugin(), bundle(), display()];
}
