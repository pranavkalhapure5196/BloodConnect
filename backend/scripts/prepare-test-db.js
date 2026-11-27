import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";

const database = process.env.TEST_DB_NAME;
if (!database || !/_test$/i.test(database)) {
  throw new Error("Set TEST_DB_NAME to a dedicated database ending in _test.");
}

const connection = await mysql.createConnection({
  host: process.env.TEST_DB_HOST || "127.0.0.1",
  port: Number(process.env.TEST_DB_PORT || 3306),
  user: process.env.TEST_DB_USER || "root",
  password: process.env.TEST_DB_PASSWORD || "",
  database
});

try {
  const schemaUrl = new URL("../database/schema.sql", import.meta.url);
  const schema = await readFile(schemaUrl, "utf8");
  const tableDefinitions = schema.replace(
    /^CREATE DATABASE[\s\S]*?USE bloodconnect;\s*/i,
    ""
  );
  if (tableDefinitions === schema) {
    throw new Error("Could not isolate table definitions from database/schema.sql.");
  }
  for (const statement of tableDefinitions.split(";").map((part) => part.trim()).filter(Boolean)) {
    await connection.query(statement);
  }
  console.log(`Created missing BloodConnect tables in ${database}; existing test data was preserved.`);
} finally {
  await connection.end();
}
