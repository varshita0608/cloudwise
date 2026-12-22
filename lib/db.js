// Saved scenarios live in Neon Postgres, never in memory or on the server's disk,
// so a restart or redeploy loses nothing.
import pg from "pg";
import { randomBytes } from "node:crypto";

let pool; // reused while a serverless instance stays warm
let tableReady; // promise, so the table is only checked once per instance

function connect() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set.");
  }
  if (!pool) {
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
    pool.on("error", (error) => console.error("Database connection dropped:", error.message));
  }
  return pool;
}

async function query(sql, values) {
  const db = connect();
  tableReady ??= db.query(`
    CREATE TABLE IF NOT EXISTS scenarios (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      workload   JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
  try {
    await tableReady;
  } catch (error) {
    tableReady = undefined; // let the next request try again
    throw error;
  }
  // $1, $2 placeholders keep user text out of the SQL, which stops SQL injection.
  return (await db.query(sql, values)).rows;
}

export async function saveScenario(name, workload) {
  const id = randomBytes(6).toString("base64url"); // short and hard to guess
  const rows = await query(
    "INSERT INTO scenarios (id, name, workload) VALUES ($1, $2, $3) RETURNING id, name, created_at",
    [id, name, JSON.stringify(workload)]
  );
  return rows[0];
}

export async function getScenario(id) {
  const rows = await query("SELECT id, name, workload, created_at FROM scenarios WHERE id = $1", [id]);
  return rows[0] ?? null;
}

export async function listScenarios() {
  return query("SELECT id, name, created_at FROM scenarios ORDER BY created_at DESC LIMIT 50");
}
