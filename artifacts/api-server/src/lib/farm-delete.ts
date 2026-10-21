import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

/**
 * Remove a farm and every row that belongs to it — its flocks' records, sales,
 * customers, logins, alert subscriptions and sessions — in one transaction.
 * Returns the ids of the deleted logins. Throws (and removes nothing) on failure.
 */
export async function deleteFarmEverything(farmId: number, database = db): Promise<number[]> {
  return database.transaction(async (tx) => {
    const flockIds = (await tx.execute<{ id: number }>(sql`SELECT id FROM flocks WHERE farm_id = ${farmId}`)).rows.map((r) => Number(r.id));
    const users = (await tx.execute<{ id: number }>(sql`SELECT id FROM users WHERE farm_id = ${farmId}`)).rows.map((r) => Number(r.id));
    const flockArr = sql`ARRAY[${sql.join([sql`-1`, ...flockIds.map((x) => sql`${x}`)], sql`, `)}]::int[]`;
    const userArr = sql`ARRAY[${sql.join([sql`-1`, ...users.map((x) => sql`${x}`)], sql`, `)}]::int[]`;

    // Every table that holds rows for this farm, its flocks or its logins —
    // found from the database itself so newly added tables are covered too.
    const refs = (await tx.execute<{ table_name: string; column_name: string }>(sql`
      SELECT c.table_name, c.column_name
      FROM information_schema.columns c
      JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
      WHERE c.table_schema = current_schema() AND t.table_type = 'BASE TABLE'
        AND c.table_name NOT IN ('farms', 'flocks', 'users')
        AND c.column_name IN ('farm_id', 'flock_id', 'user_id', 'from_flock_id', 'to_flock_id')
    `)).rows;

    // Children can reference each other (e.g. transfers → expenses), so retry
    // in passes until every table is cleared; each attempt is a savepoint.
    let pending = refs;
    for (let pass = 0; pass < 6 && pending.length; pass++) {
      const failed: typeof refs = [];
      for (const r of pending) {
        const ids = r.column_name === "farm_id" ? sql`ARRAY[${farmId}]::int[]` : r.column_name === "user_id" ? userArr : flockArr;
        try {
          await tx.transaction(async (sp) => {
            await sp.execute(sql`DELETE FROM ${sql.identifier(r.table_name)} WHERE ${sql.identifier(r.column_name)} = ANY(${ids})`);
          });
        } catch { failed.push(r); }
      }
      pending = failed;
    }
    if (pending.length) throw new Error(`Could not clear: ${pending.map((r) => r.table_name).join(", ")}`);

    // Sign the farm's phones out (skip quietly if the session table differs).
    await tx.transaction(async (sp) => {
      await sp.execute(sql`
        DELETE FROM user_sessions
        WHERE (sess::jsonb ->> 'userId') ~ '^[0-9]+$' AND (sess::jsonb ->> 'userId')::int = ANY(${userArr})
      `);
    }).catch(() => undefined);
    await tx.execute(sql`DELETE FROM users WHERE farm_id = ${farmId}`);
    await tx.execute(sql`DELETE FROM flocks WHERE farm_id = ${farmId}`);
    await tx.execute(sql`DELETE FROM farms WHERE id = ${farmId} AND NOT is_owner`);
    return users;
  });
}
