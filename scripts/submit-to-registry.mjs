import { execFileSync } from "node:child_process";

const OWNER = "sleeyax";
const REPOSITORY_URL = `https://github.com/${OWNER}/paseo-plugins`;
const REGISTRY = "getpaseo/plugins";

export function submitReleases(outputs, registry) {
  const listedSlugs = registry.listedSlugs();
  const openTitles = registry.openTitles();
  for (const path of JSON.parse(outputs.paths_released)) {
    const slug = path.match(/^plugins\/([^/]+)$/)?.[1];
    if (!listedSlugs.includes(slug)) {
      console.log(`Skipped ${path}: not listed on the registry`);
      continue;
    }
    const tag = outputs[`${path}--tag_name`];
    const manifest = registry.manifest(tag, slug);
    if (openTitles.includes(manifest.name)) {
      console.log(`Skipped ${path}: its previous submission is still open`);
      continue;
    }
    const record = registry.record(slug);
    const pinned = record.artifact.tag ?? record.artifact.commit;
    const body = [
      "### Source",
      "",
      `${REPOSITORY_URL}/tree/${tag}/${path}`,
      "",
      "### Categories",
      "",
      ...checklist(registry.categories(), record.categories),
      "",
      `Update for the existing \`${OWNER}/${slug}\` listing, from \`${pinned}\` to \`${tag}\`.`,
      ...raisedMinimumNote(registry.manifest(pinned, slug), manifest),
      `Changelog: ${REPOSITORY_URL}/blob/${tag}/${path}/CHANGELOG.md`,
      "",
    ].join("\n");
    registry.createIssue({ title: manifest.name, body });
  }
}

function checklist(categories, tickedSlugs) {
  const ticked = tickedSlugs
    .map((slug) => categories.find((category) => category.slug === slug))
    .filter(Boolean);
  // The registry takes the first tick as the main category, so the ticked lines follow the record's order.
  const nextTicked = ticked.values();
  return categories.map((category) =>
    ticked.includes(category) ? `- [x] ${nextTicked.next().value.label}` : `- [ ] ${category.label}`,
  );
}

function raisedMinimumNote(before, after) {
  const from = minimumPaseo(before);
  const to = minimumPaseo(after);
  if (!to || (from && compareVersions(to, from) <= 0)) return [];
  return [`This release requires Paseo ${to} or newer${from ? `, up from ${from}` : ""}.`];
}

function minimumPaseo(manifest) {
  return manifest.requirements?.paseo?.match(/^>=\s*(\d+\.\d+\.\d+)$/)?.[1];
}

function compareVersions(a, b) {
  return a.localeCompare(b, "en", { numeric: true });
}

function run(command, args, options) {
  return execFileSync(command, args, { encoding: "utf8", stdio: ["pipe", "pipe", "inherit"], ...options });
}

function registryFile(path) {
  return JSON.parse(
    run("gh", ["api", `repos/${REGISTRY}/contents/${path}`, "-H", "Accept: application/vnd.github.raw+json"]),
  );
}

const githubRegistry = {
  listedSlugs: () =>
    JSON.parse(run("gh", ["api", `repos/${REGISTRY}/contents/plugins/${OWNER}`]))
      .filter(({ name }) => name.endsWith(".json"))
      .map(({ name }) => name.slice(0, -".json".length)),
  record: (slug) => registryFile(`plugins/${OWNER}/${slug}.json`),
  categories: () => registryFile("categories.json"),
  openTitles: () =>
    JSON.parse(
      run("gh", ["issue", "list", "-R", REGISTRY, "--state", "open", "--author", "@me", "--limit", "200", "--json", "title"]),
    ).map(({ title }) => title),
  manifest: (ref, slug) => JSON.parse(run("git", ["show", `${ref}:plugins/${slug}/paseo-plugin.json`])),
  createIssue: ({ title, body }) =>
    console.log(
      run("gh", ["issue", "create", "-R", REGISTRY, "--title", title, "--body-file", "-"], { input: body }).trim(),
    ),
};

if (import.meta.main) {
  submitReleases(JSON.parse(process.env.RELEASE_OUTPUTS), githubRegistry);
}
