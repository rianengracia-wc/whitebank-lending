import { Column, Entity, PrimaryGeneratedColumn, Repository } from 'typeorm';
import { Test } from '@nestjs/testing';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import { AppModule } from '../app.module';
import { itWithDb, testAppOptions, UNREACHABLE_URL } from '../test-utils';

@Entity('probe')
class Probe {
  @PrimaryGeneratedColumn() id!: number;
  @Column() name!: string;
}

// Design decision 3: manualInitialization must still allow forFeature repositories.
describe('forFeature with manualInitialization', () => {
  const build = (url: string) =>
    Test.createTestingModule({
      imports: [AppModule.register(testAppOptions(url)), TypeOrmModule.forFeature([Probe])],
    }).compile();

  it('registers a repository while the database is down', async () => {
    const m = await build(UNREACHABLE_URL);
    expect(m.get<Repository<Probe>>(getRepositoryToken(Probe))).toBeInstanceOf(Repository);
    await m.close();
  });

  itWithDb('builds entity metadata once the data source connects', async () => {
    const m = await build(process.env.DATABASE_URL as string);
    const repo = m.get<Repository<Probe>>(getRepositoryToken(Probe));
    await repo.manager.connection.initialize();
    expect(repo.metadata.tableName).toBe('probe');
    await m.close();
  });
});
