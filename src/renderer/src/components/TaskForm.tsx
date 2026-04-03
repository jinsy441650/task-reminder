import { Modal, Form, Input, DatePicker, Select, Radio, Checkbox, TimePicker, InputNumber } from 'antd'
import { CreateTaskDTO, Task, Sound, RecurrenceRule } from '../../../shared/types'
import dayjs from 'dayjs'
import { useEffect } from 'react'

interface TaskFormProps {
  visible: boolean
  onCancel: () => void
  onOk: (values: CreateTaskDTO) => void
  initialValues?: Task | null
  initialDate?: dayjs.Dayjs | null
  defaultCategory?: string
  sounds: Sound[]
  categories: string[]
}

const TaskForm: React.FC<TaskFormProps> = ({
  visible,
  onCancel,
  onOk,
  initialValues,
  initialDate,
  defaultCategory,
  sounds,
  categories
}) => {
  const [form] = Form.useForm()

  useEffect(() => {
    if (visible) {
      if (initialValues) {
        const recurrenceType = initialValues.recurrence?.type || 'none'
        const baseTime = dayjs(initialValues.reminderTime)
        const recurHour = initialValues.recurrence ? initialValues.recurrence.hour : baseTime.hour()
        const recurMinute = initialValues.recurrence ? initialValues.recurrence.minute : baseTime.minute()

        const weeklyDays =
          initialValues.recurrence?.type === 'weekly'
            ? initialValues.recurrence.daysOfWeek
            : [baseTime.day()]
        const monthlyDay =
          initialValues.recurrence?.type === 'monthly'
            ? initialValues.recurrence.dayOfMonth
            : baseTime.date()

        const intervalWeeks =
          initialValues.recurrence?.type === 'weekly'
            ? initialValues.recurrence.intervalWeeks || 1
            : 1
        const intervalMonths =
          initialValues.recurrence?.type === 'monthly'
            ? initialValues.recurrence.intervalMonths || 1
            : 1
        const untilDate = initialValues.recurrence?.untilDate

        form.setFieldsValue({
          ...initialValues,
          reminderTime: dayjs(initialValues.reminderTime),
          category: initialValues.category || defaultCategory,
          recurrenceType,
          weeklyDays,
          monthlyDay,
          intervalWeeks,
          intervalMonths,
          untilDate: untilDate ? dayjs(untilDate, 'YYYY-MM-DD') : undefined,
          recurrenceTime: baseTime.hour(recurHour).minute(recurMinute).second(0)
        })
      } else {
        form.resetFields()
        // Default time logic:
        // If initialDate is provided, use it (e.g. 9:00 AM on that day)
        // Otherwise use current time + 1 hour
        const defaultTime = initialDate
          ? initialDate.hour(9).minute(0).second(0)
          : dayjs().add(1, 'hour')

        form.setFieldsValue({
          priority: 'medium',
          reminderTime: defaultTime,
          category: defaultCategory || categories[0],
          soundId: undefined,
          recurrenceType: 'none',
          weeklyDays: [defaultTime.day()],
          monthlyDay: defaultTime.date(),
          intervalWeeks: 1,
          intervalMonths: 1,
          untilDate: undefined,
          recurrenceTime: defaultTime.second(0)
        })
      }
    }
  }, [visible, initialValues, initialDate, defaultCategory, categories, form])

  const handleOk = () => {
    form.validateFields().then((values) => {
      const reminderTime = values.reminderTime as dayjs.Dayjs
      const recurrenceType = values.recurrenceType as 'none' | 'weekly' | 'monthly'
      const recurrenceTime = (values.recurrenceTime as dayjs.Dayjs | undefined) || reminderTime
      const untilDate = values.untilDate ? (values.untilDate as dayjs.Dayjs).format('YYYY-MM-DD') : undefined

      let recurrence: RecurrenceRule | undefined
      if (recurrenceType === 'weekly') {
        const days = (values.weeklyDays as number[] | undefined) || []
        const intervalWeeks = Number(values.intervalWeeks) || 1
        recurrence = {
          type: 'weekly',
          daysOfWeek: days,
          hour: recurrenceTime.hour(),
          minute: recurrenceTime.minute(),
          intervalWeeks,
          startDate: initialValues?.recurrence?.startDate || reminderTime.toISOString(),
          untilDate
        }
      }

      if (recurrenceType === 'monthly') {
        const dayOfMonth = Number(values.monthlyDay)
        const intervalMonths = Number(values.intervalMonths) || 1
        recurrence = {
          type: 'monthly',
          dayOfMonth,
          hour: recurrenceTime.hour(),
          minute: recurrenceTime.minute(),
          intervalMonths,
          onInvalidDay: 'lastDay',
          startDate: initialValues?.recurrence?.startDate || reminderTime.toISOString(),
          untilDate
        }
      }

      const {
        recurrenceType: _rt,
        weeklyDays: _wd,
        monthlyDay: _md,
        recurrenceTime: _time,
        intervalWeeks: _iw,
        intervalMonths: _im,
        untilDate: _ud,
        ...rest
      } = values

      const taskData: CreateTaskDTO = {
        ...rest,
        reminderTime: reminderTime.toISOString(),
        recurrence
      }
      onOk(taskData)
    })
  }

  return (
    <Modal
      title={<div className="modal-title">{initialValues ? '编辑任务' : '新建任务'}</div>}
      open={visible}
      onOk={handleOk}
      onCancel={onCancel}
      okText="确定"
      cancelText="取消"
      className="app-shell"
    >
      <Form form={form} layout="vertical" className="settings-form">
        <Form.Item
          name="title"
          label="任务标题"
          rules={[{ required: true, message: '请输入任务标题' }]}
        >
          <Input placeholder="例如：完成周报" />
        </Form.Item>

        <Form.Item name="description" label="详细描述">
          <Input.TextArea rows={3} placeholder="任务的详细说明..." />
        </Form.Item>

        <Form.Item
          name="reminderTime"
          label={
            <span>
              提醒时间
              <span className="text-xs text-gray-500 ml-2">（首次/起始）</span>
            </span>
          }
          rules={[{ required: true, message: '请选择提醒时间' }]}
        >
          <DatePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: '100%' }} />
        </Form.Item>

        <Form.Item name="recurrenceType" label="重复">
          <Radio.Group>
            <Radio.Button value="none">不重复</Radio.Button>
            <Radio.Button value="weekly">每周</Radio.Button>
            <Radio.Button value="monthly">每月</Radio.Button>
          </Radio.Group>
        </Form.Item>

        <Form.Item shouldUpdate={(prev, cur) => prev.recurrenceType !== cur.recurrenceType}>
          {({ getFieldValue }) => {
            const t = getFieldValue('recurrenceType') as string
            if (t !== 'weekly') return null
            return (
              <div className="flex flex-col gap-3">
                <Form.Item
                  name="weeklyDays"
                  label="每周星期"
                  rules={[{ required: true, message: '请选择星期' }]}
                >
                  <Checkbox.Group
                    options={[
                      { label: '日', value: 0 },
                      { label: '一', value: 1 },
                      { label: '二', value: 2 },
                      { label: '三', value: 3 },
                      { label: '四', value: 4 },
                      { label: '五', value: 5 },
                      { label: '六', value: 6 }
                    ]}
                  />
                </Form.Item>
                <Form.Item name="intervalWeeks" label="每隔几周">
                  <InputNumber min={1} max={52} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="recurrenceTime" label="时间">
                  <TimePicker format="HH:mm" minuteStep={1} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="untilDate" label="截止日期（可选）">
                  <DatePicker format="YYYY-MM-DD" style={{ width: '100%' }} />
                </Form.Item>
              </div>
            )
          }}
        </Form.Item>

        <Form.Item shouldUpdate={(prev, cur) => prev.recurrenceType !== cur.recurrenceType}>
          {({ getFieldValue }) => {
            const t = getFieldValue('recurrenceType') as string
            if (t !== 'monthly') return null
            return (
              <div className="flex flex-col gap-3">
                <Form.Item name="monthlyDay" label="每月几号" rules={[{ required: true, message: '请输入日期' }]}>
                  <InputNumber min={1} max={31} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="intervalMonths" label="每隔几个月">
                  <InputNumber min={1} max={24} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="recurrenceTime" label="时间">
                  <TimePicker format="HH:mm" minuteStep={1} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="untilDate" label="截止日期（可选）">
                  <DatePicker format="YYYY-MM-DD" style={{ width: '100%' }} />
                </Form.Item>
              </div>
            )
          }}
        </Form.Item>

        <Form.Item name="priority" label="优先级">
          <Radio.Group>
            <Radio.Button value="low">低</Radio.Button>
            <Radio.Button value="medium">中</Radio.Button>
            <Radio.Button value="high">高</Radio.Button>
          </Radio.Group>
        </Form.Item>

        <Form.Item name="category" label="分类" rules={[{ required: true, message: '请选择分类' }]}>
          <Select
            style={{ width: '100%' }}
            placeholder="选择分类"
            options={categories.map((c) => ({ value: c, label: c }))}
          />
        </Form.Item>

        <Form.Item name="soundId" label="铃声">
          <Select
            style={{ width: '100%' }}
            placeholder="选择铃声（可选）"
            allowClear
            options={sounds.map((s) => ({ value: s.id, label: s.name }))}
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}

export default TaskForm
