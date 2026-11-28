import type { PaseoApi } from "@getpaseo/client";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { RunPaseo } from "./cli.ts";
import type { InstalledPlugin } from "./plan.ts";

const DEFAULT_REGISTRY_HOST = "plugins.paseo.sh";
const LIST_TIMEOUT_MS = 15_000;

const registrySchema = z.object({ url: z.string(), id: z.string() });
const identitySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("directory"), path: z.string() }),
  z.object({ kind: z.literal("git"), remote: z.string(), pluginPath: z.string(), registry: registrySchema.optional() }),
  z.object({ kind: z.literal("npm"), packageName: z.string(), pluginPath: z.string(), registry: registrySchema.optional() }),
]);
export type SourceIdentity = z.infer<typeof identitySchema>;

const listingSchema = z.array(z.object({ id: z.string(), installation: z.object({ identity: identitySchema }).optional() }).loose());

/** Mirrors how `paseo plugin ls` prints a source, in a form `paseo plugin add` accepts. */
export function formatSource(identity: SourceIdentity): string {
  if (identity.kind === "directory") return identity.path;
  if (identity.registry) {
    const host = new URL(identity.registry.url).host;
    return host === DEFAULT_REGISTRY_HOST ? identity.registry.id : `${host}/${identity.registry.id}`;
  }
  const source = identity.kind === "npm" ? `npm:${identity.packageName}` : `git:${identity.remote}`;
  return identity.pluginPath === "." ? source : `${source}:${identity.pluginPath}`;
}

/**
 * The installed plugins come from the daemon config, which the SDK exposes.
 * Install sources only come from the CLI, so a missing CLI costs the sources and nothing else.
 */
export async function listInstalled(paseo: PaseoApi, run: RunPaseo, log: (message: string) => void): Promise<Map<string, InstalledPlugin>> {
  const [{ config }, sources] = await Promise.all([paseo.config.get(), listSources(run, log)]);
  const configured = Object.entries(config.plugins ?? {});
  const plugins = await Promise.all(
    configured.map(async ([id, entry]): Promise<InstalledPlugin> => {
      const manifest = await readManifest(entry.path);
      return { id, name: manifest.name ?? id, description: manifest.description, source: sources.get(id) ?? null, enabled: entry.enabled !== false };
    }),
  );
  return new Map(plugins.map((plugin) => [plugin.id, plugin]));
}

async function listSources(run: RunPaseo, log: (message: string) => void): Promise<Map<string, string>> {
  try {
    const listing = listingSchema.parse(JSON.parse(await run(["plugin", "ls", "--json"], LIST_TIMEOUT_MS)));
    return new Map(listing.flatMap((plugin) => (plugin.installation ? [[plugin.id, formatSource(plugin.installation.identity)] as const] : [])));
  } catch (error) {
    log(`could not read install sources: ${error instanceof Error ? error.message : String(error)}`);
    return new Map();
  }
}

async function readManifest(directory: string): Promise<{ name: string | null; description: string | null }> {
  try {
    const manifest: unknown = JSON.parse(await readFile(path.join(directory, "paseo-plugin.json"), "utf8"));
    return { name: manifestText(manifest, "name"), description: manifestText(manifest, "description") };
  } catch {
    return { name: null, description: null };
  }
}

function manifestText(manifest: unknown, field: "name" | "description"): string | null {
  const value = typeof manifest === "object" && manifest !== null && field in manifest ? (manifest as Record<string, unknown>)[field] : null;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
