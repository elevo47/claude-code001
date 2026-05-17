# 核心数据库表结构草案（MVP）

> 数据库：MySQL 8.0 + Redis（缓存 / 分布式锁 / 队列辅助）
> 字符集：`utf8mb4`，排序规则 `utf8mb4_0900_ai_ci`
> 多租户策略：**Row-level**，所有业务表强制带 `workspace_id`（除全局表）
> 主键策略：`BIGINT UNSIGNED AUTO_INCREMENT`（业务主键），对外暴露用 `ULID`（公共字段 `*_uid`）
> 软删除：所有业务表带 `deleted_at`
> 时间戳：`created_at` / `updated_at`，UTC 存储

---

## 0. 表分组总览

| 域 | 表 | 说明 |
|---|---|---|
| 账户 | `users`, `workspaces`, `workspace_members`, `subscriptions` | 用户 / 多租户 / 订阅 |
| 授权 | `shop_authorizations` | 平台店铺 OAuth |
| 商品 | `source_products`, `products`, `product_variants`, `product_publications` | 货源、目标商品、SKU、发布关系 |
| 订单 | `orders`, `order_items`, `order_events`, `purchase_orders`, `shipments` | 订单主体、明细、事件、采购、物流 |
| 供应链 | `suppliers`, `logistics_carriers`, `pricing_templates` | 供应商 / 物流 / 定价 |
| 售后 | `tickets`, `ticket_messages` | 工单 |
| 财务 | `order_finance` | 单订单财务快照 |
| 系统 | `audit_logs`, `webhook_inbox`, `task_jobs` | 审计 / 入站 webhook / 异步任务 |

---

## 1. 账户域

### `users`
```sql
CREATE TABLE users (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_uid        CHAR(26) NOT NULL UNIQUE,
  email           VARCHAR(255) NOT NULL UNIQUE,
  password_hash   VARCHAR(255),                -- 邮箱注册才有
  oauth_provider  VARCHAR(32),                 -- google / null
  oauth_subject   VARCHAR(255),
  display_name    VARCHAR(128),
  avatar_url      VARCHAR(512),
  status          TINYINT NOT NULL DEFAULT 1,  -- 1=active 0=disabled
  last_login_at   DATETIME,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME NULL,
  KEY idx_oauth (oauth_provider, oauth_subject)
);
```

### `workspaces`（租户）
```sql
CREATE TABLE workspaces (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_uid   CHAR(26) NOT NULL UNIQUE,
  name            VARCHAR(128) NOT NULL,
  owner_user_id   BIGINT UNSIGNED NOT NULL,
  plan            VARCHAR(32) NOT NULL DEFAULT 'free', -- free/pro/business
  status          TINYINT NOT NULL DEFAULT 1,
  default_currency CHAR(3) NOT NULL DEFAULT 'USD',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      DATETIME NULL,
  KEY idx_owner (owner_user_id)
);
```

### `workspace_members`
```sql
CREATE TABLE workspace_members (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id    BIGINT UNSIGNED NOT NULL,
  user_id         BIGINT UNSIGNED NOT NULL,
  role            VARCHAR(32) NOT NULL,        -- owner / operator
  invited_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  accepted_at     DATETIME NULL,
  UNIQUE KEY uk_ws_user (workspace_id, user_id)
);
```

### `subscriptions`
```sql
CREATE TABLE subscriptions (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id    BIGINT UNSIGNED NOT NULL,
  plan            VARCHAR(32) NOT NULL,
  status          VARCHAR(32) NOT NULL,        -- trialing/active/past_due/canceled
  provider        VARCHAR(32) NOT NULL,        -- stripe
  provider_sub_id VARCHAR(128),
  current_period_start DATETIME,
  current_period_end   DATETIME,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ws (workspace_id)
);
```

---

## 2. 店铺授权域

### `shop_authorizations`
```sql
CREATE TABLE shop_authorizations (
  id                  BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  shop_uid            CHAR(26) NOT NULL UNIQUE,
  workspace_id        BIGINT UNSIGNED NOT NULL,
  platform            VARCHAR(32) NOT NULL,    -- shopify / tiktok_shop
  external_shop_id    VARCHAR(128) NOT NULL,   -- 平台店铺ID
  shop_name           VARCHAR(255),
  shop_domain         VARCHAR(255),            -- xxx.myshopify.com
  access_token_enc    VARBINARY(1024) NOT NULL,-- KMS 加密
  refresh_token_enc   VARBINARY(1024),
  scope               VARCHAR(512),
  token_expires_at    DATETIME,
  status              VARCHAR(32) NOT NULL DEFAULT 'connected', -- connected/expired/revoked
  last_synced_at      DATETIME,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at          DATETIME NULL,
  UNIQUE KEY uk_platform_shop (platform, external_shop_id),
  KEY idx_ws_platform (workspace_id, platform)
);
```

---

## 3. 商品域

> 设计要点：**货源 ≠ 目标商品 ≠ 平台发布**，三者解耦。
> - `source_products`：1688 抓回的原始数据（货源）
> - `products`：商家在系统内编辑后的"目标商品"
> - `product_publications`：一个目标商品发到 N 个店铺的关系
> - `product_variants`：SKU，归属 `products`

### `source_products`（1688 货源）
```sql
CREATE TABLE source_products (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id      BIGINT UNSIGNED NOT NULL,
  source_platform   VARCHAR(32) NOT NULL,      -- 1688
  source_product_id VARCHAR(64) NOT NULL,
  source_url        VARCHAR(1024),
  title_cn          VARCHAR(512),
  description_cn    MEDIUMTEXT,
  main_images_json  JSON,                      -- ["url1","url2"]
  raw_skus_json     JSON,                      -- 原始 SKU 列表
  weight_g          INT,
  min_order_qty     INT,
  base_price_cny    DECIMAL(10,2),
  fetched_at        DATETIME NOT NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_ws_src (workspace_id, source_platform, source_product_id)
);
```

### `products`（目标商品）
```sql
CREATE TABLE products (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  product_uid       CHAR(26) NOT NULL UNIQUE,
  workspace_id      BIGINT UNSIGNED NOT NULL,
  source_product_id BIGINT UNSIGNED,           -- 关联 source_products.id
  title             VARCHAR(512) NOT NULL,
  description_html  MEDIUMTEXT,
  images_json       JSON,
  category_path     VARCHAR(512),
  weight_g          INT,
  status            VARCHAR(32) NOT NULL DEFAULT 'draft', -- draft/ready/archived
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at        DATETIME NULL,
  KEY idx_ws_status (workspace_id, status)
);
```

### `product_variants`
```sql
CREATE TABLE product_variants (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  variant_uid       CHAR(26) NOT NULL UNIQUE,
  workspace_id      BIGINT UNSIGNED NOT NULL,
  product_id        BIGINT UNSIGNED NOT NULL,
  sku_code          VARCHAR(64),               -- 系统 SKU
  source_sku_id     VARCHAR(64),               -- 1688 SKU 主键
  options_json      JSON,                      -- {"color":"红","size":"L"}
  cost_cny          DECIMAL(10,2) NOT NULL,    -- 采购价
  price             DECIMAL(10,2),             -- 售价（目标币种）
  currency          CHAR(3) NOT NULL DEFAULT 'USD',
  weight_g          INT,
  inventory_qty     INT NOT NULL DEFAULT 0,    -- MVP 暂不严格管控
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_product (product_id),
  KEY idx_ws (workspace_id)
);
```

### `product_publications`（发布关系）
```sql
CREATE TABLE product_publications (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id      BIGINT UNSIGNED NOT NULL,
  product_id        BIGINT UNSIGNED NOT NULL,
  shop_id           BIGINT UNSIGNED NOT NULL,  -- shop_authorizations.id
  platform          VARCHAR(32) NOT NULL,
  external_product_id VARCHAR(128),            -- 平台返回的商品ID
  status            VARCHAR(32) NOT NULL,      -- pending/published/failed/unlisted
  last_error        VARCHAR(1024),
  retry_count       INT NOT NULL DEFAULT 0,
  published_at      DATETIME,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_product_shop (product_id, shop_id),
  KEY idx_status (workspace_id, status)
);
```

---

## 4. 订单域

### `orders`
```sql
CREATE TABLE orders (
  id                  BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  order_uid           CHAR(26) NOT NULL UNIQUE,
  workspace_id        BIGINT UNSIGNED NOT NULL,
  shop_id             BIGINT UNSIGNED NOT NULL,
  platform            VARCHAR(32) NOT NULL,
  platform_order_id   VARCHAR(128) NOT NULL,
  platform_order_no   VARCHAR(128),            -- 平台展示单号
  status              VARCHAR(32) NOT NULL,    -- 见状态机
  buyer_name          VARCHAR(128),
  buyer_email         VARCHAR(255),
  buyer_phone         VARCHAR(64),
  shipping_address_json JSON,
  currency            CHAR(3) NOT NULL,
  subtotal            DECIMAL(12,2) NOT NULL,
  shipping_fee        DECIMAL(12,2) NOT NULL DEFAULT 0,
  tax                 DECIMAL(12,2) NOT NULL DEFAULT 0,
  total               DECIMAL(12,2) NOT NULL,
  placed_at           DATETIME NOT NULL,
  paid_at             DATETIME,
  shipped_at          DATETIME,
  delivered_at        DATETIME,
  closed_at           DATETIME,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_platform_order (platform, platform_order_id),
  KEY idx_ws_status_placed (workspace_id, status, placed_at),
  KEY idx_shop_placed (shop_id, placed_at)
);
```

### `order_items`
```sql
CREATE TABLE order_items (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id      BIGINT UNSIGNED NOT NULL,
  order_id          BIGINT UNSIGNED NOT NULL,
  variant_id        BIGINT UNSIGNED,           -- 可空（匹配失败时）
  external_sku      VARCHAR(128),              -- 平台 SKU
  title_snapshot    VARCHAR(512),
  qty               INT NOT NULL,
  unit_price        DECIMAL(12,2) NOT NULL,
  unit_cost_cny     DECIMAL(10,2),             -- 下单时快照的采购成本
  KEY idx_order (order_id),
  KEY idx_ws (workspace_id)
);
```

### `order_events`（事件溯源）
```sql
CREATE TABLE order_events (
  id            BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id  BIGINT UNSIGNED NOT NULL,
  order_id      BIGINT UNSIGNED NOT NULL,
  event_type    VARCHAR(64) NOT NULL,          -- order.created / order.paid / purchase.submitted / shipment.created ...
  from_status   VARCHAR(32),
  to_status     VARCHAR(32),
  actor         VARCHAR(64),                   -- system / user:{id} / platform:{name}
  payload_json  JSON,
  occurred_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_order_time (order_id, occurred_at)
);
```

### `purchase_orders`（向 1688 推单）
```sql
CREATE TABLE purchase_orders (
  id                  BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  po_uid              CHAR(26) NOT NULL UNIQUE,
  workspace_id        BIGINT UNSIGNED NOT NULL,
  order_id            BIGINT UNSIGNED NOT NULL,
  supplier_id         BIGINT UNSIGNED,
  source_platform     VARCHAR(32) NOT NULL DEFAULT '1688',
  external_po_id      VARCHAR(128),            -- 1688 采购单号
  status              VARCHAR(32) NOT NULL,    -- pending/submitted/confirmed/failed/canceled
  total_cny           DECIMAL(12,2),
  last_error          VARCHAR(1024),
  retry_count         INT NOT NULL DEFAULT 0,
  submitted_at        DATETIME,
  confirmed_at        DATETIME,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_order (order_id),
  KEY idx_ws_status (workspace_id, status)
);
```

### `shipments`
```sql
CREATE TABLE shipments (
  id                  BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  shipment_uid        CHAR(26) NOT NULL UNIQUE,
  workspace_id        BIGINT UNSIGNED NOT NULL,
  order_id            BIGINT UNSIGNED NOT NULL,
  purchase_order_id   BIGINT UNSIGNED,
  carrier_code        VARCHAR(32),             -- 4px / yunexpress
  tracking_no         VARCHAR(128),
  status              VARCHAR(32) NOT NULL,    -- created/in_transit/delivered/exception
  last_event_at       DATETIME,
  last_event_desc     VARCHAR(255),
  synced_to_platform  TINYINT NOT NULL DEFAULT 0,
  created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_order (order_id),
  KEY idx_tracking (carrier_code, tracking_no)
);
```

---

## 5. 供应链与配置域

### `suppliers`
```sql
CREATE TABLE suppliers (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id    BIGINT UNSIGNED NOT NULL,
  source_platform VARCHAR(32) NOT NULL DEFAULT '1688',
  external_id     VARCHAR(128) NOT NULL,
  name            VARCHAR(255),
  rating          DECIMAL(3,2),
  status          VARCHAR(32) NOT NULL DEFAULT 'active',
  blacklist_reason VARCHAR(255),
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_ws_supplier (workspace_id, source_platform, external_id)
);
```

### `logistics_carriers`（全局表，无 workspace_id）
```sql
CREATE TABLE logistics_carriers (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  code            VARCHAR(32) NOT NULL UNIQUE,  -- 4px / yunexpress
  name            VARCHAR(128) NOT NULL,
  api_endpoint    VARCHAR(255),
  status          VARCHAR(32) NOT NULL DEFAULT 'active',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

### `pricing_templates`
```sql
CREATE TABLE pricing_templates (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id      BIGINT UNSIGNED NOT NULL,
  name              VARCHAR(128) NOT NULL,
  target_currency   CHAR(3) NOT NULL DEFAULT 'USD',
  fx_rate           DECIMAL(10,4),             -- null 表示用实时汇率
  target_margin     DECIMAL(5,4) NOT NULL DEFAULT 0.30,
  buffer_rate       DECIMAL(5,4) NOT NULL DEFAULT 0.05,
  platform_fee_rate DECIMAL(5,4) NOT NULL DEFAULT 0.10,
  shipping_table_json JSON,                    -- 重量段 → 运费
  is_default        TINYINT NOT NULL DEFAULT 0,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ws (workspace_id)
);
```

---

## 6. 售后域

### `tickets`
```sql
CREATE TABLE tickets (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  ticket_uid      CHAR(26) NOT NULL UNIQUE,
  workspace_id    BIGINT UNSIGNED NOT NULL,
  order_id        BIGINT UNSIGNED,
  type            VARCHAR(32) NOT NULL,        -- refund/reship/dispute/other
  status          VARCHAR(32) NOT NULL DEFAULT 'open', -- open/processing/closed
  priority        TINYINT NOT NULL DEFAULT 2,  -- 1高 2中 3低
  subject         VARCHAR(255),
  assignee_id     BIGINT UNSIGNED,
  closed_at       DATETIME,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ws_status (workspace_id, status),
  KEY idx_order (order_id)
);
```

### `ticket_messages`
```sql
CREATE TABLE ticket_messages (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  ticket_id       BIGINT UNSIGNED NOT NULL,
  author_type     VARCHAR(16) NOT NULL,        -- user/system/buyer
  author_id       VARCHAR(64),
  body            TEXT,
  attachments_json JSON,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ticket (ticket_id, created_at)
);
```

---

## 7. 财务快照

### `order_finance`（每单一行，订单关闭时定稿）
```sql
CREATE TABLE order_finance (
  id                BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id      BIGINT UNSIGNED NOT NULL,
  order_id          BIGINT UNSIGNED NOT NULL UNIQUE,
  currency          CHAR(3) NOT NULL,
  revenue           DECIMAL(12,2) NOT NULL,    -- 平台到手
  cost_goods_cny    DECIMAL(12,2) NOT NULL,    -- 1688 采购总额
  cost_shipping     DECIMAL(12,2) NOT NULL,
  platform_fee      DECIMAL(12,2) NOT NULL,
  refund_amount     DECIMAL(12,2) NOT NULL DEFAULT 0,
  fx_rate_used      DECIMAL(10,4),
  gross_profit      DECIMAL(12,2) NOT NULL,    -- = revenue - 上述成本（统一币种）
  margin_rate       DECIMAL(5,4),
  finalized_at      DATETIME,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ws_finalized (workspace_id, finalized_at)
);
```

---

## 8. 系统域

### `audit_logs`
```sql
CREATE TABLE audit_logs (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id    BIGINT UNSIGNED,
  user_id         BIGINT UNSIGNED,
  action          VARCHAR(64) NOT NULL,        -- product.publish / order.push / shop.connect
  resource_type   VARCHAR(64),
  resource_id     VARCHAR(64),
  ip              VARCHAR(64),
  user_agent      VARCHAR(255),
  payload_json    JSON,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ws_action_time (workspace_id, action, created_at)
);
```

### `webhook_inbox`（入站幂等盒）
```sql
CREATE TABLE webhook_inbox (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  source          VARCHAR(32) NOT NULL,        -- shopify/tiktok/1688/4px/yunexpress
  external_id     VARCHAR(255) NOT NULL,       -- 平台事件 ID
  topic           VARCHAR(128),
  payload_json    JSON NOT NULL,
  signature       VARCHAR(512),
  status          VARCHAR(32) NOT NULL DEFAULT 'received', -- received/processed/failed
  processed_at    DATETIME,
  retry_count     INT NOT NULL DEFAULT 0,
  last_error      VARCHAR(1024),
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_source_event (source, external_id),
  KEY idx_status (status)
);
```

### `task_jobs`（异步任务）
```sql
CREATE TABLE task_jobs (
  id              BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  workspace_id    BIGINT UNSIGNED,
  job_type        VARCHAR(64) NOT NULL,        -- product.publish / order.purchase / shipment.sync
  ref_id          BIGINT UNSIGNED,             -- 关联业务对象ID
  status          VARCHAR(32) NOT NULL DEFAULT 'queued', -- queued/running/done/failed/dead
  attempt         INT NOT NULL DEFAULT 0,
  max_attempt     INT NOT NULL DEFAULT 3,
  next_run_at     DATETIME,
  payload_json    JSON,
  last_error      VARCHAR(2048),
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_status_next (status, next_run_at),
  KEY idx_ws_type (workspace_id, job_type)
);
```

---

## 9. 索引与扩展性建议

- **分表预案**：`orders` / `order_events` / `shipments` 单表预计 6 个月内可能突破 5000 万行，提前按 `workspace_id` 哈希分库或按月分表。MVP 阶段单表即可。
- **热点查询**：商家常查"近 30 天订单 + 状态 != closed"，已用 `idx_ws_status_placed` 覆盖。
- **报表**：利润看板走 `order_finance`，避免跑大表。复杂报表后期上 ClickHouse。
- **Redis 用途**：
  - 平台 OAuth Token 解密缓存（TTL 5min）
  - 1688 抓取速率限制（令牌桶）
  - 订单状态机分布式锁（按 `order_id`）
  - 异步队列：`task_jobs` 的就绪队列用 ZSET（next_run_at 为 score）

---

## 10. 一致性与幂等关键点

| 场景 | 策略 |
|---|---|
| 平台 webhook 重复投递 | `webhook_inbox` 唯一键去重 |
| 订单同步重复 | `(platform, platform_order_id)` 唯一键 |
| 自动推单重复 | 推单前检查 `purchase_orders` 中是否已有非 `failed` 记录 |
| 物流单号重复回传 | `shipments.synced_to_platform` 标记 + 平台 idempotency-key |
| 状态机非法跃迁 | 应用层校验 + `order_events` 完整审计 |
```