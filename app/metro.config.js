// Metro for a pnpm monorepo app (Expo SDK 58 configures workspaces itself).
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// @cloudbox/crypto imports './sodium.ts' by name, and Metro tries that exact
// file before any '.native' variant, so the phone binding is chosen here
// (ADR 0011). Without this the app would bundle libsodium-wrappers (wasm).
const cryptoSrc = path.resolve(__dirname, '../packages/crypto/src');
const web = path.join(cryptoSrc, 'sodium.ts');
const native = path.join(cryptoSrc, 'sodium.native.ts');

const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const r = resolve
    ? resolve(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);
  if (r.type === 'sourceFile' && r.filePath === web) return { ...r, filePath: native };
  return r;
};

module.exports = config;
