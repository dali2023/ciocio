import 'reflect-metadata';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { config } from './config';
import * as E from './entities';

const entities = Object.values(E).filter((v) => typeof v === 'function' && /^class /.test(Function.prototype.toString.call(v)) && v !== E.Base) as Function[];
export const createDataSource = (url = config.databaseUrl) =>
  new DataSource({
    type: 'postgres', url, entities, migrations: [join(__dirname, 'migrations', '*.js')],
    synchronize: false, extra: { max: Number(process.env.DB_POOL ?? 10) },
  });
export const dataSource = createDataSource();
