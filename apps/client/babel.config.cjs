module.exports = (api) => {
  api.cache(true);
  return {
    presets: [
      ["babel-preset-expo", { jsxImportSource: "nativewind" }],
      "nativewind/babel",
    ],
    // `.sql` -> string at build time, for packages/db/migrations/migrations.js (ADR 13).
    plugins: [["inline-import", { extensions: [".sql"] }]],
  };
};
