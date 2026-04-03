import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import {
  CreateTaskDTO,
  UpdateTaskDTO,
  Task,
  Diary,
  CreateDiaryDTO,
  Settings,
  Category,
  DataTransferResult,
  DataExportRequest,
  DataImportRequest,
  ImageSaveResult
} from '../shared/types'

// Custom APIs for renderer
const api = {
  // Window Control
  moveWindow: (x: number, y: number): Promise<void> => ipcRenderer.invoke('window:move', { x, y }),
  resizeWindowAbs: (width: number, height: number): Promise<void> =>
    ipcRenderer.invoke('window:resize', { width, height }),
  moveWindowDelta: (x: number, y: number): Promise<void> =>
    ipcRenderer.invoke('window:move-delta', { x, y }),
  resizeWindowDelta: (width: number, height: number): Promise<void> =>
    ipcRenderer.invoke('window:resize-delta', { width, height }),
  setBounds: (bounds: Partial<Electron.Rectangle>): Promise<void> =>
    ipcRenderer.invoke('window:set-bounds', bounds),
  minimizeWindow: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: (): Promise<boolean> => ipcRenderer.invoke('window:toggle-maximize'),
  isWindowMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:is-maximized'),

  // Settings
  getSettings: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
  updateSettings: (updates: Partial<Settings>): Promise<Settings> =>
    ipcRenderer.invoke('settings:update', updates),

  testNotification: (): Promise<boolean> => ipcRenderer.invoke('notification:test'),

  // Categories
  getCategories: (): Promise<Category[]> => ipcRenderer.invoke('categories:get'),
  addCategory: (payload: { name: string; color?: string }): Promise<Category> =>
    ipcRenderer.invoke('categories:add', payload),
  renameCategory: (payload: { id: string; name: string }): Promise<Category> =>
    ipcRenderer.invoke('categories:rename', payload),
  deleteCategory: (id: string): Promise<boolean> => ipcRenderer.invoke('categories:delete', id),

  // Sounds
  getSounds: (): Promise<import('../shared/types').Sound[]> => ipcRenderer.invoke('sounds:get'),
  pickSoundFile: (): Promise<string | null> => ipcRenderer.invoke('sounds:pick-file'),
  importSound: (payload: { sourcePath: string; name?: string }): Promise<import('../shared/types').Sound> =>
    ipcRenderer.invoke('sounds:import', payload),
  deleteSound: (id: string): Promise<boolean> => ipcRenderer.invoke('sounds:delete', id),
  readSound: (id: string): Promise<{ mime: string; dataBase64: string } | null> =>
    ipcRenderer.invoke('sounds:read', id),
  exportData: (payload: DataExportRequest): Promise<DataTransferResult> =>
    ipcRenderer.invoke('data:export', payload),
  importData: (payload?: DataImportRequest): Promise<DataTransferResult> =>
    ipcRenderer.invoke('data:import', payload),
  createRestorePoint: (): Promise<DataTransferResult> =>
    ipcRenderer.invoke('data:create-restore-point'),
  restoreLatestPoint: (): Promise<DataTransferResult> =>
    ipcRenderer.invoke('data:restore-latest-point'),
  listRestorePoints: (): Promise<Array<{ fileName: string; createdAt: string }>> =>
    ipcRenderer.invoke('data:list-restore-points'),
  restorePoint: (payload: { fileName: string }): Promise<DataTransferResult> =>
    ipcRenderer.invoke('data:restore-point', payload),

  onReminder: (
    callback: (payload: {
      taskId: string
      title: string
      description: string
      soundUrl?: string
      soundId?: string
    }) => void
  ) => {
    const handler = (
      _: unknown,
      payload: {
        taskId: string
        title: string
        description: string
        soundUrl?: string
        soundId?: string
      }
    ) => callback(payload)
    ipcRenderer.on('reminder:trigger', handler)
    return () => ipcRenderer.off('reminder:trigger', handler)
  },

  // Tasks
  getTasks: (): Promise<Task[]> => ipcRenderer.invoke('tasks:get'),
  getTask: (id: string): Promise<Task | undefined> => ipcRenderer.invoke('tasks:get-one', id),
  addTask: (task: CreateTaskDTO): Promise<Task> => ipcRenderer.invoke('tasks:add', task),
  updateTask: (id: string, updates: UpdateTaskDTO): Promise<Task | null> =>
    ipcRenderer.invoke('tasks:update', { id, updates }),
  deleteTask: (id: string): Promise<boolean> => ipcRenderer.invoke('tasks:delete', id),

  // Diaries
  hasDiaryPassword: (): Promise<boolean> => ipcRenderer.invoke('diary:has-password'),
  verifyDiaryPassword: (password: string): Promise<boolean> =>
    ipcRenderer.invoke('diary:verify-password', password),
  setDiaryPassword: (password: string): Promise<boolean> =>
    ipcRenderer.invoke('diary:set-password', password),
  getDiaries: (password: string): Promise<{ success: boolean; data?: Diary[]; error?: string }> =>
    ipcRenderer.invoke('diary:get-all', password),
  getDiaryByDate: (
    date: string,
    category: string,
    password: string
  ): Promise<{ success: boolean; data?: Diary; error?: string }> =>
    ipcRenderer.invoke('diary:get-by-date', { date, category, password }),
  saveDiary: (
    diary: CreateDiaryDTO,
    password: string
  ): Promise<{ success: boolean; data?: Diary; error?: string }> =>
    ipcRenderer.invoke('diary:save', { diary, password }),
  deleteDiary: (
    id: string,
    password: string
  ): Promise<{ success: boolean; data?: boolean; error?: string }> =>
    ipcRenderer.invoke('diary:delete', { id, password }),
  saveDiaryImageBase64: (payload: {
    dataBase64: string
    mime?: string
  }): Promise<ImageSaveResult> => ipcRenderer.invoke('diary:image:save-base64', payload),
  readDiaryImage: (fileName: string): Promise<{ mime: string; dataBase64: string } | null> =>
    ipcRenderer.invoke('diary:image:read', fileName)
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
