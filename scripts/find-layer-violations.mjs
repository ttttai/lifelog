// biome.jsonで表せない層のルールを、ソースを構文解析して調べる。
// 理由と直し方はdocs/coding-rules.mdにある。
import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { parseSync, Visitor } from "vite";

const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;
const REACT_INTERNAL = /^react\/(index|cjs)/;

export function findLayerViolations(root, file) {
  const code = readFileSync(join(root, file), "utf8");
  const { program, comments, errors } = parseSync(file, code);
  if (errors.length > 0) {
    throw new Error(`構文解析に失敗しました: ${file}\n${errors[0].message}`);
  }

  const found = [];
  const report = (node, rule) => {
    const line = code.slice(0, node.start).split("\n").length;
    found.push({ file, line, category: `layer-rules/${rule}` });
  };

  const isTest = TEST_FILE.test(file);
  const isWeb =
    file.startsWith("apps/web/") &&
    !file.startsWith("apps/web/src/lib/effects/");

  // Biomeが読めない書き方は使わせない。
  // 画面などのテストだけは、モックの型に`typeof import()`が要るので認める。
  const allowsUnreadable = isTest && !LAYERED.test(file);
  const unreadable = (node) => {
    if (!allowsUnreadable) report(node, "static-specifier");
  };

  // すべての読み込みを通る。typeOnlyは実行時に何も読み込まないもの。
  const load = (node, source, { typeOnly = false, namedOnly = true } = {}) => {
    if (typeof source !== "string") return;
    const rule = boundaryRule(file, source) ?? mcpRule(file, source);
    if (rule) report(node, rule);
    const isReact = source === "react" || REACT_INTERNAL.test(source);
    if (isWeb && isReact && !typeOnly) {
      // 名前を指定しない読み込みは、useEffectを使ったかどうかを追えない。
      if (!namedOnly || source !== "react") {
        report(node, "react-named-imports");
      }
    }
  };

  const isDefault = (name) => (name?.name ?? name?.value) === "default";

  new Visitor({
    ImportDeclaration(node) {
      load(node, node.source.value, {
        typeOnly: node.importKind === "type",
        namedOnly: node.specifiers.every(
          (s) => s.type === "ImportSpecifier" && !isDefault(s.imported),
        ),
      });
    },
    ExportNamedDeclaration(node) {
      load(node, node.source?.value, {
        typeOnly: node.exportKind === "type",
        namedOnly: !node.specifiers.some((s) => isDefault(s.local)),
      });
    },
    ExportAllDeclaration(node) {
      load(node, node.source.value, {
        typeOnly: node.exportKind === "type",
        namedOnly: false,
      });
    },
    ImportExpression(node) {
      const { source } = node;
      if (source.type === "Literal") {
        load(node, source.value, { namedOnly: false });
        return;
      }
      unreadable(node);
      if (
        source.type === "TemplateLiteral" &&
        source.expressions.length === 0
      ) {
        load(node, source.quasis[0].value.cooked, { namedOnly: false });
      }
    },
    TSImportType(node) {
      unreadable(node);
      load(node, node.source.value, { typeOnly: true });
    },
    TSImportEqualsDeclaration(node) {
      if (node.moduleReference.type !== "TSExternalModuleReference") return;
      unreadable(node);
      load(node, node.moduleReference.expression.value, { namedOnly: false });
    },
    CallExpression(node) {
      if (node.callee.name !== "require") return;
      unreadable(node);
      load(node, node.arguments[0]?.value, { namedOnly: false });
    },
    MemberExpression(node) {
      const { object, property } = node;
      if (object.type === "MetaProperty" && property.name === "glob") {
        unreadable(node);
      }
    },
  }).visit(program);

  // 層のフォルダの外に置くと、どの層のルールもかからない。
  if (API_GROUPED.test(file) && !API_GROUPED_LAYER.test(file)) {
    // 違反ファイルに@expectを書けるように、最初の文の位置で知らせる。
    report(program.body[0] ?? program, "layer-folder");
  }

  const forbidsReference =
    file.startsWith("packages/domain/") || API_APPLICATION.test(file);
  if (forbidsReference) {
    for (const comment of comments) {
      if (/^\/\s*<reference\s/.test(comment.value)) {
        report(comment, "reference-directive");
      }
    }
  }

  return found;
}

// 相対パスは深さで指す先が変わるので、解決した先で判定する。
function boundaryRule(file, source) {
  const target = resolveSource(file, source);
  if (!target) return;

  // 画面はHTTPとpackages/contractだけを通してAPIを使う。
  if (file.startsWith("apps/web/") && isInside(target, "apps/api")) {
    return "web-imports-api";
  }
  // 組み立てのファイルを読み込むと、そこを経由して実装まで届く。
  if (API_LAYER.test(file) && API_ENTRY.test(target)) {
    return "layer-imports-entry";
  }
  if (!file.startsWith("apps/api/") && API_INFRASTRUCTURE.test(target)) {
    return "api-infrastructure";
  }

  // 共通コードが機能を読み込むと、機能どうしがつながってしまう。
  if (
    file.startsWith("apps/api/src/shared/") &&
    isInside(target, "apps/api/src/modules")
  ) {
    return "shared-imports-module";
  }

  if (
    WEB_SHARED.test(file) &&
    (isInside(target, "apps/web/src/features") ||
      isInside(target, "apps/web/src/app"))
  ) {
    return "shared-imports-feature";
  }

  if (file.startsWith("packages/domain/") && !isInside(target, DOMAIN)) {
    return "domain-boundary";
  }
  for (const features of FEATURE_FOLDERS) {
    if (!file.startsWith(`${features}/`)) continue;
    const own = file.slice(features.length + 1).split("/")[0];
    if (isInside(target, features) && !isInside(target, `${features}/${own}`)) {
      return "feature-boundary";
    }
  }
  if (
    file.startsWith("apps/web/src/features/") &&
    isInside(target, "apps/web/src/app")
  ) {
    return "feature-imports-app";
  }
}

// パッケージ名での読み込みも、ここでまとめて調べる。
function mcpRule(file, source) {
  const target = source
    .replace(/^@lifelog\/(api|web|backup)(?=\/|$)/, "apps/$1")
    .replace(/^@lifelog\/domain(?=\/|$)/, DOMAIN)
    .replace(/^@lifelog\/mcp(?=\/|$)/, "mcp");
  const path = resolveSource(file, source) ?? target;
  if (!isInside(file, "mcp")) {
    return isInside(path, "mcp") ? "imports-mcp" : undefined;
  }

  if (isInside(path, "apps") || isInside(path, DOMAIN)) return "mcp-imports";
  const [, layer] = /^mcp\/src\/(tools|records|lifelog)\//.exec(file) ?? [];
  if (!layer) return;
  if (layer !== "tools" && source.startsWith("@modelcontextprotocol/")) {
    return "mcp-sdk";
  }
  if (!isInside(path, "mcp/src")) return;
  if (!MCP_CAN_LOAD[layer].some((folder) => isInside(path, folder))) {
    return "mcp-direction";
  }
  if (isInside(path, "mcp/src/tools") && !MCP_SHARED_TOOL.test(path)) {
    return "mcp-tool-boundary";
  }
}

const DOMAIN = "packages/domain";
const MCP_CAN_LOAD = {
  tools: ["mcp/src/tools", "mcp/src/records", "mcp/src/lifelog"],
  records: ["mcp/src/records", "mcp/src/lifelog"],
  lifelog: ["mcp/src/lifelog"],
};
// 機能ごとの道具から、共通に使うもの。
const MCP_SHARED_TOOL =
  /^mcp\/src\/tools\/(tool-result|date-range|record-input)$/;
const WEB_SHARED = /^apps\/web\/src\/(components|lib)\//;
const LAYERED = /^(packages\/domain|apps\/api\/src|mcp\/src)\//;
const API_APPLICATION = /^apps\/api\/src\/(.*\/)?application\//;
// 機能と共通コードは、層のフォルダに置く。
const API_GROUPED = /^apps\/api\/src\/(modules|shared)\//;
const API_GROUPED_LAYER =
  /^apps\/api\/src\/(modules\/[^/]+|shared)\/(presentation|application|infrastructure)\//;
const API_LAYER =
  /^apps\/api\/src\/(.*\/)?(presentation|application|infrastructure)\//;
// apps/api/srcそのものは、index.tsの読み込みになる。
const API_ENTRY = /^apps\/api\/src(\/(app|index)(\.[cm]?[jt]sx?)?)?$/;
const API_INFRASTRUCTURE = /^apps\/api\/src\/(.*\/)?infrastructure(\/|$)/;
const FEATURE_FOLDERS = ["apps/api/src/modules", "apps/web/src/features"];

const isInside = (path, folder) =>
  path === folder || path.startsWith(`${folder}/`);

// パッケージ名の読み込みはbiome.jsonで調べる。ここではAPIだけを扱う。
function resolveSource(file, source) {
  if (source.startsWith("@lifelog/api/")) {
    return source.replace("@lifelog/api", "apps/api");
  }
  if (source.startsWith(".")) {
    return posix.join(posix.dirname(file), source).replace(/\/$/, "");
  }
  // Viteでは/で始まるパスがapps/webを起点にする。
  if (source.startsWith("/") && file.startsWith("apps/web/")) {
    return posix.join("apps/web", source);
  }
}
