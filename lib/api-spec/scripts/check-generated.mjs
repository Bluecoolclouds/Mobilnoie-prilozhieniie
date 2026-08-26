import { cp, mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const packageDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const repositoryRoot = path.resolve(packageDirectory, "..", "..");
export const generatedDirectories = [
  "lib/api-client-react/src/generated",
  "lib/api-zod/src/generated",
];

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(
        ...(await listFiles(entryPath)).map((file) =>
          path.join(entry.name, file),
        ),
      );
    } else if (entry.isFile()) {
      files.push(entry.name);
    }
  }

  return files.sort();
}

export async function compareGeneratedDirectory(
  committedDirectory,
  generatedDirectory,
) {
  const [committedStats, generatedStats] = await Promise.all([
    stat(committedDirectory).catch(() => null),
    stat(generatedDirectory).catch(() => null),
  ]);

  if (!committedStats || !generatedStats) {
    return [
      `${committedStats ? "generated" : "committed"} directory is missing`,
    ];
  }

  const nonDirectoryTrees = [
    !committedStats.isDirectory() && "committed",
    !generatedStats.isDirectory() && "generated",
  ].filter(Boolean);
  if (nonDirectoryTrees.length > 0) {
    return nonDirectoryTrees.map((tree) => `${tree} path is not a directory`);
  }

  const [committedFiles, generatedFiles] = await Promise.all([
    listFiles(committedDirectory),
    listFiles(generatedDirectory),
  ]);
  const fileNames = new Set([...committedFiles, ...generatedFiles]);
  const differences = [];

  for (const fileName of [...fileNames].sort()) {
    const committedPath = path.join(committedDirectory, fileName);
    const generatedPath = path.join(generatedDirectory, fileName);
    const [committedExists, generatedExists] = await Promise.all([
      stat(committedPath).then(
        () => true,
        () => false,
      ),
      stat(generatedPath).then(
        () => true,
        () => false,
      ),
    ]);

    if (!committedExists || !generatedExists) {
      differences.push(
        `${fileName} (${committedExists ? "missing from regeneration" : "missing from repository"})`,
      );
      continue;
    }

    const [committedContent, generatedContent] = await Promise.all([
      readFile(committedPath),
      readFile(generatedPath),
    ]);
    if (!committedContent.equals(generatedContent)) {
      differences.push(`${fileName} (content differs)`);
    }
  }

  return differences;
}

export async function checkGeneratedArtifacts({
  committedRoot,
  generatedRoot,
  directories = generatedDirectories,
}) {
  const differences = [];

  for (const directory of directories) {
    differences.push(
      ...(await compareGeneratedDirectory(
        path.join(committedRoot, directory),
        path.join(generatedRoot, directory),
      )).map((difference) => `${directory}/${difference}`),
    );
  }

  return differences;
}

export function formatDifferences(differences) {
  return [
    "API generated artifacts are out of sync with lib/api-spec/openapi.yaml.",
    "Regenerate them with `pnpm --filter @workspace/api-spec run codegen`, then commit the generated changes.",
    "",
    "Differences:",
    ...differences.slice(0, 20).map((difference) => `- ${difference}`),
    ...(differences.length > 20
      ? [`- ...and ${differences.length - 20} more`]
      : []),
  ].join("\n");
}

async function main() {
  const temporaryRoot = await mkdtemp(
    path.join(os.tmpdir(), "meduha-api-codegen-"),
  );

  try {
    const temporaryClientSource = path.join(
      temporaryRoot,
      "lib/api-client-react/src",
    );
    await cp(
      path.join(repositoryRoot, "lib/api-client-react/src/custom-fetch.ts"),
      path.join(temporaryClientSource, "custom-fetch.ts"),
      { recursive: true },
    );

    const result = spawnSync(
      "pnpm",
      ["exec", "orval", "--config", "./orval.config.ts"],
      {
        cwd: packageDirectory,
        env: { ...process.env, ORVAL_OUTPUT_ROOT: temporaryRoot },
        encoding: "utf8",
      },
    );

    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.status !== 0) {
      process.exitCode = result.status ?? 1;
    } else {
      const differences = await checkGeneratedArtifacts({
        committedRoot: repositoryRoot,
        generatedRoot: temporaryRoot,
      });

      if (differences.length > 0) {
        console.error(formatDifferences(differences));
        process.exitCode = 1;
      } else {
        console.log("API generated artifacts are up to date.");
      }
    }
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main();
}
