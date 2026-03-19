import { Notification } from 'electron'
import { Task } from '../../shared/types'
import { dbService } from './db'
import dayjs from 'dayjs'
import { computeNextOccurrence } from './recurrence'

class NotificationService {
  private interval: NodeJS.Timeout | null = null
  private remindedKeys: Set<string> = new Set()
  private readonly checkIntervalMs = 1000
  private readonly graceMinutes = 10
  private reminderHandler: ((task: Task) => void) | null = null
  private checking = false

  setReminderHandler(handler: (task: Task) => void) {
    this.reminderHandler = handler
  }

  triggerCheck() {
    void this.checkReminders()
  }

  startScheduler() {
    if (this.interval) return

    this.triggerCheck()

    this.interval = setInterval(() => {
      this.triggerCheck()
    }, this.checkIntervalMs)
  }

  stopScheduler() {
    if (this.interval) {
      clearInterval(this.interval)
      this.interval = null
    }
  }

  private async checkReminders() {
    if (this.checking) return
    this.checking = true
    try {
      const settings = dbService.getSettings()
      if (settings.notificationEnabled === false) return

      const tasks = dbService.getTasks()
      const now = dayjs()

      const currentKeys = new Set(
        tasks
          .filter((t) => Boolean(t.reminderTime))
          .map((t) => `${t.id}:${t.reminderTime}`)
      )
      this.remindedKeys.forEach((key) => {
        if (!currentKeys.has(key)) this.remindedKeys.delete(key)
      })

      for (const task of tasks) {
        if (task.isCompleted) continue

      const reminderTime = dayjs(task.reminderTime)

      if (!reminderTime.isValid()) continue

      const key = `${task.id}:${task.reminderTime}`

      if (this.remindedKeys.has(key)) continue

      const isDueOrPast = !now.isBefore(reminderTime)
      if (!isDueOrPast) continue

      const minutesLate = now.diff(reminderTime, 'minute', true)
      if (minutesLate > this.graceMinutes) continue

      if (this.reminderHandler) this.reminderHandler(task)
      else this.showNotification(task)

      this.remindedKeys.add(key)

        if (task.recurrence) {
          const from = reminderTime.add(1, 'second').toISOString()
          const next = computeNextOccurrence(task.recurrence, from)
          if (next) {
            await dbService.updateTask(task.id, { reminderTime: next })
          }
        }
      }
    } finally {
      this.checking = false
    }
  }

  showNotification(task: Task, options?: { silent?: boolean }) {
    if (!Notification.isSupported()) {
      console.warn('Notifications not supported on this system')
      return
    }

    console.info('[reminder] notify', { id: task.id, time: task.reminderTime, title: task.title })

    const notification = new Notification({
      title: '任务提醒',
      body: `${task.title}\n${task.description || ''}`,
      silent: options?.silent ?? false
    })

    notification.show()

    notification.on('click', () => {
      // Focus the window (handled by main process usually, but here we just show)
      // We could emit an event to focus window
    })
  }
}

export const notificationService = new NotificationService()
