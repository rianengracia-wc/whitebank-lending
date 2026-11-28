import type { DataSource } from 'typeorm';

/** Connects in the background, retrying until it succeeds. */
export class DatabaseConnection {
  private timer?: NodeJS.Timeout;
  private stopped = false;

  constructor(
    readonly dataSource: Pick<DataSource, 'initialize' | 'isInitialized' | 'destroy'>,
    private readonly retryMs = 5000,
    private readonly onError: (message: string) => void = () => undefined,
  ) {}

  get isUp(): boolean {
    return this.dataSource.isInitialized;
  }

  start(): void {
    this.stopped = false;
    void this.attempt();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    if (this.dataSource.isInitialized) await this.dataSource.destroy();
  }

  private async attempt(): Promise<void> {
    try {
      await this.dataSource.initialize();
      // stop() may have run while the connect was in flight; do not leave it open.
      if (this.stopped && this.dataSource.isInitialized) await this.dataSource.destroy();
    } catch {
      // The error is dropped on purpose: it can contain the connection string.
      this.onError('database not reachable, retrying');
      if (!this.stopped) {
        this.timer = setTimeout(() => void this.attempt(), this.retryMs);
        this.timer.unref();
      }
    }
  }
}
