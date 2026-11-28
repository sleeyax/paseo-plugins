import type { PluginClientContext } from "@getpaseo/plugin/client";
import { createBackupsScreen } from "./client/backups-screen.tsx";
import { ExportScreen } from "./client/export-screen.tsx";
import { createImportFlow } from "./client/import-flow.ts";
import { createImportScreen } from "./client/import-screen.tsx";
import { OptionsScreen } from "./client/options-screen.tsx";

const IMPORT_SCREEN = "import";

export default function contribute(client: PluginClientContext) {
  const flow = createImportFlow(client.rpc.bind(client));
  const removers = [
    client.addSettingsScreen({ id: "export", title: "Export", icon: "Upload", Component: ExportScreen }),
    client.addSettingsScreen({ id: IMPORT_SCREEN, title: "Import", icon: "Download", Component: createImportScreen(flow) }),
    client.addSettingsScreen({ id: "backups", title: "Backups", icon: "History", Component: createBackupsScreen(flow, () => client.openSettings(IMPORT_SCREEN)) }),
    client.addSettingsScreen({ id: "options", title: "Options", icon: "SlidersHorizontal", Component: OptionsScreen }),
  ];
  return () => removers.forEach((remove) => void remove());
}
