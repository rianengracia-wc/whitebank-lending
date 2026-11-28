export interface AppConfig {
  databaseUrl: string;
  port: number;
  /** Signs session tokens; required (S1). */
  jwtSecret: string;
}

/** Scripts that only touch the database (migrations, seed) need no token secret. */
export interface DatabaseConfig {
  databaseUrl: string;
}
