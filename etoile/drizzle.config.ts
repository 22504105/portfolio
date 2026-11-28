import { defineConfig } from 'drizzle-kit';

// `npm run db:generate` → SQL migrations in src/db/migrations/sql, then
// scripts/build-migrations.mjs bundles them into src/db/migrations/bundle.ts for the app.
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations/sql',
  casing: 'snake_case',
});
