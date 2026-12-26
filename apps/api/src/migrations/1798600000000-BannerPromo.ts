import { MigrationInterface, QueryRunner } from 'typeorm';

export class BannerPromo1798600000000 implements MigrationInterface {
  name = 'BannerPromo1798600000000';
  async up(q: QueryRunner) { await q.query(`ALTER TABLE "banners" ADD "couponCode" text, ADD "festive" boolean NOT NULL DEFAULT false`); }
  async down(q: QueryRunner) { await q.query(`ALTER TABLE "banners" DROP COLUMN "festive", DROP COLUMN "couponCode"`); }
}
