import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const manifest = JSON.parse(
  readFileSync(resolve(root, "package.json"), "utf8"),
);
const upstream = JSON.parse(
  readFileSync(resolve(root, "../..", "package.json"), "utf8"),
);
const patch = readFileSync(resolve(root, "cordis.patch.yml"), "utf8");
const lines = patch.split(/\r?\n/).filter((line) => !/^\s*(#|$)/.test(line));

test("Harness bundle manifest selects a shipped patch and a unique package", () => {
  assert.equal(manifest.name, "dsh-rea-bundle");
  assert.deepEqual(manifest.dsh, { bundle: { patch: "./cordis.patch.yml" } });
  assert.equal(manifest.private, false);
  assert.ok(manifest.files.includes("cordis.patch.yml"));
  assert.match(manifest.engines.node, /22\.23\.4/);
});

test("the reviewed patch leaves the host model and provider untouched", () => {
  // Compare all active lines, including YAML indentation. Checking individual
  // keys would also pass a second operation that overwrote the user's model.
  // A CLI version bump can follow the root package without changing this snapshot.
  assert.equal(upstream.name, "rea-agents");
  assert.deepEqual(lines, [
    "- insert:",
    "    - id: rea-mcp",
    '      name: "@deepseek-ai/dsh-mcp-client"',
    "      config:",
    "        serverName: rea",
    "        transport: stdio",
    "        command: npx",
    "        args:",
    "          - --yes",
    `          - rea-agents@${upstream.version}`,
    "          - mcp",
    "        failOnStartupError: true",
    "        reconnect:",
    "          enabled: true",
    "          initialDelayMs: 500",
    "          maxDelayMs: 30000",
    "          maxAttempts: 10",
  ]);
});

test("installation has a pinned client and no lifecycle scripts", () => {
  assert.equal(
    Object.keys(manifest.scripts).some((s) =>
      /^(pre|post)?install$|^prepare$/.test(s),
    ),
    false,
  );
  assert.equal(
    manifest.dependencies["@deepseek-ai/dsh-mcp-client"],
    "0.2.1-rc.3",
  );
});

test("the packaged Flash guide links to resources outside the four-file bundle", () => {
  const readme = readFileSync(resolve(root, "README.md"), "utf8");
  assert.match(readme, /V4\.1 Flash 1214/);
  const links = Array.from(readme.matchAll(/\]\(([^)]+)\)/g), (match) => match[1]);
  for (const remote of [
    "docs/deepseek-harness.md",
    "integrations/deepseek-harness/CHANGELOG.md",
  ]) {
    assert.ok(links.includes(`https://github.com/PureGammaChris/rea/blob/main/${remote}`));
  }
  for (const link of links) {
    if (link.startsWith("https://") || link.startsWith("#")) continue;
    assert.ok(manifest.files.includes(link), `Missing from npm archive: ${link}`);
  }
});
