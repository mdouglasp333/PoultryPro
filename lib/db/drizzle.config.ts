import { defineConfig } from "drizzle-kit";
import path from "path";

const resolvedDbUrl = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL;

if (!resolvedDbUrl) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "postgresql",
  dbCredentials: {
    url: resolvedDbUrl,
  },
});
