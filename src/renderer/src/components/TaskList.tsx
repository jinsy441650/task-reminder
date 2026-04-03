import { List, Tag, Button, Popconfirm, Typography, Space, Tooltip } from 'antd'
import {
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons'
import { Task } from '../../../shared/types'
import dayjs from 'dayjs'
import clsx from 'clsx'
import { memo } from 'react'

const { Text } = Typography

interface TaskListProps {
  tasks: Task[]
  onToggleComplete: (task: Task) => void
  onDelete: (id: string) => void
  onEdit: (task: Task) => void
  focusedTaskId?: string | null
}

const TaskList: React.FC<TaskListProps> = ({
  tasks,
  onToggleComplete,
  onDelete,
  onEdit,
  focusedTaskId
}) => {
  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'red'
      case 'medium':
        return 'orange'
      case 'low':
        return 'green'
      default:
        return 'blue'
    }
  }

  const isOverdue = (task: Task) => {
    return !task.isCompleted && dayjs(task.reminderTime).isBefore(dayjs())
  }

  return (
    <List
      className="task-list card-surface"
      itemLayout="horizontal"
      dataSource={tasks}
      renderItem={(task) => (
        <List.Item
          data-task-id={task.id}
          actions={[
            <Tooltip title="编辑">
              <Button
                type="text"
                icon={<EditOutlined />}
                onClick={() => onEdit(task)}
                disabled={task.isCompleted}
              />
            </Tooltip>,
            <Popconfirm
              title="确认删除"
              description="确定要删除这个任务吗？"
              onConfirm={() => onDelete(task.id)}
              okText="是"
              cancelText="否"
            >
              <Button type="text" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          ]}
          className={clsx('transition-all duration-300 hover:bg-gray-50 px-4 rounded-lg mb-2', {
            'bg-gray-50 opacity-60': task.isCompleted,
            'border-l-4 border-red-500': isOverdue(task) && !task.isCompleted,
            'ring-2 ring-amber-400 bg-amber-50': focusedTaskId === task.id
          })}
        >
          <List.Item.Meta
            avatar={
              <Button
                type={task.isCompleted ? 'primary' : 'default'}
                shape="circle"
                icon={<CheckCircleOutlined />}
                onClick={() => onToggleComplete(task)}
                className={clsx({ '!bg-green-500 !border-green-500': task.isCompleted })}
              />
            }
            title={
              <Space>
                <Text delete={task.isCompleted} strong={!task.isCompleted} className="text-lg">
                  {task.title}
                </Text>
                <Tag color={getPriorityColor(task.priority)}>
                  {task.priority === 'high' ? '高' : task.priority === 'medium' ? '中' : '低'}
                </Tag>
                {task.category && <Tag color="blue">{task.category}</Tag>}
                {task.recurrence?.type === 'weekly' && <Tag color="purple">每周</Tag>}
                {task.recurrence?.type === 'monthly' && <Tag color="purple">每月</Tag>}
                {isOverdue(task) && (
                  <Tag color="error" icon={<ExclamationCircleOutlined />}>
                    已过期
                  </Tag>
                )}
              </Space>
            }
            description={
              <div className="flex flex-col gap-1">
                {task.description && <Text type="secondary">{task.description}</Text>}
                <Space size="small" className="text-xs text-gray-500">
                  <ClockCircleOutlined />
                  <span>提醒时间: {dayjs(task.reminderTime).format('YYYY-MM-DD HH:mm')}</span>
                </Space>
              </div>
            }
          />
        </List.Item>
      )}
    />
  )
}

export default memo(TaskList)
