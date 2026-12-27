/**
 * Local development PostgreSQL.
 *
 * Starts a real PostgreSQL server (via the `embedded-postgres` package) with its
 * data stored in `.data/postgres`. Use this when you do not have PostgreSQL or
 * Docker installed. In production, point DATABASE_URL at a managed PostgreSQL
 * instance instead and never run this script.
 *
 *   npm run db:start
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const url = new URL(
  process.env.DATABASE_URL ??
    "postgresql://nexora:nexora_dev@localhost:54329/nexora",
);

const databaseDir = path.resolve(".data/postgres");
const database = url.pathname.replace(/^\//, "") || "nexora";

const pg = new EmbeddedPostgres({
  databaseDir,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  port: Number(url.port || 5432),
  persistent: true,
  autoRehydrateSymlinks: true,
  // Without this, Windows creates the cluster in WIN1252 and rejects non-Latin text.
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: () => {},
  onError: (message) => {
    const text = String(message);
    if (/FATAL|PANIC/.test(text)) console.error(text);
  },
});

async function main() {
  if (!fs.existsSync(path.join(databaseDir, "PG_VERSION"))) {
    console.log("Initialising a new PostgreSQL cluster in .data/postgres ...");
    await pg.initialise();
  }

  await pg.start();

  const client = pg.getPgClient();
  await client.connect();
  const existing = await client.query(
    "SELECT 1 FROM pg_database WHERE datname = $1",
    [database],
  );
  if (existing.rowCount === 0) {
    await pg.createDatabase(database);
    console.log(`Created database "${database}".`);
  }
  await client.end();

  console.log(
    `PostgreSQL is running on port ${url.port || 5432} (database "${database}"). Press Ctrl+C to stop.`,
  );

  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
