import { app, shell, BrowserWindow, ipcMain, screen, powerMonitor, dialog } from 'electron'
import { join } from 'path'
import path from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { dbService } from './services/db'
import { notificationService } from './services/notification'
import { normalizeNextTime } from './services/recurrence'
import {
  CreateTaskDTO,
  UpdateTaskDTO,
  CreateDiaryDTO,
  Settings,
  Task,
  Sound,
  DataExportPackage,
  DataTransferResult,
  DataEncryptedExportPackage,
  DataExportRequest,
  DataImportRequest,
  ImageSaveResult
} from '../shared/types'
import { randomUUID, randomBytes, scryptSync, createCipheriv, createDecipheriv } from 'crypto'

let mainWindow: BrowserWindow | null = null;
let saveTimer: NodeJS.Timeout | null = null;
let reminderWindow: BrowserWindow | null = null
let reminderHideTimer: NodeJS.Timeout | null = null
const EXPORT_FILE_NAME = 'task-reminder-export.json'

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

function isValidExportPackage(payload: any): payload is DataExportPackage {
  if (!payload || payload.version !== 1 || !payload.data) return false
  const data = payload.data
  return (
    Array.isArray(data.tasks) &&
    Array.isArray(data.diaries) &&
    Array.isArray(data.categories) &&
    Array.isArray(data.sounds) &&
    typeof data.settings === 'object' &&
    data.settings !== null &&
    Array.isArray(payload.customSoundFiles)
  )
}

function isValidEncryptedExportPackage(payload: any): payload is DataEncryptedExportPackage {
  return (
    payload?.version === 1 &&
    payload?.encrypted === true &&
    typeof payload?.exportedAt === 'string' &&
    typeof payload?.salt === 'string' &&
    typeof payload?.iv === 'string' &&
    typeof payload?.tag === 'string' &&
    typeof payload?.cipherText === 'string'
  )
}

function encryptExportPayload(plainText: string, password: string): DataEncryptedExportPackage {
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const key = scryptSync(password, salt, 32)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return {
    version: 1,
    encrypted: true,
    exportedAt: new Date().toISOString(),
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    cipherText: encrypted.toString('base64')
  }
}

function decryptExportPayload(payload: DataEncryptedExportPackage, password: string): string {
  const salt = Buffer.from(payload.salt, 'base64')
  const iv = Buffer.from(payload.iv, 'base64')
  const tag = Buffer.from(payload.tag, 'base64')
  const cipherText = Buffer.from(payload.cipherText, 'base64')
  const key = scryptSync(password, salt, 32)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(cipherText), decipher.final()]).toString('utf8')
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function showReminderOverlay(task: Task): void {
  if (reminderHideTimer) {
    clearTimeout(reminderHideTimer)
    reminderHideTimer = null
  }

  if (reminderWindow && !reminderWindow.isDestroyed()) {
    reminderWindow.close()
  }

  const width = 380
  const height = 128
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const { workArea } = display
  const x = workArea.x + workArea.width - width - 16
  const y = workArea.y + 16

  reminderWindow = new BrowserWindow({
    width,
    height,
    x,
    y,
    show: false,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: true,
    transparent: false,
    backgroundColor: '#fffdf3',
    webPreferences: {
      sandbox: true
    }
  })

  reminderWindow.setAlwaysOnTop(true, 'screen-saver')
  reminderWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  reminderWindow.webContents.on('will-navigate', (event, url) => {
    const prefix = 'task-reminder://open-task/'
    if (url.startsWith(prefix)) {
      event.preventDefault()
      const taskId = decodeURIComponent(url.slice(prefix.length))
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore()
        mainWindow.show()
        mainWindow.focus()
        mainWindow.webContents.send('reminder:focus-task', { taskId })
      }
      if (reminderWindow && !reminderWindow.isDestroyed()) {
        reminderWindow.close()
      }
    }
  })

  const title = escapeHtml(task.title || '任务提醒')
  const description = escapeHtml(task.description || '时间到了，请及时处理任务。')
  const html = `<!doctype html><html><head><meta charset="UTF-8"><style>html,body{margin:0;padding:0;font-family:"Segoe UI",-apple-system,sans-serif;background:transparent}body{padding:12px}.card{height:104px;background:#fffdf3;border:1px solid #facc15;border-radius:12px;box-shadow:0 10px 30px rgba(2,6,23,.22);padding:12px 14px;box-sizing:border-box;position:relative;cursor:pointer}.close{position:absolute;right:8px;top:6px;border:none;background:transparent;color:#64748b;font-size:16px;line-height:1;padding:2px 4px;cursor:pointer}.close:hover{color:#0f172a}.tag{display:inline-block;font-size:12px;color:#92400e;background:#fef3c7;border-radius:999px;padding:2px 8px;margin-bottom:8px}.title{font-size:15px;font-weight:700;color:#111827;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:22px}.desc{margin-top:6px;font-size:13px;color:#334155;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}</style></head><body><div class="card" id="openCard"><button class="close" id="closeBtn" title="关闭">×</button><div class="tag">任务提醒</div><div class="title">${title}</div><div class="desc">${description}</div></div><script>const closeBtn=document.getElementById('closeBtn');const openCard=document.getElementById('openCard');closeBtn?.addEventListener('click',(e)=>{e.stopPropagation();window.close();});openCard?.addEventListener('click',()=>{window.location.href='task-reminder://open-task/${encodeURIComponent(task.id)}';});</script></body></html>`
  void reminderWindow.loadURL(`data:text/html;charset=UTF-8,${encodeURIComponent(html)}`)

  reminderWindow.once('ready-to-show', () => {
    reminderWindow?.showInactive()
  })

  reminderWindow.on('closed', () => {
    reminderWindow = null
  })

  reminderHideTimer = setTimeout(() => {
    if (reminderWindow && !reminderWindow.isDestroyed()) {
      reminderWindow.close()
    }
    reminderHideTimer = null
  }, 8000)
}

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
    transparent: false,
    backgroundColor: '#ffffff',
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
  mainWindow.on('close', saveWindowState)

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximize-change', true)
  })
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximize-change', false)
  })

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

    showReminderOverlay(task)

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('reminder:trigger', {
        taskId: task.id,
        title: task.title,
        description: task.description || '',
        soundUrl,
        soundId
      })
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

  // Apply initial auto-start setting
  const initialSettings = dbService.getSettings()
  if (app.isPackaged) {
    app.setLoginItemSettings({
      openAtLogin: initialSettings.autoStart || false
    })
  }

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

  ipcMain.handle('window:minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.minimize()
    }
  })

  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow.maximize()
    }
    return mainWindow.isMaximized()
  })

  ipcMain.handle('window:is-maximized', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false
    return mainWindow.isMaximized()
  })
  
  ipcMain.handle('settings:get', () => dbService.getSettings())
  ipcMain.handle('settings:update', async (_, updates: Partial<Settings>) => {
    const newSettings = await dbService.updateSettings(updates)
    
    // Update auto-start if changed
    if (updates.autoStart !== undefined && app.isPackaged) {
      app.setLoginItemSettings({
        openAtLogin: updates.autoStart
      })
    }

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

  ipcMain.handle(
    'diary:image:save-base64',
    async (
      _,
      payload: { dataBase64: string; mime?: string }
    ): Promise<ImageSaveResult> => {
      try {
        const mime = payload?.mime || 'image/jpeg'
        const base64 = payload?.dataBase64?.replace(/^data:[^;]+;base64,/, '')
        if (!base64) {
          return {
            success: false,
            fileName: '',
            filePath: '',
            mime,
            message: '图片数据为空'
          }
        }
        const fs = await import('fs')
        const dir = path.join(dbService.getStorageDir(), 'diary-images')
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
        const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg'
        const fileName = `${Date.now()}-${randomUUID()}.${ext}`
        const filePath = path.join(dir, fileName)
        fs.writeFileSync(filePath, Buffer.from(base64, 'base64'))
        return { success: true, fileName, filePath, mime }
      } catch (e: any) {
        return {
          success: false,
          fileName: '',
          filePath: '',
          mime: payload?.mime || 'image/jpeg',
          message: e?.message || '保存图片失败'
        }
      }
    }
  )

  ipcMain.handle('diary:image:read', async (_, fileName: string) => {
    try {
      const fs = await import('fs')
      const fullPath = path.join(dbService.getStorageDir(), 'diary-images', fileName)
      if (!fs.existsSync(fullPath)) return null
      const buf = fs.readFileSync(fullPath)
      const ext = path.extname(fullPath).toLowerCase()
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg'
      return { mime, dataBase64: buf.toString('base64') }
    } catch {
      return null
    }
  })

  ipcMain.handle('data:export', async (_, payload: DataExportRequest): Promise<DataTransferResult> => {
    try {
      const password = payload?.password?.trim()
      if (!password) {
        return { success: false, message: '导出密码不能为空' }
      }

      const folderRes = await dialog.showOpenDialog({
        title: '选择导出文件夹',
        properties: ['openDirectory', 'createDirectory']
      })
      if (folderRes.canceled || folderRes.filePaths.length === 0) {
        return { success: false, canceled: true, message: '已取消导出' }
      }

      const exportDir = folderRes.filePaths[0]
      const exportFilePath = path.join(exportDir, EXPORT_FILE_NAME)
      const sourceSoundsDir = path.join(dbService.getStorageDir(), 'sounds')
      const targetSoundsDir = path.join(exportDir, 'sounds')
      const fs = await import('fs')

      const snapshot = dbService.getDatabaseSnapshot()
      const customSoundFiles = snapshot.sounds
        .filter((s) => !s.fileName.startsWith('builtin:'))
        .map((s) => s.fileName)

      if (fs.existsSync(targetSoundsDir)) {
        fs.rmSync(targetSoundsDir, { recursive: true, force: true })
      }
      if (customSoundFiles.length > 0) {
        fs.mkdirSync(targetSoundsDir, { recursive: true })
        for (const fileName of customSoundFiles) {
          const src = path.join(sourceSoundsDir, fileName)
          const dest = path.join(targetSoundsDir, fileName)
          if (!fs.existsSync(src)) continue
          fs.copyFileSync(src, dest)
        }
      }

      const exportData: DataExportPackage = {
        version: 1,
        exportedAt: new Date().toISOString(),
        data: snapshot,
        customSoundFiles
      }
      const encryptedPayload = encryptExportPayload(JSON.stringify(exportData), password)
      fs.writeFileSync(exportFilePath, JSON.stringify(encryptedPayload, null, 2), 'utf-8')

      return { success: true, message: '导出成功', filePath: exportFilePath }
    } catch (e: any) {
      return { success: false, message: e?.message || '导出失败' }
    }
  })

  ipcMain.handle('data:import', async (_, payload?: DataImportRequest): Promise<DataTransferResult> => {
    try {
      let filePath = payload?.filePath
      if (!filePath) {
        const fileRes = await dialog.showOpenDialog({
          title: '选择导出文件',
          properties: ['openFile'],
          filters: [{ name: 'Task Reminder Export', extensions: ['json'] }]
        })
        if (fileRes.canceled || fileRes.filePaths.length === 0) {
          return { success: false, canceled: true, message: '已取消导入' }
        }
        filePath = fileRes.filePaths[0]
      }

      const fs = await import('fs')
      const raw = fs.readFileSync(filePath, 'utf-8')
      const parsedRaw = JSON.parse(raw)
      let parsed = parsedRaw

      if (isValidEncryptedExportPackage(parsedRaw)) {
        const password = payload?.password?.trim()
        if (!password) {
          return {
            success: false,
            message: '该备份已加密，请输入导入密码',
            requiresPassword: true,
            filePath
          }
        }
        try {
          parsed = JSON.parse(decryptExportPayload(parsedRaw, password))
        } catch {
          return {
            success: false,
            message: '导入密码错误或文件已损坏',
            requiresPassword: true,
            filePath
          }
        }
      }

      if (!isValidExportPackage(parsed)) {
        return { success: false, message: '导入文件格式不正确' }
      }

      const backupDir = path.dirname(filePath)
      const backupSoundsDir = path.join(backupDir, 'sounds')
      const localSoundsDir = path.join(dbService.getStorageDir(), 'sounds')
      if (fs.existsSync(localSoundsDir)) {
        fs.rmSync(localSoundsDir, { recursive: true, force: true })
      }

      await dbService.replaceDatabase(parsed.data)

      if (parsed.customSoundFiles.length > 0) {
        fs.mkdirSync(localSoundsDir, { recursive: true })
        for (const fileName of parsed.customSoundFiles) {
          const src = path.join(backupSoundsDir, fileName)
          const dest = path.join(localSoundsDir, fileName)
          if (!fs.existsSync(src)) continue
          fs.copyFileSync(src, dest)
        }
      }

      notificationService.triggerCheck()
      return { success: true, message: '导入成功', filePath }
    } catch (e: any) {
      return { success: false, message: e?.message || '导入失败' }
    }
  })

  ipcMain.handle('data:create-restore-point', async (): Promise<DataTransferResult> => {
    try {
      const filePath = await dbService.createRestorePoint('manual')
      if (!filePath) return { success: false, message: '创建恢复点失败' }
      return { success: true, message: '恢复点已创建', filePath }
    } catch (e: any) {
      return { success: false, message: e?.message || '创建恢复点失败' }
    }
  })

  ipcMain.handle('data:restore-latest-point', async (): Promise<DataTransferResult> => {
    try {
      const points = await dbService.listRestorePoints()
      if (points.length === 0) {
        return { success: false, message: '暂无可用恢复点' }
      }
      const latest = points[0]
      await dbService.createRestorePoint('auto-before-restore')
      const ok = await dbService.restoreFromPoint(latest.fileName)
      if (!ok) return { success: false, message: '恢复失败' }
      notificationService.triggerCheck()
      return { success: true, message: '已恢复到最近恢复点', filePath: latest.fileName }
    } catch (e: any) {
      return { success: false, message: e?.message || '恢复失败' }
    }
  })

  ipcMain.handle('data:list-restore-points', async () => {
    try {
      const points = await dbService.listRestorePoints()
      return points
    } catch {
      return []
    }
  })

  ipcMain.handle('data:restore-point', async (_, payload: { fileName: string }): Promise<DataTransferResult> => {
    try {
      if (!payload?.fileName) return { success: false, message: '缺少恢复点文件名' }
      await dbService.createRestorePoint('auto-before-restore')
      const ok = await dbService.restoreFromPoint(payload.fileName)
      if (!ok) return { success: false, message: '恢复失败' }
      notificationService.triggerCheck()
      return { success: true, message: '恢复完成', filePath: payload.fileName }
    } catch (e: any) {
      return { success: false, message: e?.message || '恢复失败' }
    }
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
