import { app, shell, BrowserWindow, ipcMain, screen, powerMonitor, dialog } from 'electron'
import { join } from 'path'
import path from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { dbService } from './services/db'
import { notificationService } from './services/notification'
import { normalizeNextTime } from './services/recurrence'
import { CreateTaskDTO, UpdateTaskDTO, CreateDiaryDTO, Settings, Task, Sound } from '../shared/types'
import { randomUUID } from 'crypto'

let mainWindow: BrowserWindow | null = null;
let saveTimer: NodeJS.Timeout | null = null;

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

function createWindow(): void {
  const settings = dbService.getSettings()
  
  // Calculate safe position
  let x = settings.windowState?.x
  let y = settings.windowState?.y
  let width = settings.windowState?.width || 400
  let height = settings.windowState?.height || 500

  const primaryDisplay = screen.getPrimaryDisplay()
  const { workArea } = primaryDisplay

  // Ensure dimensions do not exceed work area
  width = Math.min(width, workArea.width)
  height = Math.min(height, workArea.height)

  // Auto-reset if window is too large (likely stuck in full screen)
  if (width >= workArea.width || height >= workArea.height) {
    width = 400
    height = 500
    x = undefined
    y = undefined
  }

  // Safety check: if position is invalid or off-screen, center the window
  if (
    x === undefined || 
    y === undefined || 
    x < workArea.x || 
    y < workArea.y || 
    x + width > workArea.x + workArea.width || 
    y + height > workArea.y + workArea.height
  ) {
    // Force center
    x = workArea.x + (workArea.width - width) / 2
    y = workArea.y + (workArea.height - height) / 2
  }

  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: width,
    height: height,
    minWidth: 350,
    minHeight: 400,
    x: Math.round(x),
    y: Math.round(y),
    show: false,
    autoHideMenuBar: true,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false, // Always hide frame for custom UI
    resizable: true, // Allow resizing even when pinned
    ...(process.platform === 'win32' ? { thickFrame: true } : {}),
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      autoplayPolicy: 'no-user-gesture-required'
    }
  })

  // Debounced window state saving
  const saveWindowState = () => {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        const bounds = mainWindow.getBounds()
        dbService.updateSettings({
          windowState: {
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height
          }
        })
      }
    }, 500) // Save after 500ms of inactivity
  }

  mainWindow.on('resize', saveWindowState)
  mainWindow.on('move', saveWindowState)
  // Also save on close to be sure
  mainWindow.on('close', saveWindowState)

  // Apply initial settings
  if (settings.isPinned) {
    mainWindow.setSkipTaskbar(true)
  }

  if (settings.isLocked) {
    mainWindow.setMovable(false)
    mainWindow.setResizable(false)
    mainWindow.setSkipTaskbar(true)
    mainWindow.setAlwaysOnTop(false)
    mainWindow.setVisibleOnAllWorkspaces(true)
  }

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
app.whenReady().then(async () => {
  electronApp.setAppUserModelId('com.taskreminder.app')
  await dbService.init()
  notificationService.setReminderHandler((task) => {
    const sounds = dbService.getSounds()
    const sound = task.soundId ? sounds.find((s) => s.id === task.soundId) : undefined

    let soundUrl: string | undefined
    let soundId: string | undefined
    if (sound) {
      if (sound.fileName.startsWith('builtin:')) {
        soundUrl = sound.fileName
      } else {
        soundId = sound.id
      }
    }

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('reminder:trigger', {
        taskId: task.id,
        title: task.title,
        description: task.description || '',
        soundUrl,
        soundId
      })
    } else {
      shell.beep()
    }

    notificationService.showNotification(task, { silent: Boolean(soundUrl || soundId) })
  })

  notificationService.startScheduler()

  powerMonitor.on('resume', () => {
    notificationService.triggerCheck()
  })

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC Handlers - Window Control
  ipcMain.handle('window:move', (_, { x, y }: { x: number, y: number }) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (dbService.getSettings().isLocked) return
      mainWindow.setPosition(Math.round(x), Math.round(y))
    }
  })

  ipcMain.handle('window:resize', (_, { width, height }: { width: number, height: number }) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (dbService.getSettings().isLocked) return
      mainWindow.setSize(Math.round(width), Math.round(height))
    }
  })

  ipcMain.handle('window:move-delta', (_, { x, y }: { x: number, y: number }) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (dbService.getSettings().isLocked) return
      const [currentX, currentY] = mainWindow.getPosition()
      mainWindow.setPosition(currentX + Math.round(x), currentY + Math.round(y))
    }
  })

  ipcMain.handle('window:resize-delta', (_, { width, height }: { width: number, height: number }) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (dbService.getSettings().isLocked) return
      const [currentWidth, currentHeight] = mainWindow.getSize()
      const newWidth = Math.max(350, currentWidth + Math.round(width)) // Consistent with minWidth
      const newHeight = Math.max(400, currentHeight + Math.round(height)) // Consistent with minHeight
      mainWindow.setSize(newWidth, newHeight)
    }
  })

  ipcMain.handle('window:set-bounds', (_, bounds: Partial<Electron.Rectangle>) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (dbService.getSettings().isLocked) return
      mainWindow.setBounds(bounds)
    }
  })
  
  ipcMain.handle('settings:get', () => dbService.getSettings())
  ipcMain.handle('settings:update', async (_, updates: Partial<Settings>) => {
    const newSettings = await dbService.updateSettings(updates)
    
    // Apply changes immediately to main window
    if (mainWindow) {
      if (updates.isPinned !== undefined) {
        if (updates.isPinned) {
          mainWindow.setSkipTaskbar(true)
          // To toggle frame dynamically requires window recreation in Electron,
          // but we can at least make it behave like a widget.
          // Note: Full frame removal dynamically is tricky, usually requires relaunch.
        } else {
          mainWindow.setSkipTaskbar(false)
        }
      }

      if (updates.isLocked !== undefined) {
        if (updates.isLocked) {
          mainWindow.setMovable(false)
          mainWindow.setResizable(false)
          mainWindow.setSkipTaskbar(true)
          mainWindow.setAlwaysOnTop(false)
          mainWindow.setVisibleOnAllWorkspaces(true)
        } else {
          mainWindow.setMovable(true)
          mainWindow.setResizable(true)
          mainWindow.setVisibleOnAllWorkspaces(false)
        }
      }
    }
    return newSettings
  })

  ipcMain.handle('categories:get', () => dbService.getCategories())
  ipcMain.handle('categories:add', async (_, payload: { name: string; color?: string }) => {
    return dbService.addCategory(payload.name, payload.color || '#64748b')
  })
  ipcMain.handle('categories:rename', async (_, payload: { id: string; name: string }) => {
    return dbService.renameCategory(payload.id, payload.name)
  })
  ipcMain.handle('categories:delete', async (_, id: string) => {
    return dbService.deleteCategory(id)
  })

  ipcMain.handle('sounds:get', () => dbService.getSounds())

  ipcMain.handle('sounds:import', async (_, payload: { sourcePath: string; name?: string }) => {
    const storageDir = dbService.getStorageDir()
    const soundsDir = path.join(storageDir, 'sounds')

    const fs = await import('fs')
    if (!fs.existsSync(soundsDir)) {
      fs.mkdirSync(soundsDir, { recursive: true })
    }

    const ext = path.extname(payload.sourcePath)
    const fileName = `${randomUUID()}${ext || '.mp3'}`
    const destPath = path.join(soundsDir, fileName)

    fs.copyFileSync(payload.sourcePath, destPath)

    const now = new Date().toISOString()
    const sound: Sound = {
      id: randomUUID(),
      name: payload.name || path.basename(payload.sourcePath),
      fileName,
      createdAt: now
    }

    await dbService.addSound(sound)
    return sound
  })

  ipcMain.handle('sounds:pick-file', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [
        {
          name: 'Audio',
          extensions: ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg']
        }
      ]
    })

    if (res.canceled) return null
    return res.filePaths[0] ?? null
  })

  ipcMain.handle('sounds:delete', async (_, id: string) => {
    const sounds = dbService.getSounds()
    const sound = sounds.find((s) => s.id === id)
    if (sound?.fileName?.startsWith('builtin:')) return false
    const ok = await dbService.deleteSound(id)
    if (ok && sound) {
      const fs = await import('fs')
      const p = path.join(dbService.getStorageDir(), 'sounds', sound.fileName)
      if (fs.existsSync(p)) fs.unlinkSync(p)
    }
    return ok
  })

  ipcMain.handle('sounds:read', async (_, id: string) => {
    const sound = dbService.getSounds().find((s) => s.id === id)
    if (!sound) return null
    if (sound.fileName.startsWith('builtin:')) return null

    const fs = await import('fs')
    const soundPath = path.join(dbService.getStorageDir(), 'sounds', sound.fileName)
    if (!fs.existsSync(soundPath)) return null

    const buf = fs.readFileSync(soundPath)
    const ext = path.extname(sound.fileName).toLowerCase()
    const mime =
      ext === '.mp3'
        ? 'audio/mpeg'
        : ext === '.wav'
          ? 'audio/wav'
          : ext === '.ogg'
            ? 'audio/ogg'
            : ext === '.m4a'
              ? 'audio/mp4'
              : ext === '.aac'
                ? 'audio/aac'
                : ext === '.flac'
                  ? 'audio/flac'
                  : 'application/octet-stream'

    return { mime, dataBase64: buf.toString('base64') }
  })

  ipcMain.handle('notification:test', () => {
    const now = new Date().toISOString()
    const task: Task = {
      id: 'test-notification',
      title: '测试提醒',
      description: '如果你看到了这条通知，说明定时提醒能力正常。',
      reminderTime: now,
      isCompleted: false,
      priority: 'low',
      category: '生活',
      createdAt: now
    }

    notificationService.showNotification(task)
    return true
  })

  // IPC Handlers - Tasks
  ipcMain.handle('tasks:get', () => dbService.getTasks())
  ipcMain.handle('tasks:get-one', (_, id: string) => dbService.getTask(id))
  ipcMain.handle('tasks:add', async (_, task: CreateTaskDTO) => {
    if (task.recurrence) {
      if (!task.recurrence.startDate) task.recurrence.startDate = task.reminderTime
      const next = normalizeNextTime(task.recurrence, task.reminderTime)
      if (next) task.reminderTime = next
    }
    return dbService.addTask(task)
  })

  ipcMain.handle(
    'tasks:update',
    async (_, { id, updates }: { id: string; updates: UpdateTaskDTO }) => {
      if (updates.recurrence) {
        const existing = dbService.getTask(id)
        const base =
          (updates.reminderTime as string | undefined) || existing?.reminderTime || new Date().toISOString()

        if (!updates.recurrence.startDate) {
          updates.recurrence.startDate =
            existing?.recurrence?.startDate || (updates.reminderTime as string | undefined) || base
        }

        const next = normalizeNextTime(updates.recurrence, base)
        if (next) updates.reminderTime = next
      }
      return dbService.updateTask(id, updates)
    }
  )
  ipcMain.handle('tasks:delete', (_, id: string) => dbService.deleteTask(id))

  // IPC Handlers - Diaries & Password
  ipcMain.handle('diary:has-password', () => dbService.hasDiaryPassword())
  ipcMain.handle('diary:verify-password', (_, password: string) => dbService.verifyDiaryPassword(password))
  ipcMain.handle('diary:set-password', (_, password: string) => dbService.setDiaryPassword(password))
  
  ipcMain.handle('diary:get-all', (_, password: string) => {
    try {
      return { success: true, data: dbService.getDiaries(password) }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })
  
  ipcMain.handle(
    'diary:get-by-date',
    (_, { date, category, password }: { date: string; category: string; password: string }) => {
    try {
      return { success: true, data: dbService.getDiaryByDate(date, category, password) }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
    }
  )
  
  ipcMain.handle('diary:save', async (_, { diary, password }: { diary: CreateDiaryDTO, password: string }) => {
    try {
      const saved = await dbService.saveDiary(diary, password)
      return { success: true, data: saved }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })
  
  ipcMain.handle('diary:delete', async (_, { id, password }: { id: string, password: string }) => {
    try {
      const deleted = await dbService.deleteDiary(id, password)
      return { success: true, data: deleted }
    } catch (e: any) {
      return { success: false, error: e.message }
    }
  })

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    notificationService.stopScheduler()
    app.quit()
  }
})

app.on('before-quit', () => {
  notificationService.stopScheduler()
})


// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
