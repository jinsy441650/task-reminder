import dayjs from 'dayjs'
import { RecurrenceRule } from '../../shared/types'

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

const startOfMinute = (d: dayjs.Dayjs) => d.second(0).millisecond(0)

const daysInMonth = (d: dayjs.Dayjs) => d.daysInMonth()

const toCandidate = (base: dayjs.Dayjs, hour: number, minute: number) =>
  startOfMinute(base.hour(hour).minute(minute))

const parseUntil = (untilDate?: string) => {
  if (!untilDate) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(untilDate)
  if (!m) return null
  const d = dayjs(`${m[1]}-${m[2]}-${m[3]}T23:59:59.999`)
  return d.isValid() ? d : null
}

const nextWeekly = (rule: Extract<RecurrenceRule, { type: 'weekly' }>, from: dayjs.Dayjs) => {
  const hour = clamp(rule.hour, 0, 23)
  const minute = clamp(rule.minute, 0, 59)
  const days = Array.from(new Set(rule.daysOfWeek.map((d) => clamp(d, 0, 6)))).sort((a, b) => a - b)
  if (days.length === 0) return null

  const intervalWeeks = clamp(rule.intervalWeeks || 1, 1, 260)
  const anchor = rule.startDate ? dayjs(rule.startDate) : null
  const anchorWeek = anchor?.isValid() ? anchor.startOf('week') : null
  const until = parseUntil(rule.untilDate)

  const startExact = from
  const start = startOfMinute(from)
  for (let addDays = 0; addDays <= 7 * 54; addDays += 1) {
    const candidateDate = start.add(addDays, 'day')
    const dow = candidateDate.day()
    if (!days.includes(dow)) continue
    const candidate = toCandidate(candidateDate, hour, minute)
    if (anchorWeek) {
      const weeks = candidate.startOf('week').diff(anchorWeek, 'week')
      if (weeks < 0) continue
      if (weeks % intervalWeeks !== 0) continue
    }

    if (until && candidate.isAfter(until)) return null

    if (!candidate.isBefore(startExact)) return candidate
  }
  return null
}

const nextMonthly = (rule: Extract<RecurrenceRule, { type: 'monthly' }>, from: dayjs.Dayjs) => {
  const hour = clamp(rule.hour, 0, 23)
  const minute = clamp(rule.minute, 0, 59)
  const day = clamp(rule.dayOfMonth, 1, 31)
  const onInvalidDay = rule.onInvalidDay || 'skip'
  const interval = clamp(rule.intervalMonths || 1, 1, 120)
  const anchor = rule.startDate ? dayjs(rule.startDate) : null
  const anchorMonth = anchor?.isValid() ? anchor.startOf('month') : null
  const until = parseUntil(rule.untilDate)

  const startExact = from
  const start = startOfMinute(from)
  for (let addMonths = 0; addMonths <= 12 * 20; addMonths += 1) {
    const monthBase = start.add(addMonths, 'month').date(1)

    if (anchorMonth) {
      const months = monthBase.startOf('month').diff(anchorMonth, 'month')
      if (months < 0) continue
      if (months % interval !== 0) continue
    } else if (interval !== 1) {
      if (addMonths % interval !== 0) continue
    }

    const dim = daysInMonth(monthBase)
    if (day > dim) {
      if (onInvalidDay === 'skip') continue
      const candidate = toCandidate(monthBase.date(dim), hour, minute)
      if (until && candidate.isAfter(until)) return null
      if (!candidate.isBefore(startExact)) return candidate
      continue
    }

    const candidate = toCandidate(monthBase.date(day), hour, minute)
    if (until && candidate.isAfter(until)) return null
    if (!candidate.isBefore(startExact)) return candidate
  }
  return null
}

export const computeNextOccurrence = (rule: RecurrenceRule, fromIso: string) => {
  const from = dayjs(fromIso)
  if (!from.isValid()) return null

  if (rule.type === 'weekly') {
    return nextWeekly(rule, from)?.toISOString() || null
  }

  if (rule.type === 'monthly') {
    return nextMonthly(rule, from)?.toISOString() || null
  }

  return null
}

export const normalizeNextTime = (rule: RecurrenceRule, startFromIso: string) => {
  const now = dayjs()
  const startFrom = dayjs(startFromIso)
  const base = startFrom.isValid() && startFrom.isAfter(now) ? startFrom : now
  return computeNextOccurrence(rule, base.toISOString())
}
