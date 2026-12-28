/**
 * The Store's four-part version for an app version: one more in the first part, which the Store does not allow to be 0,
 * and a last part it keeps for itself. Adding one, rather than putting 1, keeps versions in order past 1.0.0.
 */
export function storeVersion(version) {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number);
  if (!parts || parts[0] > 65534 || parts.some((n) => n > 65535)) throw new Error(`Not a version like 0.2.3: "${version}"`);
  return `${parts[0] + 1}.${parts[1]}.${parts[2]}.0`;
}
