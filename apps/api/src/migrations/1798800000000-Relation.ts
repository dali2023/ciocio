import { MigrationInterface, QueryRunner } from 'typeorm';

const BASE = `"id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`;
/** Service client, parcours clients et objectifs. Les messages déjà reçus deviennent des demandes. */
export class Relation1798800000000 implements MigrationInterface {
  name = 'Relation1798800000000';
  async up(q: QueryRunner) {
    await q.query(`CREATE SEQUENCE "ticket_number_seq"`);
    await q.query(`CREATE TABLE "tickets" (${BASE}, "number" character varying NOT NULL, "source" character varying NOT NULL DEFAULT 'WEB', "category" character varying NOT NULL, "subject" character varying NOT NULL, "status" character varying NOT NULL DEFAULT 'NEW', "priority" character varying NOT NULL DEFAULT 'NORMAL', "name" character varying NOT NULL, "email" text, "phone" text, "locale" character varying NOT NULL DEFAULT 'fr', "customerId" uuid, "restaurantId" uuid, "orderId" uuid, "reservationId" uuid, "assigneeId" uuid, "dueAt" TIMESTAMP WITH TIME ZONE, "lateNotifiedAt" TIMESTAMP WITH TIME ZONE, "firstReplyAt" TIMESTAMP WITH TIME ZONE, "resolvedAt" TIMESTAMP WITH TIME ZONE, "rating" smallint, "ratingComment" text, "token" character varying NOT NULL, "viewers" jsonb NOT NULL DEFAULT '{}', CONSTRAINT "UQ_tickets_number" UNIQUE ("number"), CONSTRAINT "PK_tickets" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_dec51b188568d368c2ce1e5a2e" ON "tickets" ("status", "dueAt")`);
    await q.query(`CREATE INDEX "IDX_af9e530183acb92e5e938a83fa" ON "tickets" ("email")`);
    await q.query(`CREATE INDEX "IDX_7a1f978a1c1a6b2b1133014b4b" ON "tickets" ("customerId")`);
    await q.query(`CREATE INDEX "IDX_dd4e9857567e2a8a85c53f77df" ON "tickets" ("restaurantId")`);
    await q.query(`CREATE TABLE "ticket_messages" (${BASE}, "ticketId" uuid NOT NULL, "author" character varying NOT NULL, "name" character varying NOT NULL, "staffId" uuid, "body" character varying NOT NULL, "internal" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_ticket_messages" PRIMARY KEY ("id"), CONSTRAINT "FK_b01e2a35417efbe04c10828266f" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE)`);
    await q.query(`CREATE INDEX "IDX_b01e2a35417efbe04c10828266" ON "ticket_messages" ("ticketId")`);
    await q.query(`INSERT INTO "tickets" ("id","createdAt","updatedAt","number","category","subject","status","name","email","phone","resolvedAt","token") SELECT "id","createdAt","updatedAt",'D-'||lpad(nextval('ticket_number_seq')::text,6,'0'),"category",CASE "category" WHEN 'commande' THEN 'Commande' WHEN 'reservation' THEN 'Réservation' WHEN 'formation' THEN 'Formation' WHEN 'franchise' THEN 'Franchise' WHEN 'recrutement' THEN 'Recrutement' ELSE 'Question générale' END,CASE WHEN "handled" THEN 'RESOLVED' ELSE 'NEW' END,"name","email","phone",CASE WHEN "handled" THEN "updatedAt" END,replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','') FROM (SELECT * FROM "contact_messages" ORDER BY "createdAt") m`);
    await q.query(`INSERT INTO "ticket_messages" ("createdAt","updatedAt","ticketId","author","name","body") SELECT "createdAt","createdAt","id",'CLIENT',"name","message" FROM "contact_messages"`);
    await q.query(`DROP TABLE "contact_messages"`);
    await q.query(`CREATE TABLE "journeys" (${BASE}, "name" character varying NOT NULL, "trigger" character varying NOT NULL, "inactiveDays" integer, "restaurantIds" uuid array NOT NULL DEFAULT '{}', "steps" jsonb NOT NULL DEFAULT '[]', "exitOnOrder" boolean NOT NULL DEFAULT false, "active" boolean NOT NULL DEFAULT false, "activatedAt" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_journeys" PRIMARY KEY ("id"))`);
    await q.query(`CREATE TABLE "journey_runs" (${BASE}, "journeyId" uuid NOT NULL, "customerId" uuid NOT NULL, "key" character varying NOT NULL, "restaurantId" uuid, "queue" jsonb NOT NULL DEFAULT '[]', "status" character varying NOT NULL DEFAULT 'RUNNING', "nextAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "token" character varying NOT NULL, CONSTRAINT "UQ_1f472c1c276ecabf5a90bb83e70" UNIQUE ("journeyId", "customerId", "key"), CONSTRAINT "PK_journey_runs" PRIMARY KEY ("id"), CONSTRAINT "FK_e53bab407bfe74e8af1ee3915f3" FOREIGN KEY ("journeyId") REFERENCES "journeys"("id") ON DELETE CASCADE, CONSTRAINT "FK_ba53c4ef44dfcc2c1a53cd80c12" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE)`);
    await q.query(`CREATE INDEX "IDX_588061dad8ef6033da2eb6a6da" ON "journey_runs" ("status", "nextAt")`);
    await q.query(`CREATE INDEX "IDX_ba53c4ef44dfcc2c1a53cd80c1" ON "journey_runs" ("customerId")`);
    await q.query(`CREATE TABLE "journey_logs" (${BASE}, "journeyId" uuid NOT NULL, "runId" uuid NOT NULL, "stepId" character varying NOT NULL, "result" character varying NOT NULL, CONSTRAINT "PK_journey_logs" PRIMARY KEY ("id"), CONSTRAINT "FK_211cc739c37d4f43a21003a2822" FOREIGN KEY ("runId") REFERENCES "journey_runs"("id") ON DELETE CASCADE)`);
    await q.query(`CREATE INDEX "IDX_15fc405ae1e6339d14ce500c30" ON "journey_logs" ("journeyId")`);
    await q.query(`CREATE INDEX "IDX_211cc739c37d4f43a21003a282" ON "journey_logs" ("runId")`);
    await q.query(`CREATE TABLE "sales_targets" (${BASE}, "restaurantId" uuid NOT NULL, "month" character varying NOT NULL, "amount" numeric(12,3) NOT NULL, CONSTRAINT "UQ_37600bacc0b3d7cce81bc5f1273" UNIQUE ("restaurantId", "month"), CONSTRAINT "PK_sales_targets" PRIMARY KEY ("id"), CONSTRAINT "FK_1b9ce22e2d800daeaf3ef844c21" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE)`);
  }
  async down(q: QueryRunner) {
    await q.query(`CREATE TABLE "contact_messages" (${BASE}, "name" character varying NOT NULL, "email" character varying NOT NULL, "phone" text, "category" character varying NOT NULL, "message" character varying NOT NULL, "handled" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_b74f96eb2edd977ccfba6533293" PRIMARY KEY ("id"))`);
    await q.query(`INSERT INTO "contact_messages" SELECT DISTINCT ON (t."id") t."id",t."createdAt",t."updatedAt",t."name",COALESCE(t."email",'-'),t."phone",t."category",m."body",t."status"='RESOLVED' FROM "tickets" t JOIN "ticket_messages" m ON m."ticketId"=t."id" AND m."author"='CLIENT' ORDER BY t."id",m."createdAt"`);
    for (const t of ['sales_targets', 'journey_logs', 'journey_runs', 'journeys', 'ticket_messages', 'tickets']) await q.query(`DROP TABLE "${t}"`);
    await q.query(`DROP SEQUENCE "ticket_number_seq"`);
  }
}
