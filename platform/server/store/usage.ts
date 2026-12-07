import { desc, eq, sql } from 'drizzle-orm'
import type { Db } from '../db/db'
import { usageRollup } from '../db/schema'
import type { UsageInput } from '../../../shared/platform/requests'

/** 用量汇总：自愿上报（默认不上报）。行按 (userId, day, botId, model) 累加，看的时候才聚合。 */

export async function addUsageRows(db: Db, orgId: string, userId: string, input: UsageInput) {
  for (const row of input.rows) {
    const id = `ur${userId}:${row.day}:${row.botId ?? '-'}:${row.model}`
    // 原子累加：并发上报走 upsert 的 SQL 加法，不做读出来再加的竞态
    await db
      .insert(usageRollup)
      .values({ id, orgId, userId, ...row, botId: row.botId ?? null })
      .onConflictDoUpdate({
        target: usageRollup.id,
        set: {
          input: sql`${usageRollup.input} + ${row.input}`,
          cached: sql`${usageRollup.cached} + ${row.cached}`,
          output: sql`${usageRollup.output} + ${row.output}`,
          runs: sql`${usageRollup.runs} + ${row.runs}`,
        },
      })
  }
}

interface UsagePoint {
  day: string
  userId: string
  userName: string
  botId: string | null
  model: string
  input: number
  cached: number
  output: number
  runs: number
}

export async function usageOfDays(db: Db, orgId: string, days: number) {
  const rows = await db.select().from(usageRollup).where(eq(usageRollup.orgId, orgId)).orderBy(desc(usageRollup.day))
  // 行里的 day 是组织的时区（东八区）的日期，截点也按它算，避免 UTC 换日时窗口偏 8 小时
  const cutoff = new Date(Date.now() - (days - 1) * 86_400_000)
  const cutoffDay = new Date(cutoff.getTime() + 8 * 3_600_000).toISOString().slice(0, 10)
  return rows.filter((row) => row.day >= cutoffDay)
}

/** 一段日期窗口的行（day 按 YYYY-MM-DD，含头不含尾）：周报按上周的七天取。 */
export async function usageOfDaysRange(db: Db, orgId: string, firstDay: string, days: number) {
  const rows = await db.select().from(usageRollup).where(eq(usageRollup.orgId, orgId))
  const end = new Date(Date.parse(`${firstDay}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
  return rows.filter((row) => row.day >= firstDay && row.day < end)
}

export const toUsagePoint = (row: typeof usageRollup.$inferSelect, userName: string): UsagePoint => ({
  day: row.day,
  userId: row.userId,
  userName,
  botId: row.botId,
  model: row.model,
  input: row.input,
  cached: row.cached,
  output: row.output,
  runs: row.runs,
})
