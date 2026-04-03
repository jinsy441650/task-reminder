import {
  Layout,
  Button,
  Tabs,
  Empty,
  Skeleton,
  message,
  Modal,
  Switch,
  Form,
  ColorPicker,
  Segmented,
  Slider,
  Upload,
  Input,
  notification
} from 'antd'
import {
  PlusOutlined,
  MinusOutlined,
  UnorderedListOutlined,
  CheckSquareOutlined,
  CalendarOutlined,
  BookOutlined,
  SettingOutlined,
  ExpandAltOutlined,
  UploadOutlined,
  DeleteOutlined,
  LockOutlined,
  UnlockOutlined
} from '@ant-design/icons'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Task, CreateTaskDTO, Diary, Settings, Sound, Category } from '../../shared/types'
import TaskList from './components/TaskList'
import TaskForm from './components/TaskForm'
import TaskCalendar from './components/TaskCalendar'
import PasswordModal from './components/PasswordModal'
import DiaryEditor from './components/DiaryEditor'
import dayjs from 'dayjs'
import clsx from 'clsx'

const { Content } = Layout

function App(): React.JSX.Element {
  const [tasks, setTasks] = useState<Task[]>([])
  const [diaries, setDiaries] = useState<Diary[]>([])
  const [sounds, setSounds] = useState<Sound[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [newCategoryName, setNewCategoryName] = useState('')
  const [settings, setSettings] = useState<Settings>({
    notificationEnabled: true,
    autoStart: false,
    theme: 'system',
    textColor: '#111827',
    isPinned: false,
    darkMode: false,
    backgroundColor: '',
    backgroundOpacity: 0.94,
    backgroundImage: '',
    isLocked: false
  })
  const [activeCategory, setActiveCategory] = useState<string>('生活')

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [activeTab, setActiveTab] = useState('todo')
  const [initialDate, setInitialDate] = useState<dayjs.Dayjs | null>(null)
  const [isWindowMaximized, setIsWindowMaximized] = useState(false)
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null)
  const [isBootLoading, setIsBootLoading] = useState(true)

  // Diary states
  const [isPasswordModalVisible, setIsPasswordModalVisible] = useState(false)
  const [currentPassword, setCurrentPassword] = useState<string | null>(null)
  const [isDiaryEditorVisible, setIsDiaryEditorVisible] = useState(false)
  const [editingDiaryDate, setEditingDiaryDate] = useState<dayjs.Dayjs | null>(null)
  const [editingDiaryCategory, setEditingDiaryCategory] = useState<string>('生活')
  const [currentDiaryData, setCurrentDiaryData] = useState<Diary | undefined>(undefined)

  const reminderAudioRef = useRef<HTMLAudioElement | null>(null)
  const reminderAudioContextRef = useRef<AudioContext | null>(null)
  const soundBufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map())
  const currentSoundSourceRef = useRef<AudioBufferSourceNode | null>(null)

  const getAudioContext = async () => {
    const AudioContextCtor = (window.AudioContext || (window as any).webkitAudioContext) as
      | typeof AudioContext
      | undefined
    if (!AudioContextCtor) return null

    if (!reminderAudioContextRef.current) {
      reminderAudioContextRef.current = new AudioContextCtor()
    }

    const ctx = reminderAudioContextRef.current
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume()
      } catch {
        return null
      }
    }
    return ctx
  }

  const playBuiltinSound = async (id: string) => {
    const ctx = await getAudioContext()
    if (!ctx) return

    const now = ctx.currentTime
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, now)
    gain.connect(ctx.destination)

    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.connect(gain)

    const duration = 3
    const end = now + duration

    const setBeep = (start: number, length: number, freq: number) => {
      osc.frequency.setValueAtTime(freq, start)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.3, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.03, length - 0.03))
      gain.gain.setValueAtTime(0.0001, start + length)
    }

    if (id === 'builtin:1') {
      setBeep(now, duration, 440)
    } else if (id === 'builtin:2') {
      setBeep(now, duration, 660)
    } else if (id === 'builtin:3') {
      setBeep(now, duration, 880)
    } else if (id === 'builtin:4') {
      setBeep(now, 1.5, 523.25)
      setBeep(now + 1.5, 1.5, 659.25)
    } else {
      setBeep(now, 0.35, 784)
      setBeep(now + 0.6, 0.35, 784)
      setBeep(now + 1.2, 0.35, 784)
      setBeep(now + 1.8, 0.35, 784)
      setBeep(now + 2.4, 0.35, 784)
    }

    osc.start(now)
    osc.stop(end)
    osc.onended = () => {
      try {
        osc.disconnect()
        gain.disconnect()
      } catch {
        // ignore
      }
    }
  }

  const playImportedSound = async (soundId: string) => {
    const ctx = await getAudioContext()
    if (!ctx) return

    if (currentSoundSourceRef.current) {
      try {
        currentSoundSourceRef.current.stop()
      } catch {
        // ignore
      }
      currentSoundSourceRef.current = null
    }

    let buffer = soundBufferCacheRef.current.get(soundId)
    if (!buffer) {
      const data = await window.api.readSound(soundId)
      if (!data) return

      const bytes = Uint8Array.from(atob(data.dataBase64), (c) => c.charCodeAt(0))
      const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
      try {
        buffer = await ctx.decodeAudioData(arrayBuffer)
        soundBufferCacheRef.current.set(soundId, buffer)
      } catch {
        return
      }
    }

    const source = ctx.createBufferSource()
    source.buffer = buffer

    const gain = ctx.createGain()
    gain.gain.value = 1
    source.connect(gain)
    gain.connect(ctx.destination)

    currentSoundSourceRef.current = source
    source.onended = () => {
      if (currentSoundSourceRef.current === source) {
        currentSoundSourceRef.current = null
      }
      try {
        source.disconnect()
        gain.disconnect()
      } catch {
        // ignore
      }
    }

    try {
      source.start(0)
    } catch {
      // ignore
    }
  }

  const loadData = useCallback(async () => {
    try {
      const [tasksRes, settingsRes, categoriesRes] = await Promise.allSettled([
        window.api.getTasks(),
        window.api.getSettings(),
        window.api.getCategories()
      ])

      if (tasksRes.status === 'fulfilled') {
        const sortedTasks = tasksRes.value.sort((a, b) => {
          if (a.isCompleted === b.isCompleted) {
            return dayjs(a.reminderTime).valueOf() - dayjs(b.reminderTime).valueOf()
          }
          return a.isCompleted ? 1 : -1
        })
        setTasks(sortedTasks)
      } else {
        message.error('加载任务失败')
      }

      const baseSettings: Settings = {
        notificationEnabled: true,
        autoStart: false,
        theme: 'system',
        textColor: '#111827',
        isPinned: false,
        darkMode: false,
        backgroundColor: '',
        backgroundOpacity: 0.94,
        backgroundImage: '',
        isLocked: false
      }
      if (settingsRes.status === 'fulfilled') {
        const mergedSettings: Settings = { ...baseSettings, ...settingsRes.value }
        setSettings(mergedSettings)
      } else {
        message.warning('加载设置失败，已使用默认设置')
        setSettings(baseSettings)
      }

      if (categoriesRes.status === 'fulfilled') {
        const userCategories = categoriesRes.value
        const nextCategories = userCategories.length > 0 ? userCategories : []
        setCategories(nextCategories)
        setActiveCategory((prev) =>
          nextCategories.length > 0 && !nextCategories.some((c) => c.name === prev)
            ? nextCategories[0].name
            : prev
        )
      } else {
        message.warning('加载分类失败')
      }
    } catch (error) {
      console.error('Failed to load data:', error)
    } finally {
      setIsBootLoading(false)
    }
  }, [])

  const loadDiaries = async (pwd: string) => {
    try {
      const res = await window.api.getDiaries(pwd)
      if (res.success && res.data) {
        setDiaries(res.data)
      }
    } catch (error) {
      console.error('Failed to load diaries:', error)
    }
  }

  useEffect(() => {
    void loadData()
  }, [loadData])

  const prefetchSounds = useCallback(async () => {
    try {
      const userSounds = await window.api.getSounds()
      setSounds(userSounds)
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    const idle = (window as any).requestIdleCallback as
      | ((cb: () => void, opts?: { timeout?: number }) => number)
      | undefined
    if (idle) {
      const id = idle(() => {
        if (sounds.length === 0) void prefetchSounds()
      })
      return () => {
        if ((window as any).cancelIdleCallback) (window as any).cancelIdleCallback(id)
      }
    } else {
      const t = setTimeout(() => {
        if (sounds.length === 0) void prefetchSounds()
      }, 600)
      return () => clearTimeout(t)
    }
  }, [prefetchSounds, sounds.length])

  useEffect(() => {
    if (isSettingsOpen && sounds.length === 0) {
      void prefetchSounds()
    }
  }, [isSettingsOpen, sounds.length, prefetchSounds])

  const sortTasksForView = useCallback((list: Task[]): Task[] => {
    return [...list].sort((a, b) => {
      if (a.isCompleted === b.isCompleted) {
        return dayjs(a.reminderTime).valueOf() - dayjs(b.reminderTime).valueOf()
      }
      return a.isCompleted ? 1 : -1
    })
  }, [])

  useEffect(() => {
    const unlock = async () => {
      const AudioContextCtor = (window.AudioContext || (window as any).webkitAudioContext) as
        | typeof AudioContext
        | undefined
      if (AudioContextCtor) {
        if (!reminderAudioContextRef.current) {
          reminderAudioContextRef.current = new AudioContextCtor()
        }
        const ctx = reminderAudioContextRef.current
        if (ctx.state === 'suspended') {
          try {
            await ctx.resume()
          } catch {
            // ignore
          }
        }
      }
    }

    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  useEffect(() => {
    const unsubscribe = window.api.onReminder(async (payload) => {
      // 弹出前端通知
      notification.info({
        message: payload.title,
        description: payload.description || '时间到了，该处理任务啦！',
        placement: 'top',
        duration: 0, // 设为 0 表示不自动关闭，等待用户手动确认
      })

      if (payload.soundId) {
        await playImportedSound(payload.soundId)
        return
      }

      if (payload.soundUrl?.startsWith('builtin:')) {
        await playBuiltinSound(payload.soundUrl)
        return
      }

      if (payload.soundUrl) {
        const audio = reminderAudioRef.current
        if (!audio) return
        audio.pause()
        audio.currentTime = 0
        audio.src = payload.soundUrl
        try {
          await audio.play()
        } catch {
          // ignore
        }
      }
    })

    return () => {
      unsubscribe?.()
    }
  }, [])

  useEffect(() => {
    const handleFocusTask = async (_: unknown, payload: { taskId: string }) => {
      const task = await window.api.getTask(payload.taskId)
      if (!task) return
      const fallbackCategory = categories[0]?.name || '生活'
      setActiveCategory(task.category ?? fallbackCategory)
      setActiveTab(task.isCompleted ? 'completed' : 'todo')
      setFocusedTaskId(task.id)
    }

    window.electron.ipcRenderer.on('reminder:focus-task', handleFocusTask)
    return () => {
      window.electron.ipcRenderer.removeListener('reminder:focus-task', handleFocusTask)
    }
  }, [categories])

  useEffect(() => {
    if (!focusedTaskId) return
    const scrollToTask = () => {
      const target = document.querySelector(`[data-task-id="${focusedTaskId}"]`)
      if (!(target instanceof HTMLElement)) return
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    const timer = window.setTimeout(scrollToTask, 120)
    const clearTimer = window.setTimeout(() => setFocusedTaskId(null), 3500)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(clearTimer)
    }
  }, [focusedTaskId, activeTab, activeCategory, tasks])

  useEffect(() => {
    window.api.isWindowMaximized().then((value) => setIsWindowMaximized(value))

    const handleMaximizeChange = ( _: unknown, isMaximized: boolean) => {
      setIsWindowMaximized(isMaximized)
    }

    window.electron.ipcRenderer.on('window:maximize-change', handleMaximizeChange)

    return () => {
      window.electron.ipcRenderer.removeListener('window:maximize-change', handleMaximizeChange)
    }
  }, [])

  // --- Settings Actions ---
  const handleAutoStartChange = async (checked: boolean) => {
    setSettings((prev) => ({ ...prev, autoStart: checked }))
    await window.api.updateSettings({ autoStart: checked })
  }

  const handleTextColorChange = async (hex: string) => {
    setSettings((prev) => ({ ...prev, textColor: hex }))
    await window.api.updateSettings({ textColor: hex })
  }

  const handlePinnedChange = async (checked: boolean) => {
    setSettings((prev) => ({ ...prev, isPinned: checked }))
    await window.api.updateSettings({ isPinned: checked })
    message.info(checked ? '已开启固定桌面模式（重启应用生效以隐藏边框）' : '已关闭固定桌面模式')
  }

  const handleLockToggle = async () => {
    const next = !settings.isLocked
    setSettings((prev) => ({ ...prev, isLocked: next, isPinned: next ? true : prev.isPinned }))
    await window.api.updateSettings({ isLocked: next, isPinned: next ? true : undefined })
    message.info(next ? '已锁定窗口' : '已解锁窗口')
  }

  const handleWindowMinimize = () => {
    void window.api.minimizeWindow()
  }

  const handleWindowMaximizeToggle = async () => {
    const next = await window.api.toggleMaximizeWindow()
    setIsWindowMaximized(next)
  }

  const handleDarkModeChange = async (checked: boolean) => {
    setSettings((prev) => ({ ...prev, darkMode: checked }))
    await window.api.updateSettings({ darkMode: checked })
  }

  const handleBackgroundColorChange = async (hex: string) => {
    setSettings((prev) => ({ ...prev, backgroundColor: hex }))
    await window.api.updateSettings({ backgroundColor: hex })
  }

  const handleBackgroundOpacityChange = async (value: number | number[]) => {
    const raw = Array.isArray(value) ? value[0] : value
    const next = Math.min(1, Math.max(0, raw))
    setSettings((prev) => ({ ...prev, backgroundOpacity: next }))
    await window.api.updateSettings({ backgroundOpacity: next })
  }

  const handleBackgroundImageUpload = async (file: File) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const img = new Image()
      img.onload = async () => {
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        const MAX_WIDTH = 1920
        const MAX_HEIGHT = 1080
        let width = img.width
        let height = img.height

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width
            width = MAX_WIDTH
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height
            height = MAX_HEIGHT
          }
        }

        canvas.width = width
        canvas.height = height
        ctx.drawImage(img, 0, 0, width, height)

        const base64 = canvas.toDataURL('image/jpeg', 0.8)
        setSettings((prev) => ({ ...prev, backgroundImage: base64 }))
        await window.api.updateSettings({ backgroundImage: base64 })
      }
      img.src = e.target?.result as string
    }
    reader.readAsDataURL(file)
    return false
  }

  const handleRemoveBackgroundImage = async () => {
    setSettings((prev) => ({ ...prev, backgroundImage: '' }))
    await window.api.updateSettings({ backgroundImage: '' })
  }

  const handlePickAndImportSound = async () => {
    const sourcePath = await window.api.pickSoundFile()
    if (!sourcePath) return

    try {
      await window.api.importSound({ sourcePath })
      message.success('铃声已导入')
      const next = await window.api.getSounds()
      setSounds(next)
    } catch {
      message.error('导入失败')
    }
  }

  const handleDeleteSound = async (id: string) => {
    const ok = await window.api.deleteSound(id)
    if (ok) {
      message.success('已删除铃声')
      const next = await window.api.getSounds()
      setSounds(next)
    }
  }

  const requestTransferPassword = (title: string, needConfirm: boolean): Promise<string | null> => {
    return new Promise((resolve) => {
      let password = ''
      let confirmPassword = ''
      Modal.confirm({
        title,
        okText: '确定',
        cancelText: '取消',
        content: (
          <div className="flex flex-col gap-3 mt-3">
            <Input.Password
              placeholder="请输入密码"
              onChange={(e) => {
                password = e.target.value
              }}
            />
            {needConfirm && (
              <Input.Password
                placeholder="请再次输入密码"
                onChange={(e) => {
                  confirmPassword = e.target.value
                }}
              />
            )}
          </div>
        ),
        onOk: async () => {
          const p = password.trim()
          if (!p) {
            message.error('密码不能为空')
            throw new Error('empty-password')
          }
          if (needConfirm && p !== confirmPassword) {
            message.error('两次输入的密码不一致')
            throw new Error('mismatch-password')
          }
          resolve(p)
        },
        onCancel: () => resolve(null)
      })
    })
  }

  const handleExportData = async () => {
    const password = await requestTransferPassword('设置导出密码', true)
    if (!password) return
    const res = await window.api.exportData({ password })
    if (res.canceled) return
    if (res.success) {
      message.success(`导出成功：${res.filePath || ''}`)
      return
    }
    message.error(res.message || '导出失败')
  }

  const handleImportData = async () => {
    let res = await window.api.importData()
    while (res.requiresPassword) {
      const password = await requestTransferPassword('输入导入密码', false)
      if (!password) return
      res = await window.api.importData({ filePath: res.filePath, password })
    }
    if (res.canceled) return
    if (res.success) {
      setCurrentPassword(null)
      setDiaries([])
      setIsDiaryEditorVisible(false)
      await loadData()
      message.success('导入成功，已刷新本地数据')
      return
    }
    message.error(res.message || '导入失败')
  }

  const handleCreateRestorePoint = async () => {
    const res = await window.api.createRestorePoint()
    if (res.success) {
      message.success(`恢复点已创建：${res.filePath || ''}`)
      return
    }
    message.error(res.message || '创建恢复点失败')
  }

  const handleRestoreLatestPoint = async () => {
    const ok = await new Promise<boolean>((resolve) => {
      Modal.confirm({
        title: '确认恢复到最近恢复点？',
        content: '此操作将覆盖当前本地数据，建议先创建恢复点备份当前数据。',
        okText: '确认恢复',
        cancelText: '取消',
        onOk: () => resolve(true),
        onCancel: () => resolve(false)
      })
    })
    if (!ok) return
    const res = await window.api.restoreLatestPoint()
    if (res.success) {
      setCurrentPassword(null)
      setDiaries([])
      setIsDiaryEditorVisible(false)
      await loadData()
      message.success('已恢复到最近恢复点')
      return
    }
    message.error(res.message || '恢复失败')
  }

  const handleOpenRestorePoints = async () => {
    const points = (await window.api.listRestorePoints()).sort((a, b) =>
      a.createdAt > b.createdAt ? -1 : 1
    )
    if (!points.length) {
      message.info('暂无恢复点')
      return
    }
    let keyword = ''
    const renderContent = (list: Array<{ fileName: string; createdAt: string }>) => (
      <div className="max-h-[320px] overflow-auto flex flex-col gap-2 mt-3">
        <Input
          placeholder="搜索恢复点文件名"
          className="mb-2"
          onChange={(e) => {
            keyword = e.target.value.trim().toLowerCase()
          }}
        />
        {list
          .filter((p) => !keyword || p.fileName.toLowerCase().includes(keyword))
          .map((p) => (
            <div key={p.fileName} className="flex items-center justify-between gap-2 border border-gray-200 rounded-lg px-3 py-2">
              <div className="min-w-0">
                <div className="truncate text-sm">{p.fileName}</div>
                <div className="text-xs text-gray-500">{dayjs(p.createdAt).format('YYYY-MM-DD HH:mm:ss')}</div>
              </div>
              <Button
                size="small"
                onClick={async () => {
                  const ok = await new Promise<boolean>((resolve) => {
                    Modal.confirm({
                      title: '确认恢复该恢复点？',
                      content: p.fileName,
                      okText: '确认恢复',
                      cancelText: '取消',
                      onOk: () => resolve(true),
                      onCancel: () => resolve(false)
                    })
                  })
                  if (!ok) return
                  const res = await window.api.restorePoint({ fileName: p.fileName })
                  if (res.success) {
                    setCurrentPassword(null)
                    setDiaries([])
                    setIsDiaryEditorVisible(false)
                    await loadData()
                    message.success('恢复完成（已自动创建恢复前快照）')
                    return
                  }
                  message.error(res.message || '恢复失败')
                }}
              >
                恢复
              </Button>
            </div>
          ))}
      </div>
    )

    const modalRef = Modal.confirm({
      title: '选择恢复点',
      width: 520,
      okText: '关闭',
      cancelButtonProps: { style: { display: 'none' } },
      content: renderContent(points)
    })
    const forceRefresh = () => {
      modalRef.update({
        content: renderContent(points)
      })
    }
    const inputEl = document.querySelector('.ant-modal-confirm .ant-input')
    inputEl?.addEventListener('input', forceRefresh)
  }

  const handleAddCategory = async () => {
    const name = newCategoryName.trim()
    if (!name) return

    try {
      await window.api.addCategory({ name })
      setNewCategoryName('')
      const next = await window.api.getCategories()
      setCategories(next)
      if (!next.some((c) => c.name === activeCategory) && next.length > 0) {
        setActiveCategory(next[0].name)
      }
      message.success('分类已添加')
    } catch (e: any) {
      message.error(e?.message || '添加失败')
    }
  }

  const handleRenameCategory = async (category: Category) => {
    let value = category.name
    const modal = Modal.confirm({
      title: '重命名分类',
      okText: '确定',
      cancelText: '取消',
      content: (
        <Input
          defaultValue={category.name}
          onChange={(e) => {
            value = e.target.value
          }}
        />
      ),
      onOk: async () => {
        const nextName = value.trim()
        if (!nextName) return
        await window.api.renameCategory({ id: category.id, name: nextName })
        const next = await window.api.getCategories()
        setCategories(next)
        if (activeCategory === category.name) setActiveCategory(nextName)
        message.success('已重命名')
      }
    })
    return modal
  }

  const handleDeleteCategory = async (category: Category) => {
    try {
      await window.api.deleteCategory(category.id)
      const next = await window.api.getCategories()
      setCategories(next)
      if (!next.some((c) => c.name === activeCategory) && next.length > 0) {
        setActiveCategory(next[0].name)
      }
      message.success('分类已删除')
    } catch (e: any) {
      if (e?.message === 'Category has diaries') {
        message.error('该分类下已有日记，暂不允许删除')
        return
      }
      if (e?.message === 'Cannot delete last category') {
        message.error('至少保留一个分类')
        return
      }
      message.error(e?.message || '删除失败')
    }
  }

  // --- Task Actions ---
  const handleAddTask = () => {
    setEditingTask(null)
    setInitialDate(null)
    setIsModalOpen(true)
  }

  const handleEditTask = useCallback((task: Task) => {
    setEditingTask(task)
    setInitialDate(null)
    setIsModalOpen(true)
  }, [])

  const handleSaveTask = async (values: CreateTaskDTO) => {
    try {
      const normalizedValues: CreateTaskDTO = {
        ...values,
        category: values.category ? values.category : activeCategory
      }
      if (editingTask) {
        const updated = await window.api.updateTask(editingTask.id, normalizedValues)
        if (updated) {
          setTasks((prev) => sortTasksForView(prev.map((t) => (t.id === updated.id ? updated : t))))
        }
        message.success('任务更新成功')
      } else {
        const created = await window.api.addTask(normalizedValues)
        setTasks((prev) => sortTasksForView([...prev, created]))
        message.success('任务创建成功')
      }
      setIsModalOpen(false)
    } catch (error) {
      console.error('Failed to save task:', error)
      message.error('保存失败')
    }
  }

  const handleDeleteTask = useCallback(async (id: string) => {
    try {
      await window.api.deleteTask(id)
      setTasks((prev) => prev.filter((t) => t.id !== id))
      setFocusedTaskId((prev) => (prev === id ? null : prev))
      message.success('任务已删除')
    } catch (error) {
      console.error('Failed to delete task:', error)
      message.error('删除失败')
    }
  }, [])

  const handleToggleComplete = useCallback(async (task: Task) => {
    try {
      const updated = await window.api.updateTask(task.id, { isCompleted: !task.isCompleted })
      if (updated) {
        setTasks((prev) => sortTasksForView(prev.map((t) => (t.id === updated.id ? updated : t))))
      }
    } catch (error) {
      console.error('Failed to toggle task:', error)
      message.error('操作失败')
    }
  }, [sortTasksForView])

  const handleDateSelect = useCallback((date: dayjs.Dayjs) => {
    setInitialDate(date)
  }, [])

  const handleCreateTaskFromDate = useCallback((date: dayjs.Dayjs) => {
    setInitialDate(date)
    setEditingTask(null)
    setIsModalOpen(true)
  }, [])

  const handleOpenDiary = useCallback(async (date: dayjs.Dayjs) => {
    setEditingDiaryDate(date)
    setEditingDiaryCategory(activeCategory)
    setCurrentPassword(null)
    setIsPasswordModalVisible(true)
  }, [activeCategory])

  const openDiaryEditorWithPassword = async (
    date: dayjs.Dayjs,
    category: string,
    pwd: string
  ) => {
    try {
      const res = await window.api.getDiaryByDate(date.format('YYYY-MM-DD'), category, pwd)
      if (res.success) {
        setCurrentDiaryData(res.data)
        setIsDiaryEditorVisible(true)
      } else {
        message.error(res.error || '验证失败或读取错误')
        setCurrentPassword(null)
      }
    } catch {
      message.error('读取日记失败')
    }
  }

  const handlePasswordSuccess = (pwd: string) => {
    setCurrentPassword(pwd)
    setIsPasswordModalVisible(false)
    if (editingDiaryDate) {
      openDiaryEditorWithPassword(editingDiaryDate, editingDiaryCategory, pwd)
    }
  }

  const handleDiarySave = () => {
    setIsDiaryEditorVisible(false)
    setCurrentPassword(null)
    setCurrentDiaryData(undefined)
    if (currentPassword) {
      loadDiaries(currentPassword)
    }
  }

  // The header uses className="drag-region" for native Electron dragging

  const handleResizeStart = (direction: string) => (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (settings.isLocked) return
    if (isWindowMaximized) {
      void window.api.toggleMaximizeWindow().then((next) => setIsWindowMaximized(next))
      return
    }
    const target = e.currentTarget as Element
    const pointerId = e.pointerId
    target.setPointerCapture(pointerId)

    const startX = e.screenX
    const startY = e.screenY
    const startWindowX = window.screenX
    const startWindowY = window.screenY
    const startWidth = window.outerWidth
    const startHeight = window.outerHeight

    let frameId: number | null = null

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (frameId) cancelAnimationFrame(frameId)

      frameId = requestAnimationFrame(() => {
        const deltaX = moveEvent.screenX - startX
        const deltaY = moveEvent.screenY - startY

        let newX = startWindowX
        let newY = startWindowY
        let newWidth = startWidth
        let newHeight = startHeight

        if (direction.includes('e')) newWidth = startWidth + deltaX
        if (direction.includes('w')) {
          newWidth = startWidth - deltaX
          newX = startWindowX + deltaX
        }
        if (direction.includes('s')) newHeight = startHeight + deltaY
        if (direction.includes('n')) {
          newHeight = startHeight - deltaY
          newY = startWindowY + deltaY
        }

        if (newWidth < 350) {
          if (direction.includes('w')) newX = startWindowX + (startWidth - 350)
          newWidth = 350
        }
        if (newHeight < 400) {
          if (direction.includes('n')) newY = startWindowY + (startHeight - 400)
          newHeight = 400
        }

        window.api.setBounds({
          x: Math.round(newX),
          y: Math.round(newY),
          width: Math.round(newWidth),
          height: Math.round(newHeight)
        })
      })
    }

    const handlePointerUp = () => {
      target.releasePointerCapture(pointerId)
      if (frameId) cancelAnimationFrame(frameId)
      document.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('pointerup', handlePointerUp)
    }

    document.addEventListener('pointermove', handlePointerMove)
    document.addEventListener('pointerup', handlePointerUp)
  }

  const defaultCategoryName = useMemo(() => categories[0]?.name || '生活', [categories])
  const scopedTasks = useMemo(
    () => tasks.filter((t) => (t.category ?? defaultCategoryName) === activeCategory),
    [tasks, defaultCategoryName, activeCategory]
  )
  const scopedDiaries = useMemo(
    () => diaries.filter((d) => d.category === activeCategory),
    [diaries, activeCategory]
  )
  const todoTasks = useMemo(() => {
    const today = dayjs()
    return scopedTasks.filter((t) => {
      if (t.isCompleted) return false
      const reminderDate = dayjs(t.reminderTime)
      return reminderDate.isSame(today, 'day') || reminderDate.isBefore(today, 'day')
    })
  }, [scopedTasks])
  const completedTasks = useMemo(() => scopedTasks.filter((t) => t.isCompleted), [scopedTasks])

  const items = useMemo(() => [
    {
      key: 'todo',
      label: (
        <span>
          <UnorderedListOutlined />
          待办任务 ({todoTasks.length})
        </span>
      ),
      children:
        isBootLoading ? (
          <div className="app-skeleton-wrap">
            <Skeleton active title={false} paragraph={{ rows: 5 }} />
            <Skeleton active title={false} paragraph={{ rows: 4 }} />
          </div>
        ) : todoTasks.length > 0 ? (
          <TaskList
            tasks={todoTasks}
            onToggleComplete={handleToggleComplete}
            onDelete={handleDeleteTask}
            onEdit={handleEditTask}
            focusedTaskId={focusedTaskId}
          />
        ) : (
          <div className="app-empty-state">
            <Empty description="太棒了，所有任务都已完成！" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          </div>
        )
    },
    {
      key: 'calendar',
      label: (
        <span>
          <CalendarOutlined />
          日历视图
        </span>
      ),
      children: (
        isBootLoading ? (
          <div className="app-skeleton-wrap">
            <Skeleton active title paragraph={{ rows: 8 }} />
          </div>
        ) : (
          <TaskCalendar
            tasks={scopedTasks}
            diaries={scopedDiaries}
            onSelectDate={handleDateSelect}
            onEditTask={handleEditTask}
            onDeleteTask={handleDeleteTask}
            onOpenDiary={handleOpenDiary}
            onCreateTask={handleCreateTaskFromDate}
          />
        )
      )
    },
    {
      key: 'completed',
      label: (
        <span>
          <CheckSquareOutlined />
          已完成 ({completedTasks.length})
        </span>
      ),
      children:
        isBootLoading ? (
          <div className="app-skeleton-wrap">
            <Skeleton active title={false} paragraph={{ rows: 4 }} />
            <Skeleton active title={false} paragraph={{ rows: 3 }} />
          </div>
        ) : completedTasks.length > 0 ? (
          <TaskList
            tasks={completedTasks}
            onToggleComplete={handleToggleComplete}
            onDelete={handleDeleteTask}
            onEdit={handleEditTask}
            focusedTaskId={focusedTaskId}
          />
        ) : (
          <div className="app-empty-state">
            <Empty description="暂无已完成任务" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          </div>
        )
    }
  ], [
    todoTasks,
    completedTasks,
    scopedTasks,
    scopedDiaries,
    handleToggleComplete,
    handleDeleteTask,
    handleEditTask,
    focusedTaskId,
    isBootLoading,
    handleDateSelect,
    handleOpenDiary,
    handleCreateTaskFromDate
  ])
  const isDiaryMode = isDiaryEditorVisible && editingDiaryDate && currentPassword
  const effectiveTextColor = settings.textColor ?? (settings.darkMode ? '#e2e8f0' : '#111827')
  const containerStyle = useMemo(
    () =>
      ({
        ['--text-color' as any]: effectiveTextColor,
        ['--app-bg-color' as any]: settings.backgroundColor || (settings.darkMode ? '#0f172a' : '#ffffff'),
        ['--app-bg-opacity' as any]: String(
          settings.backgroundOpacity !== undefined ? settings.backgroundOpacity : 0.94
        ),
        ['--app-bg-image' as any]: settings.backgroundImage ? `url(${settings.backgroundImage})` : 'none'
      } as React.CSSProperties),
    [effectiveTextColor, settings.backgroundColor, settings.darkMode, settings.backgroundOpacity, settings.backgroundImage]
  )

  return (
    <div
      className={clsx('app-shell h-screen w-screen flex flex-col relative', {
        'dark-mode': settings.darkMode
      })}
    >
      <div
        className="app-container flex flex-col h-full w-full"
        style={containerStyle}
      >
        <audio ref={reminderAudioRef} preload="auto" />
        <div className="app-content flex flex-col h-full w-full">
          {/* Header - Drag Region */}
          <div
            className={clsx('app-header flex-shrink-0 w-full px-6 pt-3 pb-2 z-50 relative', {
              'drag-region cursor-move': !settings.isLocked
            })}
            onDoubleClick={handleWindowMaximizeToggle}
          >
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <div className="no-drag category-switch" onPointerDown={(e) => e.stopPropagation()}>
                  <Segmented
                  value={activeCategory}
                  onChange={(v) => setActiveCategory(v as string)}
                  disabled={Boolean(isDiaryMode)}
                  options={
                    categories.length > 0
                      ? categories.map((c) => ({ label: c.name, value: c.name }))
                      : [
                          { label: '生活', value: '生活' },
                          { label: '工作', value: '工作' },
                          { label: '学习', value: '学习' }
                        ]
                  }
                />
                </div>

                <div
                  className="no-drag flex items-center gap-1 window-actions"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <Button type="text" className="window-btn" icon={<MinusOutlined />} onClick={handleWindowMinimize} />
                  <Button
                    type="text"
                    className="window-btn"
                    onClick={handleWindowMaximizeToggle}
                    style={{ fontSize: 16, lineHeight: 1 }}
                  >
                    {isWindowMaximized ? '❐' : '□'}
                  </Button>
                  <Button
                    type="text"
                    className="window-btn"
                    icon={settings.isLocked ? <LockOutlined /> : <UnlockOutlined />}
                    onClick={handleLockToggle}
                  />
                  <Button
                    type="text"
                    className="window-btn"
                    icon={<SettingOutlined />}
                    onClick={() => setIsSettingsOpen(true)}
                  />
                </div>
              </div>

              {activeTab !== 'calendar' && (
                <div
                  className="quick-actions flex justify-center gap-4 no-drag"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <Button
                    type="text"
                    className="action-btn action-btn-subtle"
                    icon={<BookOutlined />}
                    onClick={() => handleOpenDiary(dayjs())}
                  >
                    写今日日记
                  </Button>
                  <Button type="primary" className="action-btn action-btn-primary" icon={<PlusOutlined />} onClick={handleAddTask}>
                    新建任务
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 w-full relative overflow-hidden">
            <Content className="app-main h-full w-full p-6 content-scroll-area custom-scrollbar">
              {isDiaryMode ? (
                <DiaryEditor
                  date={editingDiaryDate}
                  initialData={currentDiaryData}
                  defaultCategory={activeCategory}
                  categories={categories.map((c) => c.name)}
                  password={currentPassword}
                  onSave={handleDiarySave}
                  onCancel={() => setIsDiaryEditorVisible(false)}
                />
              ) : (
                <div className="app-tabs-wrap max-w-5xl mx-auto h-full">
                  <Tabs
                    activeKey={activeTab}
                    onChange={setActiveTab}
                    items={items}
                    type="card"
                    className="custom-tabs h-full"
                    destroyInactiveTabPane
                  />
                </div>
              )}
            </Content>
          </div>

        {!settings.isLocked && (
          <>
            <div
              className="fixed top-2 left-2 right-2 h-3 cursor-n-resize z-[9999] hover:bg-blue-500/20 transition-colors"
              style={
                {
                  WebkitAppRegion: 'no-drag',
                  backgroundColor: 'rgba(255,255,255,0.01)'
                } as React.CSSProperties
              }
              onPointerDown={handleResizeStart('n')}
            />
            <div
              className="fixed bottom-2 left-2 right-2 h-3 cursor-s-resize z-[9999] hover:bg-blue-500/20 transition-colors"
              style={
                {
                  WebkitAppRegion: 'no-drag',
                  backgroundColor: 'rgba(255,255,255,0.01)'
                } as React.CSSProperties
              }
              onPointerDown={handleResizeStart('s')}
            />
            <div
              className="fixed top-2 bottom-2 left-2 w-3 cursor-w-resize z-[9999] hover:bg-blue-500/20 transition-colors"
              style={
                {
                  WebkitAppRegion: 'no-drag',
                  backgroundColor: 'rgba(255,255,255,0.01)'
                } as React.CSSProperties
              }
              onPointerDown={handleResizeStart('w')}
            />
            <div
              className="fixed top-2 bottom-2 right-2 w-3 cursor-e-resize z-[9999] hover:bg-blue-500/20 transition-colors"
              style={
                {
                  WebkitAppRegion: 'no-drag',
                  backgroundColor: 'rgba(255,255,255,0.01)'
                } as React.CSSProperties
              }
              onPointerDown={handleResizeStart('e')}
            />
            <div
              className="fixed top-2 left-2 w-6 h-6 cursor-nw-resize z-[9999] hover:bg-blue-500/20 transition-colors"
              style={
                {
                  WebkitAppRegion: 'no-drag',
                  backgroundColor: 'rgba(255,255,255,0.01)'
                } as React.CSSProperties
              }
              onPointerDown={handleResizeStart('nw')}
            />
            <div
              className="fixed top-2 right-2 w-6 h-6 cursor-ne-resize z-[9999] hover:bg-blue-500/20 transition-colors"
              style={
                {
                  WebkitAppRegion: 'no-drag',
                  backgroundColor: 'rgba(255,255,255,0.01)'
                } as React.CSSProperties
              }
              onPointerDown={handleResizeStart('ne')}
            />
            <div
              className="fixed bottom-2 left-2 w-6 h-6 cursor-sw-resize z-[9999] hover:bg-blue-500/20 transition-colors"
              style={
                {
                  WebkitAppRegion: 'no-drag',
                  backgroundColor: 'rgba(255,255,255,0.01)'
                } as React.CSSProperties
              }
              onPointerDown={handleResizeStart('sw')}
            />
            <div
              className="fixed bottom-2 right-2 w-6 h-6 cursor-se-resize z-[9999] hover:bg-blue-500/20 transition-colors"
              style={
                {
                  WebkitAppRegion: 'no-drag',
                  backgroundColor: 'rgba(255,255,255,0.01)'
                } as React.CSSProperties
              }
              onPointerDown={handleResizeStart('se')}
            />
            <div className="fixed bottom-2 right-2 w-6 h-6 pointer-events-none z-[9998] flex items-end justify-end">
              <ExpandAltOutlined
                style={{
                  fontSize: '14px',
                  transform: 'rotate(90deg)',
                  color: 'rgba(148,163,184,0.75)'
                }}
              />
            </div>
          </>
        )}
        </div>
      </div>

      {/* Modals */}
      <Modal
        title="应用设置"
        open={isSettingsOpen}
        className="app-settings-modal"
        onCancel={() => setIsSettingsOpen(false)}
        footer={null}
        width={400}
        zIndex={1001}
      >
        <Form layout="vertical" className="mt-4 settings-form">
          <div className="settings-section">
            <div className="settings-section-title">主题外观</div>
            <Form.Item label="字体颜色">
            <ColorPicker
              value={settings.textColor ?? effectiveTextColor}
              onChange={(value) =>
                setSettings((prev) => ({ ...prev, textColor: value.toHexString() }))
              }
              onChangeComplete={(value) => handleTextColorChange(value.toHexString())}
              showText
            />
            </Form.Item>

            <Form.Item label="背景颜色">
            <ColorPicker
              value={settings.backgroundColor || (settings.darkMode ? '#0f172a' : '#ffffff')}
              onChange={(value) =>
                setSettings((prev) => ({ ...prev, backgroundColor: value.toHexString() }))
              }
              onChangeComplete={(value) => handleBackgroundColorChange(value.toHexString())}
              showText
            />
            </Form.Item>

            <Form.Item label="背景透明度">
            <Slider
              min={0}
              max={1}
              step={0.01}
              value={settings.backgroundOpacity !== undefined ? settings.backgroundOpacity : 0.94}
              onChange={handleBackgroundOpacityChange}
              tooltip={{ formatter: (value) => `${Math.round((value || 0) * 100)}%` }}
            />
            </Form.Item>

            <Form.Item label="背景图片">
            <div className="flex flex-col gap-2">
              <Upload
                accept="image/*"
                showUploadList={false}
                beforeUpload={handleBackgroundImageUpload}
              >
                <Button icon={<UploadOutlined />}>上传背景图片</Button>
              </Upload>
              {settings.backgroundImage && (
                <div className="flex items-center gap-2 mt-2">
                  <div
                    className="w-16 h-10 rounded border border-gray-200"
                    style={{
                      backgroundImage: `url(${settings.backgroundImage})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center'
                    }}
                  />
                  <Button
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={handleRemoveBackgroundImage}
                  >
                    移除图片
                  </Button>
                </div>
              )}
            </div>
            </Form.Item>
          </div>

          <div className="settings-section">
            <div className="settings-section-title">系统行为</div>
            <Form.Item label="固定在桌面底层" tooltip="开启后窗口将失去边框并贴在桌面底层">
            <Switch checked={settings.isPinned} onChange={handlePinnedChange} />
            </Form.Item>

            <Form.Item label="开机自启" tooltip="开启后应用将在系统启动时自动运行">
            <Switch checked={settings.autoStart} onChange={handleAutoStartChange} />
            </Form.Item>

            <Form.Item label="深色模式" tooltip="开启深色模式（此设置会改变默认背景和字体颜色）">
            <Switch
              checked={settings.darkMode}
              onChange={handleDarkModeChange}
              checkedChildren="开启"
              unCheckedChildren="关闭"
            />
            </Form.Item>

            <Form.Item label="通知测试" tooltip="用于验证系统通知权限是否正常">
            <Button
              onClick={async () => {
                const ok = await window.api.testNotification()
                if (ok) message.success('已发送测试提醒')
              }}
            >
              发送测试提醒
            </Button>
            </Form.Item>
          </div>

          <div className="settings-section">
            <div className="settings-section-title">资源与数据</div>
            <Form.Item label="铃声管理" tooltip="导入音频文件后，可在任务里选择铃声">
            <div className="flex flex-col gap-2">
              <Button icon={<UploadOutlined />} onClick={handlePickAndImportSound}>
                导入铃声
              </Button>
              {sounds.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {sounds.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2">
                      <div className="truncate">{s.name}</div>
                      {s.fileName.startsWith('builtin:') ? (
                        <div className="text-sm text-gray-500">内置</div>
                      ) : (
                        <Button
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => handleDeleteSound(s.id)}
                        >
                          删除
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-gray-500">暂无铃声</div>
              )}
            </div>
            </Form.Item>

            <Form.Item label="数据迁移" tooltip="导出全部待办与日记数据，在另一台设备选择导出文件进行导入">
            <div className="flex gap-2">
              <Button onClick={handleExportData}>导出数据</Button>
              <Button onClick={handleImportData}>导入数据</Button>
                <Button onClick={handleCreateRestorePoint}>创建恢复点</Button>
                <Button onClick={handleRestoreLatestPoint}>恢复最近点</Button>
              <Button onClick={handleOpenRestorePoints}>选择恢复点</Button>
            </div>
            </Form.Item>

            <Form.Item label="分类管理" tooltip="添加/重命名/删除分类（删除前需确保该分类无日记）">
            <div className="flex flex-col gap-3">
              <div className="flex gap-2">
                <Input
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="输入新分类名称"
                />
                <Button type="primary" onClick={handleAddCategory}>
                  添加
                </Button>
              </div>

              {categories.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {categories.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2">
                      <div className="truncate">{c.name}</div>
                      <div className="flex gap-2">
                        <Button type="text" onClick={() => handleRenameCategory(c)}>
                          重命名
                        </Button>
                        <Button type="text" danger onClick={() => handleDeleteCategory(c)}>
                          删除
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-gray-500">暂无分类</div>
              )}
            </div>
            </Form.Item>
          </div>
        </Form>
      </Modal>

      <TaskForm
        visible={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        onOk={handleSaveTask}
        initialValues={editingTask}
        initialDate={initialDate}
        defaultCategory={activeCategory}
        categories={categories.map((c) => c.name)}
        sounds={sounds}
      />

      <PasswordModal
        visible={isPasswordModalVisible}
        onCancel={() => setIsPasswordModalVisible(false)}
        onSuccess={handlePasswordSuccess}
      />
    </div>
  )
}

export default App
