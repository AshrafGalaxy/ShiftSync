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

    await client.query(`ALTER TABLE public.faculty_settings ADD COLUMN IF NOT EXISTS faculty_csv_id TEXT`);
    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_faculty_csv_id_per_inst
      ON public.faculty_settings (institution_id, faculty_csv_id)
      WHERE faculty_csv_id IS NOT NULL
    `);

    await client.query(`
      UPDATE public.faculty_settings
      SET faculty_csv_id = blocked_slots->0->>'_csv_id'
      WHERE faculty_csv_id IS NULL
        AND jsonb_typeof(blocked_slots::jsonb) = 'array'
        AND jsonb_array_length(blocked_slots::jsonb) > 0
        AND blocked_slots::jsonb->0->>'_csv_id' IS NOT NULL
    `);

    await client.query('COMMIT');
    inTx = false;
    console.log('Migration completed successfully.');
  } catch (err) {
    if (inTx) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    await client.end().catch(() => {});
  }
}

main();
