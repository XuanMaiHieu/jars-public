const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

// expo/metro-config tự nhận biết monorepo pnpm (watchFolders + nodeModulesPaths),
// nên @jars/core và @jars/ui (export thẳng src/index.ts) resolve được trên native và web.
const config = getDefaultConfig(__dirname);

// Font TTF nằm ngoài apps/client (packages/ui/assets) nhưng đã nằm trong watchFolders.

// Migration SQL của drizzle (ADR 13): migrations.js import file `.sql`.
config.resolver.sourceExts.push("sql");

module.exports = withNativeWind(config, { input: "./global.css" });
