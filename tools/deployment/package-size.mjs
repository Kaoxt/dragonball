const limitMiB = 400;
const limitBytes = limitMiB * 1024 * 1024;

// Count uncompressed files in the production package. Card images live in R2.
export function checkPackageSize(bytes) {
  if (bytes > limitBytes) {
    throw new Error(`Production package exceeds ${limitMiB} MiB (${bytes} bytes total)`);
  }
}
