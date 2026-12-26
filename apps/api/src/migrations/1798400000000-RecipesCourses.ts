import { MigrationInterface, QueryRunner } from 'typeorm';

/** Recettes et formations : contenus dotés d'informations propres (durée, ingrédients, date, prix…). */
export class RecipesCourses1798400000000 implements MigrationInterface {
  name = 'RecipesCourses1798400000000';
  async up(q: QueryRunner) { await q.query(`ALTER TABLE "content_pages" ADD "details" jsonb`); }
  async down(q: QueryRunner) { await q.query(`ALTER TABLE "content_pages" DROP COLUMN "details"`); }
}
