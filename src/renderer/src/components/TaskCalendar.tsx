import { Calendar, Tooltip } from 'antd'
import type { Dayjs } from 'dayjs'
import { Task, Diary } from '../../../shared/types'
import dayjs from 'dayjs'
import { BookOutlined } from '@ant-design/icons'
import { useState } from 'react'
import clsx from 'clsx'

interface TaskCalendarProps {
  tasks: Task[]
  diaries?: Diary[]
  onSelectDate: (date: Dayjs) => void
  onEditTask: (task: Task) => void
  onOpenDiary?: (date: Dayjs) => void
}

const TaskCalendar: React.FC<TaskCalendarProps> = ({
  tasks,
  diaries = [],
  onSelectDate,
  onEditTask,
  onOpenDiary
}) => {
  const [selectedDate, setSelectedDate] = useState<Dayjs>(() => dayjs())

  const getTasksForDate = (value: Dayjs) => {
    return tasks.filter((task) => dayjs(task.reminderTime).isSame(value, 'day'))
  }

  const hasDiaryForDate = (value: Dayjs) => {
    return diaries.some((diary) => diary.date === value.format('YYYY-MM-DD'))
  }

  const getDotClassName = (task: Task) => {
    if (task.isCompleted) return 'bg-slate-300'
    switch (task.priority) {
      case 'high':
        return 'bg-rose-500'
      case 'medium':
        return 'bg-amber-500'
      case 'low':
        return 'bg-emerald-500'
      default:
        return 'bg-slate-400'
    }
  }

  return (
    <div className="calendar-card h-full flex flex-col p-4 rounded-2xl border shadow-lg bg-white/65">
      <Calendar
        className="custom-calendar"
        fullscreen={false}
        value={selectedDate}
        fullCellRender={(value, info) => {
          if (info.type !== 'date') return info.originNode

          const dailyTasks = getTasksForDate(value)
          const hasDiary = hasDiaryForDate(value)
          const isToday = value.isSame(dayjs(), 'day')
          const isSelected = value.isSame(selectedDate, 'day')
          const originClassName = (info.originNode as any).props?.className as string | undefined
          const isInView = originClassName ? originClassName.includes('in-view') : true

          const displayTasks = dailyTasks.slice(0, 2)
          const remainingCount = Math.max(0, dailyTasks.length - displayTasks.length)

          return (
            <div
              className={clsx(
                'h-full w-full rounded-xl p-2 transition-colors',
                isSelected ? 'bg-blue-500/15 ring-1 ring-blue-500/30' : 'hover:bg-white/50',
                isInView ? 'opacity-100' : 'opacity-60'
              )}
            >
              <div className="flex items-start justify-between">
                <div
                  className={clsx(
                    'w-7 h-7 rounded-lg flex items-center justify-center text-xs font-semibold select-none',
                    isSelected
                      ? 'bg-blue-600 text-white'
                      : isToday
                        ? 'bg-blue-100 text-blue-700'
                        : ''
                  )}
                  style={
                    isSelected || isToday
                      ? undefined
                      : ({ color: 'var(--text-color)' } as React.CSSProperties)
                  }
                >
                  {value.date()}
                </div>

                {hasDiary && (
                  <div
                    className="h-7 w-7 rounded-lg flex items-center justify-center text-blue-600 hover:bg-blue-500/10 cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (onOpenDiary) onOpenDiary(value)
                    }}
                  >
                    <Tooltip title="点击查看/编辑日记">
                      <BookOutlined />
                    </Tooltip>
                  </div>
                )}
              </div>

              <div className="mt-2 space-y-1">
                {displayTasks.map((task) => (
                  <Tooltip
                    key={task.id}
                    title={`${task.title} (${dayjs(task.reminderTime).format('HH:mm')})`}
                  >
                    <div
                      className={clsx(
                        'flex items-center gap-2 rounded-md px-1.5 py-1 cursor-pointer',
                        task.isCompleted ? 'opacity-60' : 'hover:bg-black/5'
                      )}
                      onClick={(e) => {
                        e.stopPropagation()
                        onEditTask(task)
                      }}
                    >
                      <span
                        className={clsx(
                          'w-2 h-2 rounded-full flex-shrink-0',
                          getDotClassName(task)
                        )}
                      />
                      <span
                        className={clsx(
                          'text-[11px] leading-4 truncate',
                          task.isCompleted ? 'line-through' : ''
                        )}
                        style={{ color: 'var(--text-color)' } as React.CSSProperties}
                      >
                        {task.title}
                      </span>
                      <span className="text-[10px] text-slate-500 flex-shrink-0">
                        {dayjs(task.reminderTime).format('HH:mm')}
                      </span>
                    </div>
                  </Tooltip>
                ))}

                {remainingCount > 0 && (
                  <div className="text-[11px] text-slate-500 px-1.5">+{remainingCount} 个任务</div>
                )}

                {dailyTasks.length === 0 && hasDiary && (
                  <div className="text-[11px] text-slate-500 px-1.5">已写日记</div>
                )}
              </div>
            </div>
          )
        }}
        onSelect={(date, { source }) => {
          if (source === 'date') {
            setSelectedDate(date)
            onSelectDate(date)
          }
        }}
        onPanelChange={(date) => setSelectedDate(date)}
      />
    </div>
  )
}

export default TaskCalendar
