import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "database/school/prisma/schema.prisma",
  migrations: {
    path: "database/school/prisma/migrations",
  },
  datasource: {
    url: env("SCHOOL_DATABASE_URL"),
  },
});