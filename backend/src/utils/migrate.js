// backend/src/utils/migrate.js
// Run with: npm run migrate

import 'dotenv/config';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const { Client } = pg;

async function migrate() {
  if (!process.env.DATABASE_URL) {
    // Try loading .env manually
    try {
      const { config } = await import('dotenv');
      config({ path: resolve(__dirname, '../../.env') });
    } catch {}
  }

  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('❌ DATABASE_URL not set. Check your .env file.');
    process.exit(1);
  }

  const client = new Client({ connectionString: url });

  try {
    await client.connect();
    console.log('✅ Connected to database');

    const sql = readFileSync(resolve(__dirname, '../schema.sql'), 'utf8');
    await client.query(sql);
    console.log('✅ Schema applied successfully');
  } catch (err) {
    if (err.message.includes('already exists')) {
      console.log('ℹ️  Tables already exist — schema is up to date');
    } else {
      console.error('❌ Migration failed:', err.message);
      process.exit(1);
    }
  } finally {
    await client.end();
  }
}

migrate();