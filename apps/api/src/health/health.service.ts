import { Injectable, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DatabaseConnection } from '@whitebank/base';
import { DataSource } from 'typeorm';

const PING_TIMEOUT_MS = 1000;
export const RETRY_MS = 5000;

@Injectable()
export class HealthService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly connection: DatabaseConnection;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {
    this.connection = new DatabaseConnection(dataSource, RETRY_MS, (m) => process.stdout.write(`${m}\n`));
  }

  onApplicationBootstrap(): void {
    this.connection.start(); // background: the API must start without a database
  }

  onApplicationShutdown(): Promise<void> {
    return this.connection.stop();
  }

  /** True only if the data source is connected and SELECT 1 answers within 1 s. */
  async isDatabaseUp(): Promise<boolean> {
    if (!this.connection.isUp) return false;
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.dataSource.query('SELECT 1'),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('timeout')), PING_TIMEOUT_MS);
        }),
      ]);
      return true;
    } catch {
      return false; // never surface the error: it can contain connection details
    } finally {
      clearTimeout(timer);
    }
  }
}
