const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);

// @zuari/shared is a symlinked TypeScript package outside this folder: let Metro watch and resolve it.
const shared = path.resolve(__dirname, "../packages/shared");
config.watchFolders = [...(config.watchFolders ?? []), shared];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules"), path.resolve(shared, "node_modules")];

module.exports = config;
