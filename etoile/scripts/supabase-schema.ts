import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { buildMigrationSql } from '../src/sync/remoteSchema';

/** Writes the generated Supabase migration (see src/sync/remoteSchema.ts). */
const file = join(__dirname, '..', 'supabase', 'migrations', '20261129000000_etoile_init.sql');
writeFileSync(file, buildMigrationSql(), 'utf8');
console.log(`wrote ${file}`);
