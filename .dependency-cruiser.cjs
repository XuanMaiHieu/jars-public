/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      comment: "Không cho phép vòng phụ thuộc (circular dependencies).",
      severity: "error",
      from: {},
      to: {
        circular: true,
      },
    },
    {
      name: "core-no-node-builtins",
      comment:
        "packages/core không được import built-in Node (node:*, fs, path, crypto...).",
      severity: "error",
      from: {
        path: "^packages/core/",
      },
      to: {
        dependencyTypes: ["core"],
      },
    },
    {
      name: "core-no-restricted-packages",
      comment:
        "packages/core chỉ được import packages/db (@jars/db) và thư viện npm thuần JS; cấm react, react-native, react-dom, expo*, @expo/*, packages/ui, apps/*, tools.",
      severity: "error",
      from: {
        path: "^packages/core/",
      },
      to: {
        path: [
          "(?:^|(?:^|/)node_modules/)(?:react|react-native|react-dom|expo[^/]*|@expo/[^/]+)(?:$|/)",
          "(?:^|/node_modules/)react-native-",
          "^packages/(?!core/|db/)",
          "^apps/",
          "^tools(?:$|/)",
          "^@jars/(?!core(?:$|/)|db(?:$|/))[^/]+(?:$|/)",
        ],
      },
    },
    {
      name: "db-no-internal-deps",
      comment:
        "packages/db không được import bất kỳ gói nội bộ nào (packages/*, apps/*, tools).",
      severity: "error",
      from: {
        path: "^packages/db/",
      },
      to: {
        path: [
          "^packages/(?!db/)",
          "^apps/",
          "^tools(?:$|/)",
          "^@jars/(?!db(?:$|/))[^/]+(?:$|/)",
        ],
      },
    },
    {
      name: "ui-no-data-or-apps",
      comment:
        "packages/ui không được import packages/core, packages/db, apps/*.",
      severity: "error",
      from: {
        path: "^packages/ui/",
      },
      to: {
        path: [
          "^packages/(?:core|db)/",
          "^apps/",
          "^tools(?:$|/)",
          "^@jars/(?:core|db|server|client|tools)(?:$|/)",
        ],
      },
    },
    {
      name: "server-no-ui-or-client",
      comment: "apps/server không được import packages/ui hoặc apps/client.",
      severity: "error",
      from: {
        path: "^apps/server/",
      },
      to: {
        path: ["^packages/ui/", "^apps/client/", "^@jars/(?:ui|client)(?:$|/)"],
      },
    },
    {
      name: "no-import-into-apps",
      comment: "Không gói nào được import vào apps/* (apps là lá).",
      severity: "error",
      from: {
        path: "^(?:packages|tools)/",
      },
      to: {
        path: ["^apps/", "^@jars/(?:server|client)(?:$|/)"],
      },
    },
    {
      name: "no-cross-app-imports",
      comment:
        "Các app trong apps/* không được import chéo nhau. Ngoại lệ duy nhất: apps/client import type-only (AppType cho Hono RPC) từ apps/server.",
      severity: "error",
      from: {
        path: "^apps/([^/]+)/",
      },
      to: {
        path: "^apps/",
        pathNot: "^apps/$1/",
        dependencyTypesNot: ["type-only"],
      },
    },
    {
      name: "no-vitest-outside-tests",
      comment: "Chỉ file *.test.ts mới được import vitest.",
      severity: "error",
      from: {
        pathNot: "\\.test\\.(?:ts|tsx|mts|cts)$",
      },
      to: {
        path: "(?:^|(?:^|/)node_modules/)vitest(?:$|/)",
      },
    },
  ],
  options: {
    doNotFollow: {
      path: ["(?:^|/)node_modules(?:$|/)"],
    },
    exclude: {
      path: [
        "^dist(?:$|/)",
        "^(?:packages|apps)/[^/]+/dist(?:$|/)",
        "^tools/dist(?:$|/)",
        "^packages/ui/assets(?:$|/)",
        "^packages/db/migrations/migrations\\.js$",
        "^docs(?:$|/)",
      ],
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: "tsconfig.base.json",
    },
    combinedDependencies: true,
    detectProcessBuiltinModuleCalls: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      mainFields: ["main", "types", "typings"],
    },
  },
};
