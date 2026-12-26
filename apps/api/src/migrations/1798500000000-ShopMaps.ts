import { MigrationInterface, QueryRunner } from 'typeorm';
import { MAPS } from '../seed-data';

export class ShopMaps1798500000000 implements MigrationInterface {
  name = 'ShopMaps1798500000000';
  async up(q: QueryRunner) {
    await q.query(`ALTER TABLE "restaurants" ADD "mapEmbed" text`);
    for (const [code, url] of Object.entries(MAPS)) await q.query(`UPDATE "restaurants" SET "mapEmbed"=$2 WHERE code=$1`, [code, url]);
  }
  async down(q: QueryRunner) { await q.query(`ALTER TABLE "restaurants" DROP COLUMN "mapEmbed"`); }
}
