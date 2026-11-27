import mysql from "mysql2/promise";
import dotenv from "dotenv";

const testing = process.env.NODE_ENV === "test";
if (!testing) dotenv.config();

const testDatabase = process.env.TEST_DB_NAME;
if (testing && (!testDatabase || !/_test$/i.test(testDatabase))) {
  throw new Error("Tests require TEST_DB_NAME to name a separate database ending in _test.");
}

export const pool = mysql.createPool({
  host: testing ? process.env.TEST_DB_HOST || "127.0.0.1" : process.env.DB_HOST || "127.0.0.1",
  port: Number(testing ? process.env.TEST_DB_PORT || 3306 : process.env.DB_PORT || 3306),
  user: testing ? process.env.TEST_DB_USER || "root" : process.env.DB_USER || "root",
  password: testing ? process.env.TEST_DB_PASSWORD || "" : process.env.DB_PASSWORD || "",
  database: testing ? testDatabase : process.env.DB_NAME || "bloodconnect",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: "Z",
  decimalNumbers: true
});

export async function checkDatabase() {
  const connection = await pool.getConnection();
  try {
    await connection.ping();
  } finally {
    connection.release();
  }
}
