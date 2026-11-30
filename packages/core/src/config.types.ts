export interface AppConfig {
  databaseUrl: string;
  port: number;
  /** Signs session tokens; required (S1). */
  jwtSecret: string;
  /** True lets the demo operator change the simulator switches (A23, A40); off by default. */
  demoMode: boolean;
  /** Per-call timeout, attempts in all and pause between attempts for external calls (A21, A43). */
  portTimeoutMs: number;
  portMaxAttempts: number;
  portBackoffMs: number;
  /** Requests allowed per client IP in each window, on every route (sign-in has its own tighter limit). */
  throttleLimit: number;
  throttleTtlMs: number;
  /** Which deployment this is; required in production mode, `develop` otherwise. */
  appEnv: 'develop' | 'staging';
}

/** Scripts that only touch the database (migrations, seed) need no token secret. */
export interface DatabaseConfig {
  databaseUrl: string;
}
