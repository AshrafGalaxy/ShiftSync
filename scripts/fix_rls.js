const { Client } = require('pg');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL environment variable is required.');
  process.exit(1);
}

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'disable' ? false : { rejectUnauthorized: true },
});

async function main() {
  let inTx = false;
  try {
    await client.connect();
    await client.query('BEGIN');
    inTx = true;

    // Inspect current RLS policy posture without overriding hardened policies
    const policies = await client.query(`
      SELECT tablename, policyname, cmd
      FROM pg_policies
      WHERE schemaname = 'public'
      ORDER BY tablename, cmd, policyname
    `);

    const nullableCheck = await client.query(`
      SELECT is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'workloads'
        AND column_name = 'institution_id'
    `);

    if (nullableCheck.rows[0]?.is_nullable === 'YES') {
      const orphans = await client.query(`SELECT count(*)::int AS cnt FROM public.workloads WHERE institution_id IS NULL`);
      if (orphans.rows[0].cnt > 0) {
        throw new Error(`Found ${orphans.rows[0].cnt} workload row(s) with NULL institution_id; backfill before enforcing NOT NULL.`);
      }
      await client.query(`ALTER TABLE public.workloads ALTER COLUMN institution_id SET NOT NULL`);
      console.log('Enforced NOT NULL on workloads.institution_id.');
    }

    await client.query(`ALTER TABLE public.faculty_settings ADD COLUMN IF NOT EXISTS name TEXT`);

    await client.query('COMMIT');
    inTx = false;

    console.log('=== Active RLS policies ===');
    policies.rows.forEach((r) => console.log(`  [${r.tablename}] [${r.cmd}] ${r.policyname}`));
  } catch (err) {
    if (inTx) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('Database maintenance failed:', err.message);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}

main();
