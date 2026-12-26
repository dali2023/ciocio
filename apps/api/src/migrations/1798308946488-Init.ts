import { MigrationInterface, QueryRunner } from "typeorm";

export class Init1798308946488 implements MigrationInterface {
    name = 'Init1798308946488'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "restaurants" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "code" character varying NOT NULL,
                "slug" character varying NOT NULL,
                "name" jsonb NOT NULL,
                "description" jsonb,
                "address" character varying NOT NULL,
                "city" character varying NOT NULL,
                "lat" double precision,
                "lng" double precision,
                "phone" text,
                "email" text,
                "image" text,
                "timezone" character varying NOT NULL DEFAULT 'Africa/Tunis',
                "status" character varying NOT NULL DEFAULT 'ACTIVE',
                "sortOrder" integer NOT NULL DEFAULT '0',
                "settings" jsonb NOT NULL,
                "externalId" text,
                CONSTRAINT "UQ_7d88c646d0b073a0f291e9ab34c" UNIQUE ("code"),
                CONSTRAINT "UQ_afb6330c019768b4c3f9a65303c" UNIQUE ("slug"),
                CONSTRAINT "PK_e2133a72eb1cc8f588f7b503e68" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."restaurant_hours_service_enum" AS ENUM('OPENING', 'PICKUP', 'DELIVERY', 'RESERVATION')
        `);
        await queryRunner.query(`
            CREATE TABLE "restaurant_hours" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "restaurantId" uuid NOT NULL,
                "service" "public"."restaurant_hours_service_enum" NOT NULL,
                "weekday" smallint NOT NULL,
                "open" character varying(5) NOT NULL,
                "close" character varying(5) NOT NULL,
                CONSTRAINT "PK_d0ecd0325bfc70180bf301900ee" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_e80dc0876f7f307322f28b0a30" ON "restaurant_hours" ("restaurantId", "service", "weekday")
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."restaurant_closures_service_enum" AS ENUM('OPENING', 'PICKUP', 'DELIVERY', 'RESERVATION')
        `);
        await queryRunner.query(`
            CREATE TABLE "restaurant_closures" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "restaurantId" uuid NOT NULL,
                "service" "public"."restaurant_closures_service_enum",
                "startsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "endsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "reason" text,
                CONSTRAINT "PK_ba98a58754f548a22410c82aa7b" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_5e5c1bef58091022ca76719dea" ON "restaurant_closures" ("restaurantId")
        `);
        await queryRunner.query(`
            CREATE TABLE "delivery_zones" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "restaurantId" uuid NOT NULL,
                "name" character varying NOT NULL,
                "type" character varying NOT NULL,
                "sectors" text array NOT NULL DEFAULT '{}',
                "radiusKm" double precision,
                "polygon" jsonb,
                "fee" numeric(12, 3) NOT NULL,
                "minOrder" numeric(12, 3) NOT NULL DEFAULT '0',
                "etaMinutes" integer NOT NULL DEFAULT '45',
                "active" boolean NOT NULL DEFAULT true,
                CONSTRAINT "PK_88bc4c12be62436a61930cf34a9" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_904f2993eaa02092995053f649" ON "delivery_zones" ("restaurantId")
        `);
        await queryRunner.query(`
            CREATE TABLE "restaurant_categories" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "restaurantId" uuid NOT NULL,
                "categoryId" uuid NOT NULL,
                "enabled" boolean NOT NULL DEFAULT true,
                CONSTRAINT "UQ_9f16762f6751b047126f8f398df" UNIQUE ("restaurantId", "categoryId"),
                CONSTRAINT "PK_a20ac3db34f60a76122d5d1d821" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "categories" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "slug" character varying NOT NULL,
                "name" jsonb NOT NULL,
                "parentId" uuid,
                "image" text,
                "sortOrder" integer NOT NULL DEFAULT '0',
                "active" boolean NOT NULL DEFAULT true,
                "externalId" text,
                CONSTRAINT "UQ_420d9f679d41281f282f5bc7d09" UNIQUE ("slug"),
                CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "products" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "sku" character varying NOT NULL,
                "slug" character varying NOT NULL,
                "name" jsonb NOT NULL,
                "description" jsonb,
                "categoryId" uuid NOT NULL,
                "images" text array NOT NULL DEFAULT '{}',
                "allergens" text array NOT NULL DEFAULT '{}',
                "nutrition" jsonb,
                "status" character varying NOT NULL DEFAULT 'ACTIVE',
                "featured" boolean NOT NULL DEFAULT false,
                "sortOrder" integer NOT NULL DEFAULT '0',
                "externalId" text,
                CONSTRAINT "UQ_c44ac33a05b144dd0d9ddcf9327" UNIQUE ("sku"),
                CONSTRAINT "UQ_464f927ae360106b783ed0b4106" UNIQUE ("slug"),
                CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_ff56834e735fa78a15d0cf2192" ON "products" ("categoryId")
        `);
        await queryRunner.query(`
            CREATE TABLE "restaurant_products" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "restaurantId" uuid NOT NULL,
                "productId" uuid NOT NULL,
                "price" numeric(12, 3) NOT NULL,
                "visible" boolean NOT NULL DEFAULT true,
                "available" boolean NOT NULL DEFAULT true,
                "pickup" boolean NOT NULL DEFAULT true,
                "delivery" boolean NOT NULL DEFAULT true,
                "prepMinutes" integer,
                "availableFrom" TIMESTAMP WITH TIME ZONE,
                "availableTo" TIMESTAMP WITH TIME ZONE,
                CONSTRAINT "UQ_3c818f9bc58c016ded4a6f9d060" UNIQUE ("restaurantId", "productId"),
                CONSTRAINT "CHK_755760baab529a6f3db85b4fd8" CHECK ("price" >= 0),
                CONSTRAINT "PK_81db18641e8284ea08fc20c4e62" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_1660cedf0edf57a3f68ebb920d" ON "restaurant_products" ("productId")
        `);
        await queryRunner.query(`
            CREATE TABLE "option_groups" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "productId" uuid NOT NULL,
                "kind" character varying NOT NULL DEFAULT 'OPTION',
                "name" jsonb NOT NULL,
                "min" integer NOT NULL DEFAULT '0',
                "max" integer NOT NULL DEFAULT '1',
                "sortOrder" integer NOT NULL DEFAULT '0',
                "dependsOnOptionId" uuid,
                CONSTRAINT "PK_5078ac50f999db2431883a4dfb2" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_76755498d6a8232e737ca1136c" ON "option_groups" ("productId")
        `);
        await queryRunner.query(`
            CREATE TABLE "product_options" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "groupId" uuid NOT NULL,
                "name" jsonb NOT NULL,
                "priceDelta" numeric(12, 3) NOT NULL DEFAULT '0',
                "active" boolean NOT NULL DEFAULT true,
                "sortOrder" integer NOT NULL DEFAULT '0',
                CONSTRAINT "PK_3916b02fb43aa725f8167c718e4" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_b692b110a0fb08d6a2be62c360" ON "product_options" ("groupId")
        `);
        await queryRunner.query(`
            CREATE TABLE "customers" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "firstName" character varying NOT NULL,
                "lastName" character varying NOT NULL,
                "email" text,
                "phone" text,
                "emailVerified" boolean NOT NULL DEFAULT false,
                "phoneVerified" boolean NOT NULL DEFAULT false,
                "passwordHash" text,
                "status" character varying NOT NULL DEFAULT 'PENDING',
                "locale" character varying NOT NULL DEFAULT 'fr',
                "marketingEmail" boolean NOT NULL DEFAULT false,
                "marketingSms" boolean NOT NULL DEFAULT false,
                "consentAt" TIMESTAMP WITH TIME ZONE,
                "favoriteRestaurantId" uuid,
                "favoriteProductIds" uuid array NOT NULL DEFAULT '{}',
                CONSTRAINT "PK_133ec679a801fab5e070f73d3ea" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_a55775f3996cfc226ed0411d91" ON "customers" ("phone")
            WHERE "phone" IS NOT NULL
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_bc96df35477b27f8c7a9a214ee" ON "customers" ("email")
            WHERE "email" IS NOT NULL
        `);
        await queryRunner.query(`
            CREATE TABLE "customer_addresses" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "customerId" uuid NOT NULL,
                "label" character varying NOT NULL,
                "line" character varying NOT NULL,
                "sector" character varying NOT NULL,
                "details" text,
                "lat" double precision,
                "lng" double precision,
                "isDefault" boolean NOT NULL DEFAULT false,
                CONSTRAINT "PK_336bda7b0a0cd04241f719fc834" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_7bd088b1c8d3506953240ebf03" ON "customer_addresses" ("customerId")
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."staff_users_role_enum" AS ENUM(
                'SUPER_ADMIN',
                'DIRECTION',
                'MARKETING',
                'RESTAURANT_ADMIN',
                'RESERVATION_AGENT',
                'ORDER_AGENT',
                'PREPARER',
                'COURIER',
                'ACCOUNTING'
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "staff_users" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "email" character varying NOT NULL,
                "name" character varying NOT NULL,
                "passwordHash" character varying NOT NULL,
                "role" "public"."staff_users_role_enum" NOT NULL,
                "restaurantIds" uuid array NOT NULL DEFAULT '{}',
                "active" boolean NOT NULL DEFAULT true,
                "mustChangePassword" boolean NOT NULL DEFAULT true,
                CONSTRAINT "UQ_4f32dd66546226ea64f5573b770" UNIQUE ("email"),
                CONSTRAINT "PK_c6b167335377df69f7910c2c75e" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "sessions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "tokenHash" character varying NOT NULL,
                "subjectType" character varying NOT NULL,
                "subjectId" uuid NOT NULL,
                "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "revokedAt" TIMESTAMP WITH TIME ZONE,
                "userAgent" text,
                CONSTRAINT "UQ_bace6c68efc156fddac9b14bda2" UNIQUE ("tokenHash"),
                CONSTRAINT "PK_3238ef96f18b355b671619111bc" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_d1ac69fcda1a14187be6448c3e" ON "sessions" ("subjectId")
        `);
        await queryRunner.query(`
            CREATE TABLE "otp_codes" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "customerId" uuid NOT NULL,
                "purpose" character varying NOT NULL,
                "channel" character varying NOT NULL,
                "codeHash" character varying NOT NULL,
                "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "attempts" integer NOT NULL DEFAULT '0',
                "usedAt" TIMESTAMP WITH TIME ZONE,
                CONSTRAINT "PK_9d0487965ac1837d57fec4d6a26" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_98c5b1167040e584805258dced" ON "otp_codes" ("customerId")
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."orders_fulfillment_enum" AS ENUM('PICKUP', 'DELIVERY')
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."orders_status_enum" AS ENUM(
                'SUBMITTED',
                'PENDING_ACCEPTANCE',
                'ACCEPTED',
                'PREPARING',
                'READY_FOR_PICKUP',
                'OUT_FOR_DELIVERY',
                'COMPLETED',
                'REJECTED',
                'CANCELLED'
            )
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."orders_paymentmethod_enum" AS ENUM('ON_RECEIPT', 'ONLINE')
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."orders_paymentstatus_enum" AS ENUM(
                'INITIATED',
                'PENDING',
                'AUTHORIZED',
                'CAPTURED',
                'FAILED',
                'CANCELLED',
                'REFUND_PENDING',
                'REFUNDED'
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "orders" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "number" character varying NOT NULL,
                "restaurantId" uuid NOT NULL,
                "customerId" uuid,
                "channel" character varying NOT NULL DEFAULT 'WEB',
                "fulfillment" "public"."orders_fulfillment_enum" NOT NULL,
                "status" "public"."orders_status_enum" NOT NULL,
                "paymentMethod" "public"."orders_paymentmethod_enum" NOT NULL,
                "paymentStatus" "public"."orders_paymentstatus_enum" NOT NULL,
                "contactName" character varying NOT NULL,
                "contactPhone" character varying NOT NULL,
                "contactEmail" text,
                "locale" character varying NOT NULL DEFAULT 'fr',
                "address" jsonb,
                "deliveryZoneId" uuid,
                "asap" boolean NOT NULL DEFAULT false,
                "slotStart" TIMESTAMP WITH TIME ZONE NOT NULL,
                "note" text,
                "subtotal" numeric(12, 3) NOT NULL,
                "deliveryFee" numeric(12, 3) NOT NULL DEFAULT '0',
                "discount" numeric(12, 3) NOT NULL DEFAULT '0',
                "total" numeric(12, 3) NOT NULL,
                "currency" character varying NOT NULL DEFAULT 'TND',
                "discountSnapshot" jsonb,
                "handoverCode" character varying NOT NULL,
                "trackingToken" character varying NOT NULL,
                "idempotencyKey" character varying NOT NULL,
                "requestHash" character varying NOT NULL,
                "courierId" uuid,
                "readyAt" TIMESTAMP WITH TIME ZONE,
                "completedAt" TIMESTAMP WITH TIME ZONE,
                "externalId" text,
                CONSTRAINT "UQ_4e174e347d448617acdf98fef0d" UNIQUE ("number"),
                CONSTRAINT "UQ_1881ab845832ad82c4e45f5fe3b" UNIQUE ("idempotencyKey"),
                CONSTRAINT "CHK_d730c4fdae6eee5bf91d7b4f61" CHECK ("total" >= 0),
                CONSTRAINT "PK_710e2d4957aa5878dfe94e4ac2f" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_e5de51ca888d8b1f5ac25799dd" ON "orders" ("customerId")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_6a2ab166e2c150a233c6867bc4" ON "orders" ("restaurantId", "slotStart")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_b7058e9788f39537ae0d5d8a5f" ON "orders" ("restaurantId", "status")
        `);
        await queryRunner.query(`
            CREATE TABLE "order_items" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "orderId" uuid NOT NULL,
                "productId" uuid NOT NULL,
                "product" jsonb NOT NULL,
                "options" jsonb NOT NULL DEFAULT '[]',
                "quantity" integer NOT NULL,
                "unitPrice" numeric(12, 3) NOT NULL,
                "total" numeric(12, 3) NOT NULL,
                "note" text,
                CONSTRAINT "CHK_6e5d794f7711186091b3156024" CHECK ("quantity" > 0),
                CONSTRAINT "PK_005269d8574e6fac0493715c308" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_f1d359a55923bb45b057fbdab0" ON "order_items" ("orderId")
        `);
        await queryRunner.query(`
            CREATE TABLE "order_events" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "orderId" uuid NOT NULL,
                "actor" character varying NOT NULL,
                "fromStatus" text,
                "toStatus" character varying NOT NULL,
                "reason" text,
                CONSTRAINT "PK_cc1b82b0fcf1be577d9d7ecbf8b" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_74f8a596c01980f8e99f503c27" ON "order_events" ("orderId")
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."payments_status_enum" AS ENUM(
                'INITIATED',
                'PENDING',
                'AUTHORIZED',
                'CAPTURED',
                'FAILED',
                'CANCELLED',
                'REFUND_PENDING',
                'REFUNDED'
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "payments" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "orderId" uuid NOT NULL,
                "provider" character varying NOT NULL,
                "externalRef" text,
                "redirectUrl" text,
                "amount" numeric(12, 3) NOT NULL,
                "refundedAmount" numeric(12, 3) NOT NULL DEFAULT '0',
                "currency" character varying NOT NULL DEFAULT 'TND',
                "status" "public"."payments_status_enum" NOT NULL,
                "capturedAt" TIMESTAMP WITH TIME ZONE,
                CONSTRAINT "UQ_af929a5f2a400fdb6913b4967e1" UNIQUE ("orderId"),
                CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_2c447dca21e81ff9933c1d411a" ON "payments" ("provider", "externalRef")
            WHERE "externalRef" IS NOT NULL
        `);
        await queryRunner.query(`
            CREATE TABLE "refunds" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "paymentId" uuid NOT NULL,
                "amount" numeric(12, 3) NOT NULL,
                "reason" character varying NOT NULL,
                "status" character varying NOT NULL DEFAULT 'PENDING',
                "providerRef" text,
                "actor" character varying NOT NULL,
                CONSTRAINT "CHK_0600dee3a6f365009ee757d303" CHECK ("amount" > 0),
                CONSTRAINT "PK_5106efb01eeda7e49a78b869738" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_a276dea330e561499e4a6e1b30" ON "refunds" ("paymentId")
        `);
        await queryRunner.query(`
            CREATE TABLE "payment_webhooks" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "provider" character varying NOT NULL,
                "eventId" character varying NOT NULL,
                "type" character varying NOT NULL,
                "externalRef" character varying NOT NULL,
                CONSTRAINT "PK_676045943e5ab1ef7cdaa86a5b9" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_77c09587de2eacf2f8d11b5edd" ON "payment_webhooks" ("provider", "eventId")
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."coupons_fulfillment_enum" AS ENUM('PICKUP', 'DELIVERY')
        `);
        await queryRunner.query(`
            CREATE TABLE "coupons" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "code" character varying NOT NULL,
                "label" character varying NOT NULL,
                "type" character varying NOT NULL,
                "value" integer NOT NULL,
                "maxDiscount" numeric(12, 3),
                "minCart" numeric(12, 3) NOT NULL DEFAULT '0',
                "startsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "endsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "maxUses" integer,
                "maxPerCustomer" integer,
                "restaurantIds" uuid array NOT NULL DEFAULT '{}',
                "categoryIds" uuid array NOT NULL DEFAULT '{}',
                "productIds" uuid array NOT NULL DEFAULT '{}',
                "fulfillment" "public"."coupons_fulfillment_enum",
                "newCustomersOnly" boolean NOT NULL DEFAULT false,
                "stackable" boolean NOT NULL DEFAULT false,
                "active" boolean NOT NULL DEFAULT true,
                CONSTRAINT "UQ_e025109230e82925843f2a14c48" UNIQUE ("code"),
                CONSTRAINT "PK_d7ea8864a0150183770f3e9a8cb" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "coupon_redemptions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "couponId" uuid NOT NULL,
                "orderId" uuid NOT NULL,
                "customerId" uuid,
                "phone" character varying NOT NULL,
                "released" boolean NOT NULL DEFAULT false,
                CONSTRAINT "UQ_eb006863ca6bbcdeb8ec948ee8c" UNIQUE ("orderId"),
                CONSTRAINT "PK_5086813ea980d21dbeb190ed0a7" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_26b8ad24ace2974b2b6c2047d3" ON "coupon_redemptions" ("couponId")
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."reservations_status_enum" AS ENUM(
                'PENDING',
                'CONFIRMED',
                'REJECTED',
                'CANCELLED_BY_CUSTOMER',
                'CANCELLED_BY_RESTAURANT',
                'COMPLETED',
                'NO_SHOW'
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "reservations" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "number" character varying NOT NULL,
                "restaurantId" uuid NOT NULL,
                "customerId" uuid,
                "startsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "endsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
                "partySize" integer NOT NULL,
                "status" "public"."reservations_status_enum" NOT NULL DEFAULT 'PENDING',
                "contactName" character varying NOT NULL,
                "contactPhone" character varying NOT NULL,
                "contactEmail" text,
                "locale" character varying NOT NULL DEFAULT 'fr',
                "comment" text,
                "internalNote" text,
                "customerMessage" text,
                "trackingToken" character varying NOT NULL,
                CONSTRAINT "UQ_380ae3bb9963e1092a8ec29e94b" UNIQUE ("number"),
                CONSTRAINT "CHK_b86c181f8ef78185bbcf8815c6" CHECK ("partySize" > 0),
                CONSTRAINT "PK_da95cef71b617ac35dc5bcda243" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_487ec4ed757eed0d34c7ddee79" ON "reservations" ("customerId")
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_1b5ab117f3600f5f1fa46e9f6b" ON "reservations" ("restaurantId", "startsAt")
        `);
        await queryRunner.query(`
            CREATE TABLE "reservation_events" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "reservationId" uuid NOT NULL,
                "actor" character varying NOT NULL,
                "fromStatus" text,
                "toStatus" character varying NOT NULL,
                "reason" text,
                "changes" jsonb,
                CONSTRAINT "PK_ff0f3306349ccf9e52f5e2a5987" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_754868997ca88b81b72240b726" ON "reservation_events" ("reservationId")
        `);
        await queryRunner.query(`
            CREATE TABLE "loyalty_programs" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "restaurantId" uuid NOT NULL,
                "active" boolean NOT NULL DEFAULT false,
                "earnPoints" integer NOT NULL DEFAULT '1',
                "earnPer" numeric(12, 3) NOT NULL DEFAULT '1000',
                "rounding" character varying NOT NULL DEFAULT 'FLOOR',
                "minEligible" numeric(12, 3) NOT NULL DEFAULT '0',
                "expiryDays" integer,
                CONSTRAINT "UQ_31f1884717849dd491b85be3476" UNIQUE ("restaurantId"),
                CONSTRAINT "PK_9911f010986d7730cc744f91ff4" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "loyalty_rewards" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "restaurantId" uuid NOT NULL,
                "name" jsonb NOT NULL,
                "points" integer NOT NULL,
                "discount" numeric(12, 3) NOT NULL,
                "minCart" numeric(12, 3) NOT NULL DEFAULT '0',
                "active" boolean NOT NULL DEFAULT true,
                CONSTRAINT "PK_a0a01f0a250a96d6249e0af9ce3" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_97a9d747076d6dd46c69823132" ON "loyalty_rewards" ("restaurantId")
        `);
        await queryRunner.query(`
            CREATE TABLE "loyalty_accounts" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "customerId" uuid NOT NULL,
                "restaurantId" uuid NOT NULL,
                "balance" integer NOT NULL DEFAULT '0',
                CONSTRAINT "UQ_a0e701d8faadefed8aba8a56ad2" UNIQUE ("customerId", "restaurantId"),
                CONSTRAINT "CHK_5b6a7964b7fee016ce0169e496" CHECK ("balance" >= 0),
                CONSTRAINT "PK_115c58d47255c4ea7da5d6f8cf1" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."loyalty_transactions_type_enum" AS ENUM('EARN', 'REDEEM', 'REVERSAL', 'EXPIRE', 'ADJUST')
        `);
        await queryRunner.query(`
            CREATE TABLE "loyalty_transactions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "accountId" uuid NOT NULL,
                "orderId" uuid,
                "type" "public"."loyalty_transactions_type_enum" NOT NULL,
                "points" integer NOT NULL,
                "reference" character varying NOT NULL,
                "reason" text,
                "actor" character varying NOT NULL,
                CONSTRAINT "UQ_2f839a67e33ca2e49ce4d096000" UNIQUE ("accountId", "reference"),
                CONSTRAINT "PK_df453f678b7575221b335673362" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "content_pages" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "type" character varying NOT NULL DEFAULT 'PAGE',
                "slug" character varying NOT NULL,
                "title" jsonb NOT NULL,
                "excerpt" jsonb,
                "body" jsonb NOT NULL,
                "image" text,
                "seoDescription" jsonb,
                "published" boolean NOT NULL DEFAULT false,
                "publishAt" TIMESTAMP WITH TIME ZONE,
                "unpublishAt" TIMESTAMP WITH TIME ZONE,
                CONSTRAINT "UQ_cc23a46df001843d70d6c3c650c" UNIQUE ("slug"),
                CONSTRAINT "PK_5f7201667a2be0ed2f8f9a0876d" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "banners" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "title" jsonb NOT NULL,
                "subtitle" jsonb,
                "cta" jsonb,
                "link" text,
                "image" text,
                "sortOrder" integer NOT NULL DEFAULT '0',
                "published" boolean NOT NULL DEFAULT false,
                "publishAt" TIMESTAMP WITH TIME ZONE,
                "unpublishAt" TIMESTAMP WITH TIME ZONE,
                CONSTRAINT "PK_e9b186b959296fcb940790d31c3" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "redirects" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "fromPath" character varying NOT NULL,
                "toPath" character varying NOT NULL,
                CONSTRAINT "UQ_b18ca9ae189aa541ef67a0c9191" UNIQUE ("fromPath"),
                CONSTRAINT "PK_d81f0797728eb0eb92ae3c6eedd" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "reviews" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "author" character varying NOT NULL,
                "restaurantId" uuid,
                "rating" smallint NOT NULL,
                "text" character varying NOT NULL,
                "published" boolean NOT NULL DEFAULT false,
                CONSTRAINT "PK_231ae565c273ee700b283f15c1d" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "contact_messages" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "name" character varying NOT NULL,
                "email" character varying NOT NULL,
                "phone" text,
                "category" character varying NOT NULL,
                "message" character varying NOT NULL,
                "handled" boolean NOT NULL DEFAULT false,
                CONSTRAINT "PK_b74f96eb2edd977ccfba6533293" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "site_settings" (
                "key" character varying NOT NULL,
                "value" jsonb NOT NULL,
                CONSTRAINT "PK_e71167433328a5afb90dda43da0" PRIMARY KEY ("key")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "notifications" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "channel" character varying NOT NULL,
                "recipient" character varying NOT NULL,
                "template" character varying NOT NULL,
                "subject" text,
                "body" character varying NOT NULL,
                "status" character varying NOT NULL DEFAULT 'PENDING',
                "attempts" integer NOT NULL DEFAULT '0',
                "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "error" text,
                "entity" text,
                "entityId" uuid,
                CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_45b348394a902cde8038080f84" ON "notifications" ("status", "nextAttemptAt")
        `);
        await queryRunner.query(`
            CREATE TABLE "outbox_events" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "type" character varying NOT NULL,
                "restaurantId" uuid,
                "payload" jsonb NOT NULL,
                "status" character varying NOT NULL DEFAULT 'PENDING',
                "attempts" integer NOT NULL DEFAULT '0',
                "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "error" text,
                CONSTRAINT "PK_6689a16c00d09b8089f6237f1d2" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_d2869b821d7b201618c9858ab6" ON "outbox_events" ("status", "nextAttemptAt")
        `);
        await queryRunner.query(`
            CREATE TABLE "audit_logs" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "actor" character varying NOT NULL,
                "action" character varying NOT NULL,
                "entity" character varying NOT NULL,
                "entityId" text,
                "restaurantId" uuid,
                "before" jsonb,
                "after" jsonb,
                CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_2643f2a68c662985433dbddca1" ON "audit_logs" ("entity", "entityId")
        `);
        await queryRunner.query(`
            ALTER TABLE "restaurant_hours"
            ADD CONSTRAINT "FK_fe895b1549b94cc82f50dea15b5" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "restaurant_closures"
            ADD CONSTRAINT "FK_5e5c1bef58091022ca76719dea4" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "delivery_zones"
            ADD CONSTRAINT "FK_904f2993eaa02092995053f649e" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "restaurant_categories"
            ADD CONSTRAINT "FK_c6d171d77df071f4bcdbf292d90" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "categories"
            ADD CONSTRAINT "FK_9a6f051e66982b5f0318981bcaa" FOREIGN KEY ("parentId") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "products"
            ADD CONSTRAINT "FK_ff56834e735fa78a15d0cf21926" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "restaurant_products"
            ADD CONSTRAINT "FK_1fcfc0e3e0c0b9cd6ca35cbbfa0" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "restaurant_products"
            ADD CONSTRAINT "FK_1660cedf0edf57a3f68ebb920d3" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "option_groups"
            ADD CONSTRAINT "FK_76755498d6a8232e737ca1136c6" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "product_options"
            ADD CONSTRAINT "FK_b692b110a0fb08d6a2be62c360f" FOREIGN KEY ("groupId") REFERENCES "option_groups"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "customer_addresses"
            ADD CONSTRAINT "FK_7bd088b1c8d3506953240ebf030" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "orders"
            ADD CONSTRAINT "FK_2312cd07a04f50ba29d76c9564e" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "orders"
            ADD CONSTRAINT "FK_e5de51ca888d8b1f5ac25799dd1" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "order_items"
            ADD CONSTRAINT "FK_f1d359a55923bb45b057fbdab0d" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "order_events"
            ADD CONSTRAINT "FK_74f8a596c01980f8e99f503c27b" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "payments"
            ADD CONSTRAINT "FK_af929a5f2a400fdb6913b4967e1" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "refunds"
            ADD CONSTRAINT "FK_a276dea330e561499e4a6e1b309" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "reservations"
            ADD CONSTRAINT "FK_f290a56fcecb987c14c68414056" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "reservations"
            ADD CONSTRAINT "FK_487ec4ed757eed0d34c7ddee79b" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "reservation_events"
            ADD CONSTRAINT "FK_754868997ca88b81b72240b726c" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "loyalty_programs"
            ADD CONSTRAINT "FK_31f1884717849dd491b85be3476" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "loyalty_rewards"
            ADD CONSTRAINT "FK_97a9d747076d6dd46c69823132e" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "loyalty_accounts"
            ADD CONSTRAINT "FK_2fa3e58c1edd73be83587c316bc" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "loyalty_accounts"
            ADD CONSTRAINT "FK_9158ae81242dfd47a814197febd" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "loyalty_transactions"
            ADD CONSTRAINT "FK_8f47991ac2a94e1e63e223fcccb" FOREIGN KEY ("accountId") REFERENCES "loyalty_accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
            await queryRunner.query(`CREATE SEQUENCE order_number_seq START 1001`);
        await queryRunner.query(`CREATE SEQUENCE reservation_number_seq START 1001`);
        // Journal de fidélité et historiques : ajout uniquement.
        await queryRunner.query(`CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'La table % est en ajout seul', TG_TABLE_NAME; END $$`);
        for (const t of ["loyalty_transactions", "order_events", "reservation_events", "audit_logs"])
            await queryRunner.query(`CREATE TRIGGER ${t}_append_only BEFORE UPDATE OR DELETE ON ${t} FOR EACH ROW EXECUTE FUNCTION forbid_change()`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        for (const t of ["loyalty_transactions", "order_events", "reservation_events", "audit_logs"]) await queryRunner.query(`DROP TRIGGER ${t}_append_only ON ${t}`);
        await queryRunner.query(`DROP FUNCTION forbid_change()`);
        await queryRunner.query(`DROP SEQUENCE order_number_seq`);
        await queryRunner.query(`DROP SEQUENCE reservation_number_seq`);
        await queryRunner.query(`
            ALTER TABLE "loyalty_transactions" DROP CONSTRAINT "FK_8f47991ac2a94e1e63e223fcccb"
        `);
        await queryRunner.query(`
            ALTER TABLE "loyalty_accounts" DROP CONSTRAINT "FK_9158ae81242dfd47a814197febd"
        `);
        await queryRunner.query(`
            ALTER TABLE "loyalty_accounts" DROP CONSTRAINT "FK_2fa3e58c1edd73be83587c316bc"
        `);
        await queryRunner.query(`
            ALTER TABLE "loyalty_rewards" DROP CONSTRAINT "FK_97a9d747076d6dd46c69823132e"
        `);
        await queryRunner.query(`
            ALTER TABLE "loyalty_programs" DROP CONSTRAINT "FK_31f1884717849dd491b85be3476"
        `);
        await queryRunner.query(`
            ALTER TABLE "reservation_events" DROP CONSTRAINT "FK_754868997ca88b81b72240b726c"
        `);
        await queryRunner.query(`
            ALTER TABLE "reservations" DROP CONSTRAINT "FK_487ec4ed757eed0d34c7ddee79b"
        `);
        await queryRunner.query(`
            ALTER TABLE "reservations" DROP CONSTRAINT "FK_f290a56fcecb987c14c68414056"
        `);
        await queryRunner.query(`
            ALTER TABLE "refunds" DROP CONSTRAINT "FK_a276dea330e561499e4a6e1b309"
        `);
        await queryRunner.query(`
            ALTER TABLE "payments" DROP CONSTRAINT "FK_af929a5f2a400fdb6913b4967e1"
        `);
        await queryRunner.query(`
            ALTER TABLE "order_events" DROP CONSTRAINT "FK_74f8a596c01980f8e99f503c27b"
        `);
        await queryRunner.query(`
            ALTER TABLE "order_items" DROP CONSTRAINT "FK_f1d359a55923bb45b057fbdab0d"
        `);
        await queryRunner.query(`
            ALTER TABLE "orders" DROP CONSTRAINT "FK_e5de51ca888d8b1f5ac25799dd1"
        `);
        await queryRunner.query(`
            ALTER TABLE "orders" DROP CONSTRAINT "FK_2312cd07a04f50ba29d76c9564e"
        `);
        await queryRunner.query(`
            ALTER TABLE "customer_addresses" DROP CONSTRAINT "FK_7bd088b1c8d3506953240ebf030"
        `);
        await queryRunner.query(`
            ALTER TABLE "product_options" DROP CONSTRAINT "FK_b692b110a0fb08d6a2be62c360f"
        `);
        await queryRunner.query(`
            ALTER TABLE "option_groups" DROP CONSTRAINT "FK_76755498d6a8232e737ca1136c6"
        `);
        await queryRunner.query(`
            ALTER TABLE "restaurant_products" DROP CONSTRAINT "FK_1660cedf0edf57a3f68ebb920d3"
        `);
        await queryRunner.query(`
            ALTER TABLE "restaurant_products" DROP CONSTRAINT "FK_1fcfc0e3e0c0b9cd6ca35cbbfa0"
        `);
        await queryRunner.query(`
            ALTER TABLE "products" DROP CONSTRAINT "FK_ff56834e735fa78a15d0cf21926"
        `);
        await queryRunner.query(`
            ALTER TABLE "categories" DROP CONSTRAINT "FK_9a6f051e66982b5f0318981bcaa"
        `);
        await queryRunner.query(`
            ALTER TABLE "restaurant_categories" DROP CONSTRAINT "FK_c6d171d77df071f4bcdbf292d90"
        `);
        await queryRunner.query(`
            ALTER TABLE "delivery_zones" DROP CONSTRAINT "FK_904f2993eaa02092995053f649e"
        `);
        await queryRunner.query(`
            ALTER TABLE "restaurant_closures" DROP CONSTRAINT "FK_5e5c1bef58091022ca76719dea4"
        `);
        await queryRunner.query(`
            ALTER TABLE "restaurant_hours" DROP CONSTRAINT "FK_fe895b1549b94cc82f50dea15b5"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_2643f2a68c662985433dbddca1"
        `);
        await queryRunner.query(`
            DROP TABLE "audit_logs"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_d2869b821d7b201618c9858ab6"
        `);
        await queryRunner.query(`
            DROP TABLE "outbox_events"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_45b348394a902cde8038080f84"
        `);
        await queryRunner.query(`
            DROP TABLE "notifications"
        `);
        await queryRunner.query(`
            DROP TABLE "site_settings"
        `);
        await queryRunner.query(`
            DROP TABLE "contact_messages"
        `);
        await queryRunner.query(`
            DROP TABLE "reviews"
        `);
        await queryRunner.query(`
            DROP TABLE "redirects"
        `);
        await queryRunner.query(`
            DROP TABLE "banners"
        `);
        await queryRunner.query(`
            DROP TABLE "content_pages"
        `);
        await queryRunner.query(`
            DROP TABLE "loyalty_transactions"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."loyalty_transactions_type_enum"
        `);
        await queryRunner.query(`
            DROP TABLE "loyalty_accounts"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_97a9d747076d6dd46c69823132"
        `);
        await queryRunner.query(`
            DROP TABLE "loyalty_rewards"
        `);
        await queryRunner.query(`
            DROP TABLE "loyalty_programs"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_754868997ca88b81b72240b726"
        `);
        await queryRunner.query(`
            DROP TABLE "reservation_events"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_1b5ab117f3600f5f1fa46e9f6b"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_487ec4ed757eed0d34c7ddee79"
        `);
        await queryRunner.query(`
            DROP TABLE "reservations"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."reservations_status_enum"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_26b8ad24ace2974b2b6c2047d3"
        `);
        await queryRunner.query(`
            DROP TABLE "coupon_redemptions"
        `);
        await queryRunner.query(`
            DROP TABLE "coupons"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."coupons_fulfillment_enum"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_77c09587de2eacf2f8d11b5edd"
        `);
        await queryRunner.query(`
            DROP TABLE "payment_webhooks"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_a276dea330e561499e4a6e1b30"
        `);
        await queryRunner.query(`
            DROP TABLE "refunds"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_2c447dca21e81ff9933c1d411a"
        `);
        await queryRunner.query(`
            DROP TABLE "payments"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."payments_status_enum"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_74f8a596c01980f8e99f503c27"
        `);
        await queryRunner.query(`
            DROP TABLE "order_events"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_f1d359a55923bb45b057fbdab0"
        `);
        await queryRunner.query(`
            DROP TABLE "order_items"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_b7058e9788f39537ae0d5d8a5f"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_6a2ab166e2c150a233c6867bc4"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_e5de51ca888d8b1f5ac25799dd"
        `);
        await queryRunner.query(`
            DROP TABLE "orders"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."orders_paymentstatus_enum"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."orders_paymentmethod_enum"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."orders_status_enum"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."orders_fulfillment_enum"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_98c5b1167040e584805258dced"
        `);
        await queryRunner.query(`
            DROP TABLE "otp_codes"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_d1ac69fcda1a14187be6448c3e"
        `);
        await queryRunner.query(`
            DROP TABLE "sessions"
        `);
        await queryRunner.query(`
            DROP TABLE "staff_users"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."staff_users_role_enum"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_7bd088b1c8d3506953240ebf03"
        `);
        await queryRunner.query(`
            DROP TABLE "customer_addresses"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_bc96df35477b27f8c7a9a214ee"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_a55775f3996cfc226ed0411d91"
        `);
        await queryRunner.query(`
            DROP TABLE "customers"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_b692b110a0fb08d6a2be62c360"
        `);
        await queryRunner.query(`
            DROP TABLE "product_options"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_76755498d6a8232e737ca1136c"
        `);
        await queryRunner.query(`
            DROP TABLE "option_groups"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_1660cedf0edf57a3f68ebb920d"
        `);
        await queryRunner.query(`
            DROP TABLE "restaurant_products"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_ff56834e735fa78a15d0cf2192"
        `);
        await queryRunner.query(`
            DROP TABLE "products"
        `);
        await queryRunner.query(`
            DROP TABLE "categories"
        `);
        await queryRunner.query(`
            DROP TABLE "restaurant_categories"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_904f2993eaa02092995053f649"
        `);
        await queryRunner.query(`
            DROP TABLE "delivery_zones"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_5e5c1bef58091022ca76719dea"
        `);
        await queryRunner.query(`
            DROP TABLE "restaurant_closures"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."restaurant_closures_service_enum"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."IDX_e80dc0876f7f307322f28b0a30"
        `);
        await queryRunner.query(`
            DROP TABLE "restaurant_hours"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."restaurant_hours_service_enum"
        `);
        await queryRunner.query(`
            DROP TABLE "restaurants"
        `);
    }

}
