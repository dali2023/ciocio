import { MigrationInterface, QueryRunner } from 'typeorm';

export class PageBlocks1798700000000 implements MigrationInterface {
  name = 'PageBlocks1798700000000';
  async up(q: QueryRunner) { await q.query(`ALTER TABLE "content_pages" ADD "blocks" jsonb`); }
  async down(q: QueryRunner) { await q.query(`ALTER TABLE "content_pages" DROP COLUMN "blocks"`); }
}
