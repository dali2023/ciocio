import { dataSource } from './data-source';
dataSource.initialize()
  .then(async (ds) => {
    const done = await ds.runMigrations({ transaction: 'each' });
    console.log(done.length ? `Migrations appliquées : ${done.map((m) => m.name).join(', ')}` : 'Base déjà à jour.');
    await ds.destroy();
  })
  .catch((e) => { console.error(e); process.exit(1); });
