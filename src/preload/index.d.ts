import { ElectronAPI } from '@electron-toolkit/preload'
import {
  Task,
  CreateTaskDTO,
  UpdateTaskDTO,
  Diary,
  CreateDiaryDTO,
  Settings,
  Sound,
  Category,
  DataTransferResult,
  DataExportRequest,
  DataImportRequest,
  ImageSaveResult
} from '../shared/types'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      moveWindow: (x: number, y: number) => Promise<void>
      resizeWindowAbs: (width: number, height: number) => Promise<void>
      moveWindowDelta: (x: number, y: number) => Promise<void>
      resizeWindowDelta: (width: number, height: number) => Promise<void>
      setBounds: (bounds: Partial<Electron.Rectangle>) => Promise<void>
      minimizeWindow: () => Promise<void>
      toggleMaximizeWindow: () => Promise<boolean>
      isWindowMaximized: () => Promise<boolean>

      getSettings: () => Promise<Settings>
      updateSettings: (updates: Partial<Settings>) => Promise<Settings>

      testNotification: () => Promise<boolean>

      getCategories: () => Promise<Category[]>
      addCategory: (payload: { name: string; color?: string }) => Promise<Category>
      renameCategory: (payload: { id: string; name: string }) => Promise<Category>
      deleteCategory: (id: string) => Promise<boolean>

      getSounds: () => Promise<Sound[]>
      pickSoundFile: () => Promise<string | null>
      importSound: (payload: { sourcePath: string; name?: string }) => Promise<Sound>
      deleteSound: (id: string) => Promise<boolean>
      readSound: (id: string) => Promise<{ mime: string; dataBase64: string } | null>
      exportData: (payload: DataExportRequest) => Promise<DataTransferResult>
      importData: (payload?: DataImportRequest) => Promise<DataTransferResult>
      createRestorePoint: () => Promise<DataTransferResult>
      restoreLatestPoint: () => Promise<DataTransferResult>
      listRestorePoints: () => Promise<Array<{ fileName: string; createdAt: string }>>
      restorePoint: (payload: { fileName: string }) => Promise<DataTransferResult>

      onReminder: (
        callback: (payload: {
          taskId: string
          title: string
          description: string
          soundUrl?: string
          soundId?: string
        }) => void
      ) => () => void

      getTasks: () => Promise<Task[]>
      getTask: (id: string) => Promise<Task | undefined>
      addTask: (task: CreateTaskDTO) => Promise<Task>
      updateTask: (id: string, updates: UpdateTaskDTO) => Promise<Task | null>
      deleteTask: (id: string) => Promise<boolean>

      hasDiaryPassword: () => Promise<boolean>
      verifyDiaryPassword: (password: string) => Promise<boolean>
      setDiaryPassword: (password: string) => Promise<boolean>
      getDiaries: (
        password: string
      ) => Promise<{ success: boolean; data?: Diary[]; error?: string }>
      getDiaryByDate: (
        date: string,
        category: string,
        password: string
      ) => Promise<{ success: boolean; data?: Diary; error?: string }>
      saveDiary: (
        diary: CreateDiaryDTO,
        password: string
      ) => Promise<{ success: boolean; data?: Diary; error?: string }>
      deleteDiary: (
        id: string,
        password: string
      ) => Promise<{ success: boolean; data?: boolean; error?: string }>
      saveDiaryImageBase64: (payload: {
        dataBase64: string
        mime?: string
      }) => Promise<ImageSaveResult>
      readDiaryImage: (fileName: string) => Promise<{ mime: string; dataBase64: string } | null>
    }
  }
}
