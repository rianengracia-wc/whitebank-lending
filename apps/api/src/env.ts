/** Loads .env from the app folder or the repo root; never overrides variables already set. */
export function loadDotEnv(): void {
  for (const file of ['.env', '../../.env']) {
    try {
      process.loadEnvFile(file);
      return;
    } catch {
      // file missing: try the next one
    }
  }
}
