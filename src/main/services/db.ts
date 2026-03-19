import { app } from 'electron'
import path from 'path'
import { Low } from 'lowdb'
import { JSONFile } from 'lowdb/node'
import {
  DatabaseSchema,
  Task,
  CreateTaskDTO,
  UpdateTaskDTO,
  Diary,
  CreateDiaryDTO,
  Settings,
  Sound
} from '../../shared/types'
import { randomUUID, createHash } from 'crypto'

const BUILTIN_SOUNDS: Sound[] = [
  { id: 'builtin-1', name: '提示音 1', fileName: 'builtin:1', createdAt: 'builtin' },
  { id: 'builtin-2', name: '提示音 2', fileName: 'builtin:2', createdAt: 'builtin' },
  { id: 'builtin-3', name: '提示音 3', fileName: 'builtin:3', createdAt: 'builtin' },
  { id: 'builtin-4', name: '提示音 4', fileName: 'builtin:4', createdAt: 'builtin' },
  { id: 'builtin-5', name: '提示音 5', fileName: 'builtin:5', createdAt: 'builtin' }
]

const DEFAULT_CATEGORIES = [
  { name: '生活', color: '#22c55e' },
  { name: '工作', color: '#3b82f6' },
  { name: '学习', color: '#a855f7' }
]

// Simple hash function for password (in a real app, use bcrypt/scrypt)
function hashPassword(password: string): string {
  return createHash('sha256').update(password).digest('hex')
}

class DatabaseService {
  private db: Low<DatabaseSchema> | null = null
  private storageDir: string | null = null

  async init() {
    // In dev mode, use a local file in the project directory to avoid sandbox permission issues
    const isDev = !app.isPackaged
    const userDataPath = isDev ? path.join(process.cwd(), 'resources') : app.getPath('userData')
    this.storageDir = userDataPath

    // Ensure directory exists
    const fs = await import('fs')
    if (!fs.existsSync(userDataPath)) {
      fs.mkdirSync(userDataPath, { recursive: true })
    }

    const file = path.join(userDataPath, 'tasks.json')
    const adapter = new JSONFile<DatabaseSchema>(file)

    // Set default data
    const defaultData: DatabaseSchema = {
      tasks: [],
      categories: [],
      settings: {
        notificationEnabled: true,
        autoStart: false,
        theme: 'system',
        isLocked: false
      },
      diaries: [],
      sounds: []
    }

    this.db = new Low(adapter, defaultData)
    await this.db.read()

    // Ensure data exists (in case file was empty)
    this.db.data ||= defaultData
    if (!this.db.data.diaries) this.db.data.diaries = []
    if (!this.db.data.sounds) this.db.data.sounds = []

    if (!this.db.data.categories) this.db.data.categories = []

    if (this.db.data.categories.length === 0) {
      this.db.data.categories = DEFAULT_CATEGORIES.map((c) => ({
        id: randomUUID(),
        name: c.name,
        color: c.color
      }))
    }

    const existingBuiltinIds = new Set(
      this.db.data.sounds.filter((s) => s.fileName.startsWith('builtin:')).map((s) => s.id)
    )
    const missing = BUILTIN_SOUNDS.filter((s) => !existingBuiltinIds.has(s.id))
    if (missing.length > 0) {
      this.db.data.sounds.unshift(...missing)
    }

    await this.db.write()
  }

  // --- Categories ---
  getCategories() {
    return this.db?.data?.categories || []
  }

  async addCategory(name: string, color: string) {
    if (!this.db) throw new Error('DB not initialized')
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Category name required')

    const exists = this.db.data.categories.some((c) => c.name === trimmed)
    if (exists) throw new Error('Category name already exists')

    const category = { id: randomUUID(), name: trimmed, color }
    this.db.data.categories.push(category)
    await this.db.write()
    return category
  }

  async renameCategory(id: string, name: string) {
    if (!this.db) throw new Error('DB not initialized')
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Category name required')

    const target = this.db.data.categories.find((c) => c.id === id)
    if (!target) throw new Error('Category not found')

    const exists = this.db.data.categories.some((c) => c.name === trimmed && c.id !== id)
    if (exists) throw new Error('Category name already exists')

    const oldName = target.name
    target.name = trimmed

    this.db.data.tasks = this.db.data.tasks.map((t) =>
      (t.category ?? DEFAULT_CATEGORIES[0].name) === oldName ? { ...t, category: trimmed } : t
    )
    this.db.data.diaries = this.db.data.diaries.map((d) =>
      d.category === oldName ? { ...d, category: trimmed } : d
    )

    await this.db.write()
    return target
  }

  async deleteCategory(id: string) {
    if (!this.db) throw new Error('DB not initialized')
    if (this.db.data.categories.length <= 1) throw new Error('Cannot delete last category')

    const category = this.db.data.categories.find((c) => c.id === id)
    if (!category) throw new Error('Category not found')

    const hasDiaries = this.db.data.diaries.some((d) => d.category === category.name)
    if (hasDiaries) throw new Error('Category has diaries')

    const fallback = this.db.data.categories.find((c) => c.id !== id)?.name || DEFAULT_CATEGORIES[0].name
    this.db.data.tasks = this.db.data.tasks.map((t) =>
      (t.category ?? DEFAULT_CATEGORIES[0].name) === category.name ? { ...t, category: fallback } : t
    )

    this.db.data.categories = this.db.data.categories.filter((c) => c.id !== id)
    await this.db.write()
    return true
  }

  getStorageDir(): string {
    if (!this.storageDir) throw new Error('Storage dir not initialized')
    return this.storageDir
  }

  // --- Sounds ---
  getSounds(): Sound[] {
    return this.db?.data?.sounds || []
  }

  async addSound(sound: Sound): Promise<Sound> {
    if (!this.db) throw new Error('DB not initialized')
    this.db.data.sounds.push(sound)
    await this.db.write()
    return sound
  }

  async deleteSound(id: string): Promise<boolean> {
    if (!this.db) throw new Error('DB not initialized')

    const initial = this.db.data.sounds.length
    this.db.data.sounds = this.db.data.sounds.filter((s) => s.id !== id)

    this.db.data.tasks = this.db.data.tasks.map((t) =>
      t.soundId === id ? { ...t, soundId: undefined } : t
    )

    if (this.db.data.sounds.length !== initial) {
      await this.db.write()
      return true
    }
    return false
  }

  // --- Tasks ---
  getTasks(): Task[] {
    return this.db?.data?.tasks || []
  }

  getTask(id: string): Task | undefined {
    return this.db?.data?.tasks.find((t) => t.id === id)
  }

  async addTask(taskData: CreateTaskDTO): Promise<Task> {
    if (!this.db) throw new Error('DB not initialized')

    const newTask: Task = {
      id: randomUUID(),
      ...taskData,
      createdAt: new Date().toISOString(),
      isCompleted: false
    }

    this.db.data.tasks.push(newTask)
    await this.db.write()
    return newTask
  }

  async updateTask(id: string, updates: UpdateTaskDTO): Promise<Task | null> {
    if (!this.db) throw new Error('DB not initialized')

    const index = this.db.data.tasks.findIndex((t) => t.id === id)
    if (index === -1) return null

    const updatedTask = { ...this.db.data.tasks[index], ...updates }

    // If completing, set completedAt
    if (updates.isCompleted === true && !this.db.data.tasks[index].isCompleted) {
      updatedTask.completedAt = new Date().toISOString()
    } else if (updates.isCompleted === false) {
      updatedTask.completedAt = undefined
    }

    this.db.data.tasks[index] = updatedTask
    await this.db.write()
    return updatedTask
  }

  async deleteTask(id: string): Promise<boolean> {
    if (!this.db) throw new Error('DB not initialized')

    const initialLength = this.db.data.tasks.length
    this.db.data.tasks = this.db.data.tasks.filter((t) => t.id !== id)

    if (this.db.data.tasks.length !== initialLength) {
      await this.db.write()
      return true
    }
    return false
  }

  // --- Settings ---
  getSettings(): Settings {
    return (
      this.db?.data?.settings || {
        notificationEnabled: true,
        autoStart: false,
        theme: 'system',
        textColor: '#111827',
        isPinned: false
      }
    )
  }

  async updateSettings(updates: Partial<Settings>): Promise<Settings> {
    if (!this.db) throw new Error('DB not initialized')
    this.db.data.settings = { ...this.db.data.settings, ...updates }
    await this.db.write()
    return this.db.data.settings
  }

  // --- Password ---
  hasDiaryPassword(): boolean {
    return !!this.db?.data?.settings?.diaryPassword
  }

  verifyDiaryPassword(password: string): boolean {
    if (!this.db?.data?.settings?.diaryPassword) return true // No password set means allowed
    return this.db.data.settings.diaryPassword === hashPassword(password)
  }

  async setDiaryPassword(password: string): Promise<boolean> {
    if (!this.db) return false
    this.db.data.settings.diaryPassword = hashPassword(password)
    await this.db.write()
    return true
  }

  // --- Diaries ---
  getDiaries(password: string): Diary[] {
    if (!this.verifyDiaryPassword(password)) {
      throw new Error('Incorrect password')
    }
    return this.db?.data?.diaries || []
  }

  getDiaryByDate(date: string, category: string, password: string): Diary | undefined {
    if (!this.verifyDiaryPassword(password)) {
      throw new Error('Incorrect password')
    }
    return this.db?.data?.diaries.find((d) => d.date === date && d.category === category)
  }

  async saveDiary(diaryData: CreateDiaryDTO, password: string): Promise<Diary> {
    if (!this.db) throw new Error('DB not initialized')
    if (!this.verifyDiaryPassword(password)) {
      throw new Error('Incorrect password')
    }

    const existingIndex = this.db.data.diaries.findIndex(
      (d) => d.date === diaryData.date && d.category === diaryData.category
    )
    const now = new Date().toISOString()

    if (existingIndex >= 0) {
      // Update existing diary for that date
      const updatedDiary = {
        ...this.db.data.diaries[existingIndex],
        ...diaryData,
        updatedAt: now
      }
      this.db.data.diaries[existingIndex] = updatedDiary
      await this.db.write()
      return updatedDiary
    } else {
      // Create new diary
      const newDiary: Diary = {
        id: randomUUID(),
        ...diaryData,
        createdAt: now,
        updatedAt: now
      }
      this.db.data.diaries.push(newDiary)
      await this.db.write()
      return newDiary
    }
  }

  async deleteDiary(id: string, password: string): Promise<boolean> {
    if (!this.db) throw new Error('DB not initialized')
    if (!this.verifyDiaryPassword(password)) {
      throw new Error('Incorrect password')
    }

    const initialLength = this.db.data.diaries.length
    this.db.data.diaries = this.db.data.diaries.filter((d) => d.id !== id)

    if (this.db.data.diaries.length !== initialLength) {
      await this.db.write()
      return true
    }
    return false
  }
}

export const dbService = new DatabaseService()
