import type { PluginServerContext } from "@getpaseo/plugin/server";
import { runPaseo } from "./server/cli.ts";
import { paseoHome } from "./server/paths.ts";
import { createService } from "./server/service.ts";
import * as contracts from "./shared/contracts.ts";
import { PLUGIN_ID } from "./shared/identity.ts";
import { DEFAULT_SETTINGS, settingsDocument } from "./shared/settings.ts";

const OK = { ok: true } as const;

export default function contribute(server: PluginServerContext) {
  const log = (message: string) => console.warn(`${PLUGIN_ID}: ${message}`);
  const settings = server.registerSettings(settingsDocument);

  const service = createService({
    home: paseoHome(),
    run: runPaseo,
    log,
    now: () => new Date(),
    async ownSettings() {
      const current = await settings.read();
      if (current.status === "ready") return current.values;
      log(`using the default settings, since the saved ones are invalid: ${current.error}`);
      return DEFAULT_SETTINGS;
    },
  });

  server.handle(contracts.getPaths, () => service.paths());
  server.handle(contracts.listPlugins, async (_input, { paseo }) => ({ plugins: await service.plugins(paseo) }));
  server.handle(contracts.listPaseo, async (_input, { paseo }) => ({ categories: await service.paseoCategories(paseo) }));
  server.handle(contracts.exportSettings, async ({ pluginIds, paseo: categories }, { paseo }) => ({ text: await service.exportText(paseo, pluginIds, categories) }));
  server.handle(contracts.saveFile, async ({ text }) => ({ path: await service.saveFile(text) }));
  server.handle(contracts.loadFile, () => service.loadFile());
  server.handle(contracts.previewImport, ({ text }, { paseo }) => service.preview(paseo, text));
  server.handle(contracts.applyImport, ({ text, selections, paseo: paseoSelection }, { paseo }) => service.apply(paseo, text, selections, paseoSelection));
  server.handle(contracts.reloadPlugin, ({ pluginId }) => service.reload(pluginId));
  server.handle(contracts.listBackups, async () => ({ backups: await service.listBackups() }));
  server.handle(contracts.createBackup, async (_input, { paseo }) => ({ name: await service.createBackup(paseo) }));
  server.handle(contracts.readBackup, async ({ name }) => ({ text: await service.readBackup(name) }));
  server.handle(contracts.deleteBackup, async ({ name }) => {
    await service.deleteBackup(name);
    return OK;
  });

  return () => {};
}
