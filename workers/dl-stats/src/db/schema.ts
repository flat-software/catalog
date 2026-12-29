import {index, integer, primaryKey, sqliteTable, text} from "drizzle-orm/sqlite-core";

export const dailyStats = sqliteTable(
  "daily_stats",
  {
    day: text("day").notNull(), // UTC date: YYYY-MM-DD
    appId: text("app_id").notNull(), // Flatpak App ID
    installs: integer("installs").notNull().default(0),
    updates: integer("updates").notNull().default(0),
    windowStart: text("window_start").notNull(), // Inclusive UTC ISO timestamp
    windowEnd: text("window_end").notNull(), // Exclusive UTC ISO timestamp
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    primaryKey({columns: [table.day, table.appId]}),
    index("idx_daily_stats_app_day").on(table.appId, table.day),
  ],
);

export const rollupWatermarks = sqliteTable("rollup_watermarks", {
  day: text("day").primaryKey(), // UTC date: YYYY-MM-DD
  windowStart: text("window_start").notNull(),
  windowEnd: text("window_end").notNull(),
  finalized: integer("finalized").notNull().default(0), // 1 once full UTC day has closed
  updatedAt: text("updated_at").notNull(),
});
