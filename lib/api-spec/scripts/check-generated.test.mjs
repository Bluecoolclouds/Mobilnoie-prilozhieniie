import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";
import {
  checkGeneratedArtifacts,
  formatDifferences,
} from "./check-generated.mjs";

const fixtureRoots = [];

afterEach(async () => {
  await Promise.all(
    fixtureRoots.splice(0).map((fixtureRoot) =>
      rm(fixtureRoot, { recursive: true, force: true }),
    ),
  );
});

async function createFixture({ committed, generated }) {
  const fixtureRoot = await mkdtemp(
    path.join(os.tmpdir(), "meduha-api-codegen-test-"),
  );
  fixtureRoots.push(fixtureRoot);

  for (const [treeName, files] of [
    ["committed", committed],
    ["generated", generated],
  ]) {
    for (const [fileName, content] of Object.entries(files ?? {})) {
      const filePath = path.join(fixtureRoot, treeName, "artifacts", fileName);
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, content);
    }
  }

  return fixtureRoot;
}

test("passes when a temporary generated fixture is up to date", async () => {
  const fixtureRoot = await createFixture({
    committed: {
      "api.ts": "export const endpoint = '/api';\n",
      "types/user.ts": "export type User = { id: string };\n",
    },
    generated: {
      "api.ts": "export const endpoint = '/api';\n",
      "types/user.ts": "export type User = { id: string };\n",
    },
  });

  const differences = await checkGeneratedArtifacts({
    committedRoot: path.join(fixtureRoot, "committed"),
    generatedRoot: path.join(fixtureRoot, "generated"),
    directories: ["artifacts"],
  });

  assert.deepEqual(differences, []);
});

test("reports when the committed artifact directory is missing", async () => {
  const fixtureRoot = await createFixture({
    generated: {
      "api.ts": "export const endpoint = '/api';\n",
    },
  });

  const differences = await checkGeneratedArtifacts({
    committedRoot: path.join(fixtureRoot, "committed"),
    generatedRoot: path.join(fixtureRoot, "generated"),
    directories: ["artifacts"],
  });

  assert.deepEqual(differences, ["artifacts/committed directory is missing"]);
  assert.match(
    formatDifferences(differences),
    /- artifacts\/committed directory is missing/,
  );
});

test("reports when the generated artifact directory is missing", async () => {
  const fixtureRoot = await createFixture({
    committed: {
      "api.ts": "export const endpoint = '/api';\n",
    },
  });

  const differences = await checkGeneratedArtifacts({
    committedRoot: path.join(fixtureRoot, "committed"),
    generatedRoot: path.join(fixtureRoot, "generated"),
    directories: ["artifacts"],
  });

  assert.deepEqual(differences, ["artifacts/generated directory is missing"]);
  assert.match(
    formatDifferences(differences),
    /- artifacts\/generated directory is missing/,
  );
});

test("reports when the committed artifact path is not a directory", async () => {
  const fixtureRoot = await createFixture({
    committed: {
      "api.ts": "export const endpoint = '/api';\n",
    },
    generated: {
      "api.ts": "export const endpoint = '/api';\n",
    },
  });
  const committedArtifactDirectory = path.join(
    fixtureRoot,
    "committed",
    "artifacts",
  );
  await rm(committedArtifactDirectory, { recursive: true });
  await writeFile(committedArtifactDirectory, "not a directory\n");

  const differences = await checkGeneratedArtifacts({
    committedRoot: path.join(fixtureRoot, "committed"),
    generatedRoot: path.join(fixtureRoot, "generated"),
    directories: ["artifacts"],
  });

  assert.deepEqual(differences, ["artifacts/committed path is not a directory"]);
  assert.match(
    formatDifferences(differences),
    /- artifacts\/committed path is not a directory/,
  );
});

test("reports when the generated artifact path is not a directory", async () => {
  const fixtureRoot = await createFixture({
    committed: {
      "api.ts": "export const endpoint = '/api';\n",
    },
    generated: {
      "api.ts": "export const endpoint = '/api';\n",
    },
  });
  const generatedArtifactDirectory = path.join(
    fixtureRoot,
    "generated",
    "artifacts",
  );
  await rm(generatedArtifactDirectory, { recursive: true });
  await writeFile(generatedArtifactDirectory, "not a directory\n");

  const differences = await checkGeneratedArtifacts({
    committedRoot: path.join(fixtureRoot, "committed"),
    generatedRoot: path.join(fixtureRoot, "generated"),
    directories: ["artifacts"],
  });

  assert.deepEqual(differences, ["artifacts/generated path is not a directory"]);
  assert.match(
    formatDifferences(differences),
    /- artifacts\/generated path is not a directory/,
  );
});

test("reports missing, extra, and changed files with actionable diagnostics", async () => {
  const fixtureRoot = await createFixture({
    committed: {
      "unchanged.ts": "export const unchanged = true;\n",
      "missing-from-regeneration.ts": "export const oldFile = true;\n",
      "changed.ts": "export const value = 'committed';\n",
    },
    generated: {
      "unchanged.ts": "export const unchanged = true;\n",
      "extra-in-regeneration.ts": "export const newFile = true;\n",
      "changed.ts": "export const value = 'generated';\n",
    },
  });

  const differences = await checkGeneratedArtifacts({
    committedRoot: path.join(fixtureRoot, "committed"),
    generatedRoot: path.join(fixtureRoot, "generated"),
    directories: ["artifacts"],
  });

  assert.deepEqual(differences, [
    "artifacts/changed.ts (content differs)",
    "artifacts/extra-in-regeneration.ts (missing from repository)",
    "artifacts/missing-from-regeneration.ts (missing from regeneration)",
  ]);

  const diagnostic = formatDifferences(differences);
  assert.match(diagnostic, /API generated artifacts are out of sync/);
  assert.match(
    diagnostic,
    /Regenerate them with `pnpm --filter @workspace\/api-spec run codegen`/,
  );
  for (const difference of differences) {
    assert.ok(diagnostic.includes(`- ${difference}`));
  }
});