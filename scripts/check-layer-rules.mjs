// biome.jsonで表せない層のルールを実際のコードで調べ、あわせて
// tests/layer-rules の違反ファイルが狙ったルールで失敗することを確かめる。
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { findLayerViolations } from "./find-layer-violations.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FIXTURES = join(ROOT, "tests/layer-rules");
const SOURCE = /\.[cm]?[jt]sx?$/;
// wrangler typesが生成する型の定義は調べない。
const GENERATED = /^apps\/[^/]+\/worker-configuration\.d\.ts$/;

function sourceFiles(base, dir) {
  return readdirSync(join(base, dir), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        return ["node_modules", "dist", ".wrangler"].includes(entry.name)
          ? []
          : sourceFiles(base, path);
      }
      return SOURCE.test(path) && !GENERATED.test(path) ? [path] : [];
    },
  );
}

function biomeDiagnostics(dir) {
  const biome = join(ROOT, "node_modules/@biomejs/biome/bin/biome");
  const { stdout, stderr } = spawnSync(
    process.execPath,
    [biome, "lint", "--reporter=json", "--max-diagnostics=10000", "."],
    { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  let report;
  try {
    report = JSON.parse(stdout);
  } catch {
    throw new Error(`Biomeの出力を読めません:\n${stdout}\n${stderr}`);
  }
  return report.diagnostics.map(({ category, severity, location }) => ({
    file: relative(dir, resolve(dir, location.path)).split(sep).join("/"),
    line: location.start.line,
    category: severity === "error" ? category : `${category}(${severity})`,
  }));
}

const workspaceFiles = (base) =>
  ["apps", "packages", "mcp"].flatMap((dir) => sourceFiles(base, dir));

const violationsIn = (base) =>
  workspaceFiles(base).flatMap((file) => findLayerViolations(base, file));

// `// @expect a b` は、次の行でaとbのエラーが出ることを表す。
function expectedDiagnostics(dir) {
  // 調べる対象から漏れたファイルに気づけるように、@expectは全ファイルから読む。
  const fixtures = readdirSync(dir, { recursive: true })
    .map((path) => path.split(sep).join("/"))
    .filter((path) => SOURCE.test(path));
  return fixtures.flatMap((file) =>
    readFileSync(join(dir, file), "utf8")
      .split("\n")
      .flatMap((text, index) => {
        const marker = /^\/\/ @expect (.+)$/.exec(text);
        return marker
          ? marker[1]
              .split(" ")
              .map((category) => ({ file, line: index + 2, category }))
          : [];
      }),
  );
}

const format = ({ file, line, category }) => `${file}:${line} ${category}`;

function checkFixtures() {
  // 実際の設定をそのまま使うために、違反ファイルと同じ場所に写してlintする。
  const dir = mkdtempSync(join(tmpdir(), "layer-rules-"));
  try {
    cpSync(FIXTURES, dir, { recursive: true });
    cpSync(join(ROOT, "biome.json"), join(dir, "biome.json"));
    cpSync(join(ROOT, ".gitignore"), join(dir, ".gitignore"));

    const expected = new Set(expectedDiagnostics(dir).map(format));
    const actual = new Set(
      [...biomeDiagnostics(dir), ...violationsIn(dir)].map(format),
    );
    if (expected.size === 0) {
      return ["違反ファイルがありません"];
    }
    return [
      ...[...expected.difference(actual)].map((d) => `検出できていない: ${d}`),
      ...[...actual.difference(expected)].map((d) => `想定外のエラー: ${d}`),
    ];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const failures = [
  ...violationsIn(ROOT).map((d) => `ルール違反: ${format(d)}`),
  ...checkFixtures(),
];
for (const failure of failures.sort()) {
  console.error(failure);
}
if (failures.length > 0) {
  console.error(
    `層のルールの確認に失敗しました（${failures.length}件）。docs/coding-rules.mdを見てください`,
  );
  process.exit(1);
}
console.log("層のルールの確認に成功しました");
