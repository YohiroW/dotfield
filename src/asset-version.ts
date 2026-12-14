import type { Asset } from "./model";

// Asset records are immutable. Undo may restore an earlier record with the
// same ID, and a loaded project may reuse an ID for different contents.
const versions = new WeakMap<Asset, number>();
let nextVersion = 0;

export function assetVersion(asset: Asset) {
  let version = versions.get(asset);
  if (version === undefined) {
    version = ++nextVersion;
    versions.set(asset, version);
  }
  return version;
}
