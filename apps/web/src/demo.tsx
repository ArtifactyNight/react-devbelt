// Everything heavy lives here, so the page itself loads without the toolbar.
import "react-devbelt/install";
import { DevBelt } from "react-devbelt";
import { defaultPlugins } from "react-devbelt/plugins";

const plugins = defaultPlugins();

export default function Demo() {
  return <DevBelt plugins={plugins} />;
}
