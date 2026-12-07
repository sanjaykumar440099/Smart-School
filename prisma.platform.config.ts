import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "database/platform/prisma/schema.prisma",
  migrations: {
    path: "database/platform/prisma/migrations",
  },
  datasource: {
    url: env("PLATFORM_DATABASE_URL"),
  },
});