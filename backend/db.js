const { Pool } = require("pg");
require("./env");

// Pool size was the default (10): under load, requests queued behind 10 connections.
// statement_timeout stops one slow query from holding a connection forever.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: Number(process.env.DB_POOL_MAX) || 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  statement_timeout: 15000,
});

async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS settings (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ratings (
      product_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (product_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS ratings_product_idx ON ratings(product_id);
    CREATE TABLE IF NOT EXISTS abandoned_carts (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS shared_carts (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    -- Hearts on products (one per customer and product) and saved products (per customer).
    CREATE TABLE IF NOT EXISTS product_likes (
      product_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (product_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS product_likes_user_idx ON product_likes(user_id);
    CREATE TABLE IF NOT EXISTS saved_products (
      user_id TEXT NOT NULL,
      product_id TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (user_id, product_id)
    );
    CREATE TABLE IF NOT EXISTS capital_cycles (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS email_otps (
      email TEXT PRIMARY KEY,
      code_hash TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      attempts INT DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS stock_alerts (
      id SERIAL PRIMARY KEY,
      product_id TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      user_id TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      notified_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS stock_alerts_product_pending_idx
      ON stock_alerts(product_id) WHERE notified_at IS NULL;

    -- Browser errors reported by customers' devices (src/utils/errorReporter.js).
    -- Same message is grouped by fingerprint; count + last_seen keep it small.
    CREATE TABLE IF NOT EXISTS client_errors (
      fingerprint TEXT PRIMARY KEY,
      message TEXT NOT NULL,
      stack TEXT,
      url TEXT,
      ua TEXT,
      source TEXT,
      count INT DEFAULT 1,
      first_seen TIMESTAMPTZ DEFAULT NOW(),
      last_seen TIMESTAMPTZ DEFAULT NOW(),
      notified_at TIMESTAMPTZ
    );

    -- ── Hot-path indexes on JSONB columns ──
    -- Without these, every "find by sku/phone/code/category" hits a full table scan.
    -- Expression indexes are immutable and cheap to maintain.
    CREATE INDEX IF NOT EXISTS products_sku_idx       ON products       ((data->>'sku'));
    CREATE INDEX IF NOT EXISTS products_category_idx  ON products       ((data->>'category'));
    CREATE INDEX IF NOT EXISTS products_featured_idx  ON products       ((data->>'featured')) WHERE (data->>'featured') = 'true';
    CREATE INDEX IF NOT EXISTS orders_phone_idx       ON orders         ((data->'customer'->>'phone'));
    CREATE INDEX IF NOT EXISTS orders_status_idx      ON orders         ((data->>'status'));
    CREATE INDEX IF NOT EXISTS orders_created_idx     ON orders         (created_at DESC);
    CREATE INDEX IF NOT EXISTS categories_name_idx    ON categories     ((data->>'name'));
    CREATE INDEX IF NOT EXISTS categories_slug_idx    ON categories     ((data->>'slug'));
    CREATE INDEX IF NOT EXISTS coupons_code_idx       ON coupons        ((data->>'code'));
    CREATE INDEX IF NOT EXISTS abandoned_carts_phone_idx ON abandoned_carts ((data->>'phone'));
    CREATE INDEX IF NOT EXISTS users_email_idx ON users ((data->>'email'));
    CREATE INDEX IF NOT EXISTS orders_shared_owner_idx ON orders ((data->>'sharedCartOwnerId'));
  `);
  console.log("✅ DB tables ready");
}

module.exports = { pool, initDB };
