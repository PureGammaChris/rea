import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const dir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const destination = mkdtempSync(join(tmpdir(), "dsh-bundle-check-"));
const options = { cwd: dir, timeout: 90_000, maxBuffer: 1024 * 1024 };

try {
  // Compare the actual distributed profile with the checkout tested by npm test.
  const [pack] = JSON.parse(
    execFileSync(
      "npm",
      ["pack", "--json", "--ignore-scripts", "--pack-destination", destination],
      { ...options, encoding: "utf8" },
    ),
  );
  const names = pack.files.map((file) => file.path).sort();
  assert.deepEqual(
    names,
    ["LICENSE", "README.md", "cordis.patch.yml", "package.json"],
    `Unexpected bundle archive contents: ${names}`,
  );
  const archive = join(destination, pack.filename);
  const member = (name) =>
    execFileSync("tar", ["-xOzf", archive, `package/${name}`], options);
  const manifest = JSON.parse(member("package.json").toString("utf8"));
  assert.deepEqual(manifest.dsh, { bundle: { patch: "./cordis.patch.yml" } });

  const patch = member("cordis.patch.yml");
  assert.deepEqual(patch, readFileSync(join(dir, "cordis.patch.yml")));
  assert.deepEqual(member("README.md"), readFileSync(join(dir, "README.md")));
  const digest = createHash("sha256").update(patch).digest("hex");
  console.log(`Verified ${pack.filename}: ${names.join(", ")}`);
  console.log(`Profile patch SHA-256: ${digest}`);
} finally {
  rmSync(destination, { recursive: true, force: true });
}
