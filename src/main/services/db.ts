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
import {
  randomUUID,
  createHash,
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync
} from 'crypto'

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

const DEFAULT_SETTINGS: Settings = {
  notificationEnabled: true,
  autoStart: false,
  theme: 'system',
  isLocked: false
}
const DIARY_ENCRYPTION_PREFIX = 'encv1'

// Simple hash function for password (in a real app, use bcrypt/scrypt)
function hashPassword(password: string): string {
  return createHash('sha256').update(password).digest('hex')
}

class DatabaseService {
  private db: Low<DatabaseSchema> | null = null
  private storageDir: string | null = null
  private lastBackupAt = 0
  private readonly backupMinIntervalMs = 60 * 1000
  private readonly backupRetentionCount = 30

  private buildDefaultData(): DatabaseSchema {
    return {
      tasks: [],
      categories: [],
      settings: { ...DEFAULT_SETTINGS },
      diaries: [],
      sounds: []
    }
  }

  private normalizeDatabaseData(rawData: Partial<DatabaseSchema> | undefined): DatabaseSchema {
    const defaultData = this.buildDefaultData()
    const normalized: DatabaseSchema = {
      tasks: Array.isArray(rawData?.tasks) ? rawData.tasks : [],
      categories: Array.isArray(rawData?.categories) ? rawData.categories : [],
      settings: {
        ...defaultData.settings,
        ...(rawData?.settings || {})
      },
      diaries: Array.isArray(rawData?.diaries) ? rawData.diaries : [],
      sounds: Array.isArray(rawData?.sounds) ? rawData.sounds : []
    }

    if (normalized.categories.length === 0) {
      normalized.categories = DEFAULT_CATEGORIES.map((c) => ({
        id: randomUUID(),
        name: c.name,
        color: c.color
      }))
    }

    const existingBuiltinIds = new Set(
      normalized.sounds.filter((s) => s.fileName.startsWith('builtin:')).map((s) => s.id)
    )
    const missing = BUILTIN_SOUNDS.filter((s) => !existingBuiltinIds.has(s.id))
    if (missing.length > 0) {
      normalized.sounds = [...missing, ...normalized.sounds]
    }

    return normalized
  }

  private encryptDiaryContent(content: string, password: string): string {
    const salt = randomBytes(16)
    const iv = randomBytes(12)
    const key = scryptSync(password, salt, 32)
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    const encrypted = Buffer.concat([cipher.update(content, 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return `${DIARY_ENCRYPTION_PREFIX}:${salt.toString('base64')}:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`
  }

  private decryptDiaryContent(content: string, password: string): string {
    if (!content.startsWith(`${DIARY_ENCRYPTION_PREFIX}:`)) return content
    const parts = content.split(':')
    if (parts.length !== 5) throw new Error('Invalid encrypted diary payload')
    const [, saltBase64, ivBase64, tagBase64, encryptedBase64] = parts
    const salt = Buffer.from(saltBase64, 'base64')
    const iv = Buffer.from(ivBase64, 'base64')
    const tag = Buffer.from(tagBase64, 'base64')
    const encrypted = Buffer.from(encryptedBase64, 'base64')
    const key = scryptSync(password, salt, 32)
    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
  }

  private upgradeLegacyDiaryEncryption(password: string): void {
    if (!this.db) return
    let changed = false
    this.db.data.diaries = this.db.data.diaries.map((d) => {
      if (d.content.startsWith(`${DIARY_ENCRYPTION_PREFIX}:`)) return d
      changed = true
      return { ...d, content: this.encryptDiaryContent(d.content, password) }
    })
    if (changed) {
      void this.writeWithBackup('legacy-diary-migration', true)
    }
  }

  private async writeWithBackup(reason = 'auto', forceBackup = false): Promise<void> {
    if (!this.db) throw new Error('DB not initialized')
    await this.db.write()
    if (!this.storageDir) return
    const now = Date.now()
    if (!forceBackup && now - this.lastBackupAt < this.backupMinIntervalMs) return
    const fs = await import('fs')
    const backupDir = path.join(this.storageDir, 'backups')
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true })
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const safeReason = reason.replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 32) || 'auto'
    const file = path.join(backupDir, `${stamp}-${safeReason}.json`)
    fs.writeFileSync(file, JSON.stringify(this.db.data, null, 2), 'utf-8')
    this.lastBackupAt = now

    const allBackups = fs
      .readdirSync(backupDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => ({
        fileName: f,
        fullPath: path.join(backupDir, f),
        mtime: fs.statSync(path.join(backupDir, f)).mtimeMs
      }))
      .sort((a, b) => b.mtime - a.mtime)

    const stale = allBackups.slice(this.backupRetentionCount)
    stale.forEach((item) => {
      try {
        fs.rmSync(item.fullPath, { force: true })
      } catch {}
    })
  }

  private getBackupDirPath(): string {
    if (!this.storageDir) throw new Error('Storage dir not initialized')
    return path.join(this.storageDir, 'backups')
  }

  async createRestorePoint(label = 'manual'): Promise<string> {
    if (!this.db) throw new Error('DB not initialized')
    await this.writeWithBackup(`restore-point-${label}`, true)
    const fs = await import('fs')
    const backupDir = this.getBackupDirPath()
    if (!fs.existsSync(backupDir)) return ''
    const latest = fs
      .readdirSync(backupDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => ({ name: f, mtime: fs.statSync(path.join(backupDir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)[0]
    return latest ? path.join(backupDir, latest.name) : ''
  }

  async listRestorePoints(): Promise<Array<{ fileName: string; createdAt: string }>> {
    const fs = await import('fs')
    const backupDir = this.getBackupDirPath()
    if (!fs.existsSync(backupDir)) return []
    return fs
      .readdirSync(backupDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => ({
        fileName: f,
        createdAt: new Date(fs.statSync(path.join(backupDir, f)).mtimeMs).toISOString()
      }))
      .sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1))
  }

  async restoreFromPoint(fileName: string): Promise<boolean> {
    const fs = await import('fs')
    const backupDir = this.getBackupDirPath()
    const fullPath = path.join(backupDir, fileName)
    if (!fs.existsSync(fullPath)) return false
    const raw = fs.readFileSync(fullPath, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>
    await this.replaceDatabase(parsed)
    return true
  }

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

    const defaultData = this.buildDefaultData()

    this.db = new Low(adapter, defaultData)
    await this.db.read()
    this.db.data = this.normalizeDatabaseData(this.db.data)

    await this.writeWithBackup('init', true)
  }

  getDatabaseSnapshot(): DatabaseSchema {
    if (!this.db) throw new Error('DB not initialized')
    return JSON.parse(JSON.stringify(this.db.data)) as DatabaseSchema
  }

  async replaceDatabase(data: Partial<DatabaseSchema>): Promise<DatabaseSchema> {
    if (!this.db) throw new Error('DB not initialized')
    this.db.data = this.normalizeDatabaseData(data)
    await this.writeWithBackup('replace-database', true)
    return this.getDatabaseSnapshot()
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
    await this.writeWithBackup('add-category')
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

    await this.writeWithBackup('rename-category')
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
    await this.writeWithBackup('delete-category')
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
    await this.writeWithBackup('add-sound')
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
      await this.writeWithBackup('delete-sound')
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
    await this.writeWithBackup('add-task')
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
    await this.writeWithBackup('update-task')
    return updatedTask
  }

  async deleteTask(id: string): Promise<boolean> {
    if (!this.db) throw new Error('DB not initialized')

    const initialLength = this.db.data.tasks.length
    this.db.data.tasks = this.db.data.tasks.filter((t) => t.id !== id)

    if (this.db.data.tasks.length !== initialLength) {
      await this.writeWithBackup('delete-task')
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
    await this.writeWithBackup('update-settings')
    return this.db.data.settings
  }

  // --- Password ---
  hasDiaryPassword(): boolean {
    return !!this.db?.data?.settings?.diaryPassword
  }

  verifyDiaryPassword(password: string): boolean {
    if (!this.db?.data?.settings?.diaryPassword) return true // No password set means allowed
    const valid = this.db.data.settings.diaryPassword === hashPassword(password)
    if (valid) {
      this.upgradeLegacyDiaryEncryption(password)
    }
    return valid
  }

  async setDiaryPassword(password: string): Promise<boolean> {
    if (!this.db) return false
    this.db.data.settings.diaryPassword = hashPassword(password)
    await this.writeWithBackup('set-diary-password', true)
    return true
  }

  // --- Diaries ---
  getDiaries(password: string): Diary[] {
    if (!this.verifyDiaryPassword(password)) {
      throw new Error('Incorrect password')
    }
    const diaries = this.db?.data?.diaries || []
    return diaries.map((d) => {
      try {
        return { ...d, content: this.decryptDiaryContent(d.content, password) }
      } catch {
        throw new Error('Incorrect password')
      }
    })
  }

  getDiaryByDate(date: string, category: string, password: string): Diary | undefined {
    if (!this.verifyDiaryPassword(password)) {
      throw new Error('Incorrect password')
    }
    const diary = this.db?.data?.diaries.find((d) => d.date === date && d.category === category)
    if (!diary) return undefined
    try {
      return { ...diary, content: this.decryptDiaryContent(diary.content, password) }
    } catch {
      throw new Error('Incorrect password')
    }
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
    const encryptedContent = this.encryptDiaryContent(diaryData.content, password)

    if (existingIndex >= 0) {
      const updatedDiary = {
        ...this.db.data.diaries[existingIndex],
        ...diaryData,
        content: encryptedContent,
        updatedAt: now
      }
      this.db.data.diaries[existingIndex] = updatedDiary
      await this.writeWithBackup('update-diary')
      return { ...updatedDiary, content: diaryData.content }
    } else {
      const newDiary: Diary = {
        id: randomUUID(),
        ...diaryData,
        content: encryptedContent,
        createdAt: now,
        updatedAt: now
      }
      this.db.data.diaries.push(newDiary)
      await this.writeWithBackup('add-diary')
      return { ...newDiary, content: diaryData.content }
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
      await this.writeWithBackup('delete-diary')
      return true
    }
    return false
  }
}

export const dbService = new DatabaseService()
