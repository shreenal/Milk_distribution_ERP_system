// Create the first administrator user and the two access roles.
// The password comes from the ADMIN_PASSWORD environment variable,
// so it is not part of the command line.
//
// Example:
//   ADMIN_PASSWORD='change-me-123' npx tsx scripts/create-first-admin.ts \
//     --username admin --email admin@example.com \
//     --first-name Main --last-name Admin
//
// Add --dry-run to try it and roll back. Nothing is saved in that mode.

import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { Client } from 'pg';

type Options = {
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  dryRun: boolean;
};

const USAGE = `Usage: npx tsx scripts/create-first-admin.ts \\
  --username <name> --email <address> --first-name <name> --last-name <name> [--dry-run]

The password is read from the ADMIN_PASSWORD environment variable.`;

function fail(message: string, code = 1): never {
  console.error(`FAILED: ${message}`);
  process.exit(code);
}

function parseArgs(argv: string[]): Options {
  const values: Record<string, string> = {};
  let dryRun = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '--dry-run') {
      dryRun = true;
      continue;
    }

    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const value = argv[i + 1];

      if (!value || value.startsWith('--')) {
        fail(`missing value for --${key}`, 2);
      }

      values[key] = value;
      i += 1;
    }
  }

  return {
    username: (values.username ?? '').trim().toLowerCase(),
    email: (values.email ?? '').trim().toLowerCase(),
    firstName: (values['first-name'] ?? '').trim(),
    lastName: (values['last-name'] ?? '').trim(),
    dryRun,
  };
}

function checkInput(options: Options, password: string | undefined): void {
  if (
    !options.username ||
    !options.email ||
    !options.firstName ||
    !options.lastName
  ) {
    console.error(USAGE);
    process.exit(2);
  }

  if (options.username.length < 3 || options.username.length > 50) {
    fail('username must be 3 to 50 characters', 2);
  }

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(options.email) ||
    options.email.length > 100
  ) {
    fail('email is not valid or is longer than 100 characters', 2);
  }

  if (!password) {
    fail('ADMIN_PASSWORD is not set', 2);
  }

  if (password.length < 8) {
    fail('password must have at least 8 characters', 2);
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
    fail('password must be at most 72 bytes (bcrypt limit)', 2);
  }

  if (options.firstName.length < 2 || options.firstName.length > 50) {
    fail('first name must be 2 to 50 characters', 2);
  }

  if (options.lastName.length < 2 || options.lastName.length > 50) {
    fail('last name must be 2 to 50 characters', 2);
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const password = process.env.ADMIN_PASSWORD;

  checkInput(options, password);

  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    fail('DATABASE_URL is missing in server/.env');
  }

  const client = new Client({ connectionString: databaseUrl });

  await client.connect();

  try {
    await client.query('BEGIN');

    // AC-1: the guard uses these two names. Create them if the table is empty.
    await client.query(
      `INSERT INTO roles (name) VALUES ('ADMIN'), ('EMPLOYEE')
       ON CONFLICT (name) DO NOTHING;`,
    );

    const roles = await client.query<{ id: number; name: string }>(
      `SELECT id, name FROM roles WHERE name IN ('ADMIN', 'EMPLOYEE') ORDER BY name;`,
    );

    const adminRole = roles.rows.find((role) => role.name === 'ADMIN');

    if (!adminRole) {
      throw new Error('the ADMIN role is missing after insert');
    }

    const existingUsername = await client.query(
      'SELECT 1 FROM users WHERE username = $1;',
      [options.username],
    );

    if (existingUsername.rowCount) {
      throw new Error(`username already exists: ${options.username}`);
    }

    const existingEmail = await client.query(
      'SELECT 1 FROM users WHERE email = $1;',
      [options.email],
    );

    if (existingEmail.rowCount) {
      throw new Error(`email already exists: ${options.email}`);
    }

    const hash = await bcrypt.hash(password as string, 10);

    const created = await client.query<{ id: number; username: string }>(
      `INSERT INTO users
         (role_id, username, email, password, first_name, last_name, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       RETURNING id, username;`,
      [
        adminRole.id,
        options.username,
        options.email,
        hash,
        options.firstName,
        options.lastName,
      ],
    );

    const user = created.rows[0];

    if (options.dryRun) {
      await client.query('ROLLBACK');
      console.log('DRY RUN: rolled back. Nothing was saved.');
    } else {
      await client.query('COMMIT');
      console.log('Administrator created.');
    }

    console.log(`User id: ${user.id}`);
    console.log(`Username: ${user.username}`);
    console.log(`Role: ADMIN (role id ${adminRole.id})`);
    console.log(`Email: ${options.email}`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error('');
  console.error('Administrator was not created.');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
