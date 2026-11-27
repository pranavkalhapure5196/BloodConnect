import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool } from "../src/config/db.js";

const [name, email, password] = process.argv.slice(2);
if (!name || !email || !password || password.length < 12) {
  console.error('Usage: npm run db:admin -- "Admin Name" admin@example.com "StrongPassword12!"');
  process.exit(1);
}

try {
  const hash = await bcrypt.hash(password, 12);
  await pool.execute(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES (?, ?, ?, 'ADMIN')
     ON DUPLICATE KEY UPDATE name=VALUES(name), password_hash=VALUES(password_hash), role='ADMIN', is_active=1`,
    [name, email.toLowerCase(), hash]
  );
  console.log(`Admin account created/updated: ${email}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
