/** 自愿用量上报（默认关）：一天一次，只发按天/bot/模型的汇总，明细不出本机。 */

export interface UsageRow {
  day: string
  botId?: string
  model: string
  input: number
  cached: number
  output: number
  runs: number
}

const USAGE_REPORT_MS = 24 * 3_600_000

export function createUsageReporter(options: { rows: () => UsageRow[]; send: (rows: UsageRow[]) => Promise<void> }) {
  let timer: ReturnType<typeof setInterval> | null = null
  const report = async () => {
    const rows = options.rows()
    if (!rows.length) return
    try {
      await options.send(rows)
    } catch {
      /* 上报失败下次再试 */
    }
  }
  const stop = () => {
    if (timer) clearInterval(timer)
    timer = null
  }
  return {
    start: () => {
      stop()
      timer = setInterval(() => void report(), USAGE_REPORT_MS)
      void report()
    },
    stop,
  }
}
