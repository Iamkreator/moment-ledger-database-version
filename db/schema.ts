import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const timestampRecords = sqliteTable('timestamp_records', {
  id: text('id').primaryKey(),
  timestamp: text('timestamp').notNull(),
  eventDate: text('event_date').notNull(),
  minuteOfDay: integer('minute_of_day').notNull(),
  value: integer('value').notNull(),
  note: text('note').notNull().default(''),
  details: text('details').notNull().default(''),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('idx_timestamp_records_event_date').on(table.eventDate),
  index('idx_timestamp_records_date_minute').on(table.eventDate, table.minuteOfDay),
  index('idx_timestamp_records_value_timestamp').on(table.value, table.timestamp),
]);
