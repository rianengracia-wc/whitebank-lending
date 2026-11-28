import { DatabaseConnection } from './database-connection';
import { createDataSource } from './data-source';

const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('DatabaseConnection', () => {
  it('reports down while unreachable and up after a successful connect (retrying)', async () => {
    let up = false;
    let calls = 0;
    const ds = {
      get isInitialized() {
        return up;
      },
      initialize: jest.fn(async () => {
        if (++calls < 3) throw new Error('postgres://u:pw@h/db refused');
        up = true;
      }),
      destroy: jest.fn(async () => {
        up = false;
      }),
    };
    const messages: string[] = [];
    const conn = new DatabaseConnection(ds as never, 10, (m) => messages.push(m));
    conn.start();
    await tick(2);
    expect(conn.isUp).toBe(false);
    await tick(200);
    expect(conn.isUp).toBe(true);
    expect(calls).toBe(3);
    expect(messages.join()).not.toContain('pw');
    await conn.stop();
  });

  it('does not leave a connection open when stop() runs while a connect is in flight', async () => {
    let up = false;
    let finishConnect: () => void = () => undefined;
    const ds = {
      get isInitialized() {
        return up;
      },
      initialize: jest.fn(
        () =>
          new Promise<void>((resolve) => {
            finishConnect = () => {
              up = true;
              resolve();
            };
          }),
      ),
      destroy: jest.fn(async () => {
        up = false;
      }),
    };
    const conn = new DatabaseConnection(ds as never, 10);
    conn.start();
    await conn.stop(); // stop while initialize() is still pending
    finishConnect();
    await tick(5);
    expect(ds.destroy).toHaveBeenCalledTimes(1);
    expect(conn.isUp).toBe(false);
  });

  it('stays down against a closed port without throwing', async () => {
    const conn = new DatabaseConnection(createDataSource('postgres://u:p@127.0.0.1:1/db'), 50);
    conn.start();
    await tick(300);
    expect(conn.isUp).toBe(false);
    await conn.stop();
  });
});
