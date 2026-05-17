-- =============================================================================
-- V1__init_schema.sql
-- Initial schema for Cross-Border SaaS MVP.
-- Charset: utf8mb4 / utf8mb4_0900_ai_ci, all timestamps in UTC.
-- Multi-tenancy: row-level via workspace_id (except global tables).
-- =============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- -------------------------------------------------------------
-- 1. Account domain
-- -------------------------------------------------------------

CREATE TABLE users (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_uid        CHAR(26) NOT NULL UNIQUE,
  email           VARCHAR(255) NOT NULL UNIQUE,
  password_hash   VARCHAR(255),
  oauth_provider  VARCHAR(32),
  oauth_subject   VARCHAR(255),
  display_name    VARCHAR(128),
  avatar_url      VARCHAR(512),
  status          TINYINT NOT NULL DEFAULT 1,
  last_login_at   DATETIME,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME NULL,
  KEY idx_oauth (oauth_provider, oauth_subject)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE workspaces (
  id               BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_uid    CHAR(26) NOT NULL UNIQUE,
  name             VARCHAR(128) NOT NULL,
  owner_user_id    BIGINT UNSIGNED NOT NULL,
  plan             VARCHAR(32) NOT NULL DEFAULT 'free',
  status           TINYINT NOT NULL DEFAULT 1,
  default_currency CHAR(3) NOT NULL DEFAULT 'USD',
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at       DATETIME NULL,
  KEY idx_owner (owner_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE workspace_members (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id    BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  role            VARCHAR(32) NOT NULL,
  invited_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  accepted_at     DATETIME NULL,
  UNIQUE KEY uk_ws_user (workspace_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE subscriptions (
  id                   BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id         BIGINT UNSIGNED NOT NULL,
  plan                 VARCHAR(32) NOT NULL,
  status               VARCHAR(32) NOT NULL,
  provider             VARCHAR(32) NOT NULL,
  provider_sub_id      VARCHAR(128),
  current_period_start DATETIME,
  current_period_end   DATETIME,
  created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ws (workspace_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- 2. Shop authorization
-- -------------------------------------------------------------

CREATE TABLE shop_authorizations (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  shop_uid          CHAR(26) NOT NULL UNIQUE,
  workspace_id      BIGINT UNSIGNED NOT NULL,
  platform          VARCHAR(32) NOT NULL,
  external_shop_id  VARCHAR(128) NOT NULL,
  shop_name         VARCHAR(255),
  shop_domain       VARCHAR(255),
  access_token_enc  VARBINARY(1024) NOT NULL,
  refresh_token_enc VARBINARY(1024),
  scope             VARCHAR(512),
  token_expires_at  DATETIME,
  status            VARCHAR(32) NOT NULL DEFAULT 'connected',
  last_synced_at    DATETIME,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at        DATETIME NULL,
  UNIQUE KEY uk_platform_shop (platform, external_shop_id),
  KEY idx_ws_platform (workspace_id, platform)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- 3. Product domain
-- -------------------------------------------------------------

CREATE TABLE source_products (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id      BIGINT UNSIGNED NOT NULL,
  source_platform   VARCHAR(32) NOT NULL,
  source_product_id VARCHAR(64) NOT NULL,
  source_url        VARCHAR(1024),
  title_cn          VARCHAR(512),
  description_cn   MEDIUMTEXT,
  main_images_json  JSON,
  raw_skus_json     JSON,
  weight_g          INT,
  min_order_qty     INT,
  base_price_cny    DECIMAL(10,2),
  fetched_at        DATETIME NOT NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_ws_src (workspace_id, source_platform, source_product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE products (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  product_uid       CHAR(26) NOT NULL UNIQUE,
  workspace_id      BIGINT UNSIGNED NOT NULL,
  source_product_id BIGINT UNSIGNED,
  title             VARCHAR(512) NOT NULL,
  description_html  MEDIUMTEXT,
  images_json       JSON,
  category_path     VARCHAR(512),
  weight_g          INT,
  status            VARCHAR(32) NOT NULL DEFAULT 'draft',
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at        DATETIME NULL,
  KEY idx_ws_status (workspace_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE product_variants (
  id            BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  variant_uid   CHAR(26) NOT NULL UNIQUE,
  workspace_id  BIGINT UNSIGNED NOT NULL,
  product_id    BIGINT UNSIGNED NOT NULL,
  sku_code      VARCHAR(64),
  source_sku_id VARCHAR(64),
  options_json  JSON,
  cost_cny      DECIMAL(10,2) NOT NULL,
  price         DECIMAL(10,2),
  currency      CHAR(3) NOT NULL DEFAULT 'USD',
  weight_g      INT,
  inventory_qty INT NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_product (product_id),
  KEY idx_ws (workspace_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE product_publications (
  id                  BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id        BIGINT UNSIGNED NOT NULL,
  product_id          BIGINT UNSIGNED NOT NULL,
  shop_id             BIGINT UNSIGNED NOT NULL,
  platform            VARCHAR(32) NOT NULL,
  external_product_id VARCHAR(128),
  status              VARCHAR(32) NOT NULL,
  last_error          VARCHAR(1024),
  retry_count         INT NOT NULL DEFAULT 0,
  published_at        DATETIME,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_product_shop (product_id, shop_id),
  KEY idx_status (workspace_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- 4. Order domain
-- -------------------------------------------------------------

CREATE TABLE orders (
  id                    BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  order_uid             CHAR(26) NOT NULL UNIQUE,
  workspace_id          BIGINT UNSIGNED NOT NULL,
  shop_id               BIGINT UNSIGNED NOT NULL,
  platform              VARCHAR(32) NOT NULL,
  platform_order_id     VARCHAR(128) NOT NULL,
  platform_order_no     VARCHAR(128),
  status                VARCHAR(32) NOT NULL,
  buyer_name            VARCHAR(128),
  buyer_email           VARCHAR(255),
  buyer_phone           VARCHAR(64),
  shipping_address_json JSON,
  currency              CHAR(3) NOT NULL,
  subtotal              DECIMAL(12,2) NOT NULL,
  shipping_fee          DECIMAL(12,2) NOT NULL DEFAULT 0,
  tax                   DECIMAL(12,2) NOT NULL DEFAULT 0,
  total                 DECIMAL(12,2) NOT NULL,
  placed_at             DATETIME NOT NULL,
  paid_at               DATETIME,
  shipped_at            DATETIME,
  delivered_at          DATETIME,
  closed_at             DATETIME,
  created_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_platform_order (platform, platform_order_id),
  KEY idx_ws_status_placed (workspace_id, status, placed_at),
  KEY idx_shop_placed (shop_id, placed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE order_items (
  id             BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id   BIGINT UNSIGNED NOT NULL,
  order_id       BIGINT UNSIGNED NOT NULL,
  variant_id     BIGINT UNSIGNED,
  external_sku   VARCHAR(128),
  title_snapshot VARCHAR(512),
  qty            INT NOT NULL,
  unit_price     DECIMAL(12,2) NOT NULL,
  unit_cost_cny  DECIMAL(10,2),
  KEY idx_order (order_id),
  KEY idx_ws (workspace_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE order_events (
  id           BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id BIGINT UNSIGNED NOT NULL,
  order_id     BIGINT UNSIGNED NOT NULL,
  event_type   VARCHAR(64) NOT NULL,
  from_status  VARCHAR(32),
  to_status    VARCHAR(32),
  actor        VARCHAR(64),
  payload_json JSON,
  occurred_at  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_order_time (order_id, occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE purchase_orders (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  po_uid          CHAR(26) NOT NULL UNIQUE,
  workspace_id    BIGINT UNSIGNED NOT NULL,
  order_id        BIGINT UNSIGNED NOT NULL,
  supplier_id     BIGINT UNSIGNED,
  source_platform VARCHAR(32) NOT NULL DEFAULT '1688',
  external_po_id  VARCHAR(128),
  status          VARCHAR(32) NOT NULL,
  total_cny       DECIMAL(12,2),
  last_error      VARCHAR(1024),
  retry_count     INT NOT NULL DEFAULT 0,
  submitted_at    DATETIME,
  confirmed_at    DATETIME,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_order (order_id),
  KEY idx_ws_status (workspace_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE shipments (
  id                 BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  shipment_uid       CHAR(26) NOT NULL UNIQUE,
  workspace_id       BIGINT UNSIGNED NOT NULL,
  order_id           BIGINT UNSIGNED NOT NULL,
  purchase_order_id  BIGINT UNSIGNED,
  carrier_code       VARCHAR(32),
  tracking_no        VARCHAR(128),
  status             VARCHAR(32) NOT NULL,
  last_event_at      DATETIME,
  last_event_desc    VARCHAR(255),
  synced_to_platform TINYINT NOT NULL DEFAULT 0,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_order (order_id),
  KEY idx_tracking (carrier_code, tracking_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- 5. Supply chain & config
-- -------------------------------------------------------------

CREATE TABLE suppliers (
  id               BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id     BIGINT UNSIGNED NOT NULL,
  source_platform  VARCHAR(32) NOT NULL DEFAULT '1688',
  external_id      VARCHAR(128) NOT NULL,
  name             VARCHAR(255),
  rating           DECIMAL(3,2),
  status           VARCHAR(32) NOT NULL DEFAULT 'active',
  blacklist_reason VARCHAR(255),
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_ws_supplier (workspace_id, source_platform, external_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE logistics_carriers (
  id           BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  code         VARCHAR(32) NOT NULL UNIQUE,
  name         VARCHAR(128) NOT NULL,
  api_endpoint VARCHAR(255),
  status       VARCHAR(32) NOT NULL DEFAULT 'active',
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE pricing_templates (
  id                  BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id        BIGINT UNSIGNED NOT NULL,
  name                VARCHAR(128) NOT NULL,
  target_currency     CHAR(3) NOT NULL DEFAULT 'USD',
  fx_rate             DECIMAL(10,4),
  target_margin       DECIMAL(5,4) NOT NULL DEFAULT 0.3000,
  buffer_rate         DECIMAL(5,4) NOT NULL DEFAULT 0.0500,
  platform_fee_rate   DECIMAL(5,4) NOT NULL DEFAULT 0.1000,
  shipping_table_json JSON,
  is_default          TINYINT NOT NULL DEFAULT 0,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ws (workspace_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- 6. Support / tickets
-- -------------------------------------------------------------

CREATE TABLE tickets (
  id           BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  ticket_uid   CHAR(26) NOT NULL UNIQUE,
  workspace_id BIGINT UNSIGNED NOT NULL,
  order_id     BIGINT UNSIGNED,
  type         VARCHAR(32) NOT NULL,
  status       VARCHAR(32) NOT NULL DEFAULT 'open',
  priority     TINYINT NOT NULL DEFAULT 2,
  subject      VARCHAR(255),
  assignee_id  BIGINT UNSIGNED,
  closed_at    DATETIME,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ws_status (workspace_id, status),
  KEY idx_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE ticket_messages (
  id               BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  ticket_id        BIGINT UNSIGNED NOT NULL,
  author_type      VARCHAR(16) NOT NULL,
  author_id        VARCHAR(64),
  body             TEXT,
  attachments_json JSON,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ticket (ticket_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- 7. Finance snapshot
-- -------------------------------------------------------------

CREATE TABLE order_finance (
  id             BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id   BIGINT UNSIGNED NOT NULL,
  order_id       BIGINT UNSIGNED NOT NULL UNIQUE,
  currency       CHAR(3) NOT NULL,
  revenue        DECIMAL(12,2) NOT NULL,
  cost_goods_cny DECIMAL(12,2) NOT NULL,
  cost_shipping  DECIMAL(12,2) NOT NULL,
  platform_fee   DECIMAL(12,2) NOT NULL,
  refund_amount  DECIMAL(12,2) NOT NULL DEFAULT 0,
  fx_rate_used   DECIMAL(10,4),
  gross_profit   DECIMAL(12,2) NOT NULL,
  margin_rate    DECIMAL(5,4),
  finalized_at   DATETIME,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ws_finalized (workspace_id, finalized_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- 8. System
-- -------------------------------------------------------------

CREATE TABLE audit_logs (
  id            BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id  BIGINT UNSIGNED,
  user_id       BIGINT UNSIGNED,
  action        VARCHAR(64) NOT NULL,
  resource_type VARCHAR(64),
  resource_id   VARCHAR(64),
  ip            VARCHAR(64),
  user_agent    VARCHAR(255),
  payload_json  JSON,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ws_action_time (workspace_id, action, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE webhook_inbox (
  id           BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  source       VARCHAR(32) NOT NULL,
  external_id  VARCHAR(255) NOT NULL,
  topic        VARCHAR(128),
  payload_json JSON NOT NULL,
  signature    VARCHAR(512),
  status       VARCHAR(32) NOT NULL DEFAULT 'received',
  processed_at DATETIME,
  retry_count  INT NOT NULL DEFAULT 0,
  last_error   VARCHAR(1024),
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_source_event (source, external_id),
  KEY idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE task_jobs (
  id           BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id BIGINT UNSIGNED,
  job_type     VARCHAR(64) NOT NULL,
  ref_id       BIGINT UNSIGNED,
  status       VARCHAR(32) NOT NULL DEFAULT 'queued',
  attempt      INT NOT NULL DEFAULT 0,
  max_attempt  INT NOT NULL DEFAULT 3,
  next_run_at  DATETIME,
  payload_json JSON,
  last_error   VARCHAR(2048),
  locked_at    DATETIME NULL,
  locked_by    VARCHAR(64) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_status_next (status, next_run_at),
  KEY idx_ws_type (workspace_id, job_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE schema_migrations (
  version    VARCHAR(32) NOT NULL PRIMARY KEY,
  name       VARCHAR(255) NOT NULL,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
