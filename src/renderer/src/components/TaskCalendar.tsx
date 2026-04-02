import { Calendar, Tooltip, Button, Empty, Popconfirm } from 'antd'
import type { Dayjs } from 'dayjs'
import { Task, Diary } from '../../../shared/types'
import dayjs from 'dayjs'
import {
  BookOutlined,
  PlusOutlined,
  LeftOutlined,
  RightOutlined,
  CheckCircleTwoTone,
  ClockCircleOutlined,
  EditOutlined,
  DeleteOutlined,
  UnorderedListOutlined
} from '@ant-design/icons'
import { isValidElement, useMemo, useState } from 'react'
import clsx from 'clsx'

interface TaskCalendarProps {
  tasks: Task[]
  diaries?: Diary[]
  onSelectDate: (date: Dayjs) => void
  onEditTask: (task: Task) => void
  onDeleteTask: (id: string) => void
  onOpenDiary?: (date: Dayjs) => void
  onCreateTask?: (date: Dayjs) => void
}

const TaskCalendar: React.FC<TaskCalendarProps> = ({
  tasks,
  diaries = [],
  onSelectDate,
  onEditTask,
  onDeleteTask,
  onOpenDiary,
  onCreateTask
}) => {
  const [selectedDate, setSelectedDate] = useState<Dayjs>(() => dayjs())

  const getDateKey = (value: Dayjs) => value.format('YYYY-MM-DD')

  const tasksByDate = useMemo(() => {
    const result = new Map<string, Task[]>()
    tasks.forEach((task) => {
      const key = getDateKey(dayjs(task.reminderTime))
      const list = result.get(key) || []
      list.push(task)
      result.set(key, list)
    })
    result.forEach((list) => {
      list.sort((a, b) => {
        if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1
        return dayjs(a.reminderTime).valueOf() - dayjs(b.reminderTime).valueOf()
      })
    })
    return result
  }, [tasks])

  const diaryDateSet = useMemo(() => {
    return new Set(diaries.map((d) => d.date))
  }, [diaries])

  const getTasksForDate = (value: Dayjs) => tasksByDate.get(getDateKey(value)) || []
  const hasDiaryForDate = (value: Dayjs) => diaryDateSet.has(getDateKey(value))

  const selectedTasks = getTasksForDate(selectedDate)
  const selectedDayHasDiary = hasDiaryForDate(selectedDate)
  const monthTaskCount = useMemo(
    () => tasks.filter((task) => dayjs(task.reminderTime).isSame(selectedDate, 'month')).length,
    [tasks, selectedDate]
  )
  const monthDiaryCount = useMemo(
    () => diaries.filter((diary) => dayjs(diary.date).isSame(selectedDate, 'month')).length,
    [diaries, selectedDate]
  )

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
    <div className="calendar-card h-full flex flex-col p-4 rounded-2xl border shadow-lg bg-white/65 gap-3 overflow-hidden">
      <div className="calendar-main">
        <Calendar
          className="custom-calendar"
          fullscreen={false}
          value={selectedDate}
          headerRender={({ value, onChange }) => {
            const title = value.format('YYYY 年 M 月')
            return (
              <div className="calendar-toolbar">
                <div className="calendar-toolbar-title-wrap">
                  <div className="calendar-toolbar-title">{title}</div>
                  <div className="calendar-toolbar-subtitle">
                    本月 {monthTaskCount} 个任务 · {monthDiaryCount} 篇日记
                  </div>
                </div>
                <div className="calendar-toolbar-actions">
                  <Button
                    size="small"
                    icon={<LeftOutlined />}
                    onClick={() => onChange(value.subtract(1, 'month'))}
                  />
                  <Button size="small" onClick={() => onChange(dayjs())}>
                    今天
                  </Button>
                  <Button
                    size="small"
                    icon={<RightOutlined />}
                    onClick={() => onChange(value.add(1, 'month'))}
                  />
                </div>
              </div>
            )
          }}
          fullCellRender={(value, info) => {
            if (info.type !== 'date') return info.originNode

            const dailyTasks = getTasksForDate(value)
            const hasDiary = hasDiaryForDate(value)
            const isToday = value.isSame(dayjs(), 'day')
            const isSelected = value.isSame(selectedDate, 'day')
            const originClassName = isValidElement<{ className?: string }>(info.originNode)
              ? info.originNode.props.className
              : undefined
            const isInView = originClassName ? originClassName.includes('in-view') : true

            const pendingTaskCount = dailyTasks.filter((task) => !task.isCompleted).length

            return (
              <div
                className={clsx(
                  'calendar-day-cell h-full w-full rounded-xl p-2 transition-colors flex flex-col',
                  isSelected ? 'bg-blue-500/15 ring-1 ring-blue-500/30' : 'hover:bg-white/60',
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

                  <div className="flex items-center gap-1">
                    {dailyTasks.length > 0 && (
                      <div className="calendar-day-count">{dailyTasks.length}</div>
                    )}
                    {hasDiary && (
                      <div
                        className="h-7 w-7 rounded-lg flex items-center justify-center text-blue-600 hover:bg-blue-500/10 cursor-pointer"
                        onClick={(e) => {
                          e.stopPropagation()
                          if (onOpenDiary) onOpenDiary(value)
                        }}
                      >
                        <Tooltip title="查看日记">
                          <BookOutlined />
                        </Tooltip>
                      </div>
                    )}
                  </div>
                </div>

                <div className="calendar-day-summary mt-auto">
                  {dailyTasks.length > 0 && (
                    <div className="calendar-day-chip">
                      <UnorderedListOutlined />
                      <span>{dailyTasks.length} 项</span>
                    </div>
                  )}
                  {pendingTaskCount > 0 && (
                    <div className="calendar-day-chip is-pending">
                      <span>{pendingTaskCount} 未完成</span>
                    </div>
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
      <div className="calendar-agenda">
        <div className="calendar-agenda-header">
          <div>
            <div className="calendar-agenda-title">{selectedDate.format('M 月 D 日 dddd')}</div>
            <div className="calendar-agenda-subtitle">
              {selectedTasks.length > 0 ? `共 ${selectedTasks.length} 个任务` : '当天暂无任务'}
            </div>
          </div>
          <div className="calendar-agenda-actions">
            <Button
              icon={<BookOutlined />}
              onClick={() => {
                if (onOpenDiary) onOpenDiary(selectedDate)
              }}
            >
              {selectedDayHasDiary ? '查看日记' : '写日记'}
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                if (onCreateTask) onCreateTask(selectedDate)
                else onSelectDate(selectedDate)
              }}
            >
              新建任务
            </Button>
          </div>
        </div>
        <div className="calendar-agenda-list custom-scrollbar">
          {selectedTasks.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="这一天很清爽" />
          ) : (
            selectedTasks.map((task) => (
              <div
                key={task.id}
                className={clsx('calendar-agenda-item', { 'opacity-60': task.isCompleted })}
                onClick={() => onEditTask(task)}
              >
                <div className="calendar-agenda-item-top">
                  <div className="calendar-agenda-item-title-wrap">
                    <span className={clsx('calendar-agenda-dot', getDotClassName(task))} />
                    <span className={clsx('calendar-agenda-item-title', { 'line-through': task.isCompleted })}>
                      {task.title}
                    </span>
                  </div>
                  <div className="calendar-agenda-item-actions">
                    {task.isCompleted ? (
                      <CheckCircleTwoTone twoToneColor="#22c55e" />
                    ) : (
                      <span className="calendar-agenda-priority">
                        {task.priority === 'high' ? '高优先级' : task.priority === 'medium' ? '中优先级' : '低优先级'}
                      </span>
                    )}
                    <Button
                      type="text"
                      size="small"
                      icon={<EditOutlined />}
                      onClick={(e) => {
                        e.stopPropagation()
                        onEditTask(task)
                      }}
                    />
                    <Popconfirm
                      title="确认删除任务？"
                      description={task.title}
                      okText="删除"
                      cancelText="取消"
                      onConfirm={(e) => {
                        e?.stopPropagation()
                        onDeleteTask(task.id)
                      }}
                    >
                      <Button
                        type="text"
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        onClick={(e) => e.stopPropagation()}
                      />
                    </Popconfirm>
                  </div>
                </div>
                <div className="calendar-agenda-item-meta">
                  <ClockCircleOutlined />
                  <span>{dayjs(task.reminderTime).format('HH:mm')}</span>
                  {task.category && <span>· {task.category}</span>}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export default TaskCalendar
