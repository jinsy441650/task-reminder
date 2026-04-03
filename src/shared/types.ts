export interface Task {
  id: string
  title: string
  description?: string
  reminderTime: string // ISO string
  isCompleted: boolean
  priority: 'low' | 'medium' | 'high'
  category?: string
  soundId?: string
  recurrence?: RecurrenceRule
  createdAt: string
  completedAt?: string
}

export type RecurrenceRule =
  | {
      type: 'weekly'
      daysOfWeek: number[]
      hour: number
      minute: number
      startDate?: string
      intervalWeeks?: number
      untilDate?: string
    }
  | {
      type: 'monthly'
      dayOfMonth: number
      hour: number
      minute: number
      startDate?: string
      intervalMonths?: number
      onInvalidDay?: 'skip' | 'lastDay'
      untilDate?: string
    }

export interface Sound {
  id: string
  name: string
  fileName: string
  createdAt: string
}

export interface Category {
  id: string
  name: string
  color: string
  taskCount?: number
}

export interface Settings {
  notificationEnabled: boolean
  autoStart: boolean
  theme: 'light' | 'dark' | 'system'
  diaryPassword?: string 
  textColor?: string
  isPinned?: boolean 
  darkMode?: boolean // 手动深色模式开关
  backgroundColor?: string
  backgroundOpacity?: number
  backgroundImage?: string
  isLocked?: boolean
  windowState?: { // 保存窗口位置和大小
    x?: number
    y?: number
    width?: number
    height?: number
  }
}

export interface Diary {
  id: string
  title: string
  content: string // 富文本 HTML
  date: string // ISO string (YYYY-MM-DD)
  category: string
  createdAt: string
  updatedAt: string
}

export interface DatabaseSchema {
  tasks: Task[]
  categories: Category[]
  settings: Settings
  diaries: Diary[]
  sounds: Sound[]
}

export interface DataExportPackage {
  version: 1
  exportedAt: string
  data: DatabaseSchema
  customSoundFiles: string[]
}

export interface DataEncryptedExportPackage {
  version: 1
  encrypted: true
  exportedAt: string
  salt: string
  iv: string
  tag: string
  cipherText: string
}

export interface DataExportRequest {
  password: string
}

export interface DataImportRequest {
  password?: string
  filePath?: string
}

export interface DataTransferResult {
  success: boolean
  canceled?: boolean
  message: string
  filePath?: string
  requiresPassword?: boolean
}

export interface ImageSaveResult {
  fileName: string
  filePath: string
  mime: string
  success: boolean
  message?: string
}

export type CreateTaskDTO = Omit<Task, 'id' | 'createdAt' | 'isCompleted'>
export type UpdateTaskDTO = Partial<Task>
export type CreateDiaryDTO = Omit<Diary, 'id' | 'createdAt' | 'updatedAt'>
export type UpdateDiaryDTO = Partial<Omit<Diary, 'id' | 'createdAt'>>
