/** The timezone the app tells time in, whatever the computer's own is: what Bots take as now, routines, every time shown. */
export const TIMEZONE = 'Asia/Shanghai'

// toLocale*String builds a new Intl.DateTimeFormat on every call, slow enough to show when every message row asks for one
const CLOCK = new Intl.DateTimeFormat('zh-CN', {
  timeZone: TIMEZONE,
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
})
const HOUR = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, hour: 'numeric', hourCycle: 'h23' })
const ISO_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE })

/** 8:05 on TIMEZONE's clock. */
export const clockLabel = (at: number) => CLOCK.format(at)

/** 0–23: the hour on TIMEZONE's clock. */
export const clockHour = (at: number) => Number(HOUR.format(at))

/** Days since 1970-01-01 on TIMEZONE's calendar, so two moments compare by the date shown. */
export const calendarDay = (at: number) => Date.parse(ISO_DATE.format(at)) / 86_400_000
