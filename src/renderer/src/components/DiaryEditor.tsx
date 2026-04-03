import { useEditor, EditorContent } from '@tiptap/react'
import BubbleMenuExt from '@tiptap/extension-bubble-menu'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import Underline from '@tiptap/extension-underline'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import ImageExtension from '@tiptap/extension-image'
import Placeholder from '@tiptap/extension-placeholder'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { Button, Input, Select, Space, message, Tooltip, Divider, Modal, Progress } from 'antd'
import {
  BoldOutlined,
  ItalicOutlined,
  StrikethroughOutlined,
  UnorderedListOutlined,
  OrderedListOutlined,
  SaveOutlined,
  LeftOutlined,
  CodeOutlined,
  BlockOutlined,
  MinusOutlined,
  UndoOutlined,
  RedoOutlined,
  ClearOutlined,
  SmileOutlined,
  DownloadOutlined,
  FieldTimeOutlined,
  FontSizeOutlined,
  UnderlineOutlined,
  BgColorsOutlined,
  LinkOutlined,
  PictureOutlined,
  AlignLeftOutlined,
  AlignCenterOutlined,
  AlignRightOutlined,
  MenuOutlined,
  CheckSquareOutlined
} from '@ant-design/icons'
import { useState, useEffect, useRef, useMemo } from 'react'
import { CreateDiaryDTO, Diary } from '../../../shared/types'
import dayjs from 'dayjs'
import TurndownService from 'turndown'

interface DiaryEditorProps {
  date: dayjs.Dayjs
  initialData?: Diary
  defaultCategory?: string
  categories: string[]
  password: string
  onSave: () => void
  onCancel: () => void
}

type SlashCommand = {
  key: string
  group: string
  icon: string
  label: string
  run?: (editor: any) => void
}

const DIARY_IMAGE_PREFIX = 'diary-image://'

const MenuBar = ({
  editor,
  fontSize,
  onFontSizeChange,
  onInsertLink,
  onInsertImage
}: {
  editor: any
  fontSize: number
  onFontSizeChange: (size: number) => void
  onInsertLink: () => void
  onInsertImage: () => void
}) => {
  if (!editor) return null

  return (
    <div className="diary-editor-toolbar flex flex-wrap gap-1 mb-6 p-2 bg-white rounded-xl shadow-sm border border-gray-100 sticky top-0 z-10 w-fit mx-auto">
      <div className="flex items-center gap-1 px-2 py-1 bg-gray-50 border border-gray-200 rounded-lg">
        <FontSizeOutlined className="text-gray-500" />
        <Select
          value={fontSize}
          onChange={onFontSizeChange}
          options={[14, 16, 18, 20, 24].map((size) => ({
            value: size,
            label: `${size}px`
          }))}
          popupMatchSelectWidth={false}
          className="w-[94px]"
          variant="borderless"
        />
      </div>
      <Divider type="vertical" className="h-8 mx-1" />
      <Tooltip title="加粗 (Ctrl+B)">
        <Button
          type={editor.isActive('bold') ? 'primary' : 'text'}
          icon={<BoldOutlined />}
          onClick={() => editor.chain().focus().toggleBold().run()}
        />
      </Tooltip>
      <Tooltip title="斜体 (Ctrl+I)">
        <Button
          type={editor.isActive('italic') ? 'primary' : 'text'}
          icon={<ItalicOutlined />}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        />
      </Tooltip>
      <Tooltip title="下划线 (Ctrl+U)">
        <Button
          type={editor.isActive('underline') ? 'primary' : 'text'}
          icon={<UnderlineOutlined />}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        />
      </Tooltip>
      <Tooltip title="删除线">
        <Button
          type={editor.isActive('strike') ? 'primary' : 'text'}
          icon={<StrikethroughOutlined />}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        />
      </Tooltip>
      <Tooltip title="高亮">
        <Button
          type={editor.isActive('highlight') ? 'primary' : 'text'}
          icon={<BgColorsOutlined />}
          onClick={() => editor.chain().focus().toggleHighlight().run()}
        />
      </Tooltip>
      <Divider type="vertical" className="h-8 mx-2" />
      <Tooltip title="标题 H1">
        <Button
          type={editor.isActive('heading', { level: 1 }) ? 'primary' : 'text'}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          className="font-bold font-serif"
        >
          H1
        </Button>
      </Tooltip>
      <Tooltip title="标题 H2">
        <Button
          type={editor.isActive('heading', { level: 2 }) ? 'primary' : 'text'}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          className="font-bold font-serif"
        >
          H2
        </Button>
      </Tooltip>
      <Tooltip title="标题 H3">
        <Button
          type={editor.isActive('heading', { level: 3 }) ? 'primary' : 'text'}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          className="font-bold font-serif"
        >
          H3
        </Button>
      </Tooltip>
      <Tooltip title="标题 H4">
        <Button
          type={editor.isActive('heading', { level: 4 }) ? 'primary' : 'text'}
          onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
          className="font-bold font-serif"
        >
          H4
        </Button>
      </Tooltip>
      <Divider type="vertical" className="h-8 mx-2" />
      <Tooltip title="无序列表">
        <Button
          type={editor.isActive('bulletList') ? 'primary' : 'text'}
          icon={<UnorderedListOutlined />}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        />
      </Tooltip>
      <Tooltip title="有序列表">
        <Button
          type={editor.isActive('orderedList') ? 'primary' : 'text'}
          icon={<OrderedListOutlined />}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        />
      </Tooltip>
      <Tooltip title="任务列表">
        <Button
          type={editor.isActive('taskList') ? 'primary' : 'text'}
          icon={<CheckSquareOutlined />}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        />
      </Tooltip>
      <Divider type="vertical" className="h-8 mx-2" />
      <Tooltip title="引用块">
        <Button
          type={editor.isActive('blockquote') ? 'primary' : 'text'}
          icon={<BlockOutlined />}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        />
      </Tooltip>
      <Tooltip title="分割线">
        <Button
          type="text"
          icon={<MinusOutlined />}
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        />
      </Tooltip>
      <Tooltip title="行内代码 (Ctrl+E)">
        <Button
          type={editor.isActive('code') ? 'primary' : 'text'}
          icon={<CodeOutlined />}
          onClick={() => editor.chain().focus().toggleCode().run()}
        />
      </Tooltip>
      <Tooltip title="代码块">
        <Button
          type={editor.isActive('codeBlock') ? 'primary' : 'text'}
          icon={<CodeOutlined />}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        />
      </Tooltip>
      <Tooltip title="插入链接">
        <Button
          type={editor.isActive('link') ? 'primary' : 'text'}
          icon={<LinkOutlined />}
          onClick={onInsertLink}
        />
      </Tooltip>
      <Tooltip title="插入图片">
        <Button type="text" icon={<PictureOutlined />} onClick={onInsertImage} />
      </Tooltip>
      <Divider type="vertical" className="h-8 mx-2" />
      <Tooltip title="左对齐">
        <Button
          type={editor.isActive({ textAlign: 'left' }) ? 'primary' : 'text'}
          icon={<AlignLeftOutlined />}
          onClick={() => editor.chain().focus().setTextAlign('left').run()}
        />
      </Tooltip>
      <Tooltip title="居中">
        <Button
          type={editor.isActive({ textAlign: 'center' }) ? 'primary' : 'text'}
          icon={<AlignCenterOutlined />}
          onClick={() => editor.chain().focus().setTextAlign('center').run()}
        />
      </Tooltip>
      <Tooltip title="右对齐">
        <Button
          type={editor.isActive({ textAlign: 'right' }) ? 'primary' : 'text'}
          icon={<AlignRightOutlined />}
          onClick={() => editor.chain().focus().setTextAlign('right').run()}
        />
      </Tooltip>
      <Tooltip title="两端对齐">
        <Button
          type={editor.isActive({ textAlign: 'justify' }) ? 'primary' : 'text'}
          icon={<MenuOutlined />}
          onClick={() => editor.chain().focus().setTextAlign('justify').run()}
        />
      </Tooltip>
      <Divider type="vertical" className="h-8 mx-2" />
      <Tooltip title="撤销 (Ctrl+Z)">
        <Button
          type="text"
          icon={<UndoOutlined />}
          onClick={() => editor.chain().focus().undo().run()}
        />
      </Tooltip>
      <Tooltip title="重做 (Ctrl+Y)">
        <Button
          type="text"
          icon={<RedoOutlined />}
          onClick={() => editor.chain().focus().redo().run()}
        />
      </Tooltip>
      <Tooltip title="清除格式">
        <Button
          type="text"
          icon={<ClearOutlined />}
          onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
        />
      </Tooltip>
    </div>
  )
}

const DiaryEditor: React.FC<DiaryEditorProps> = ({
  date,
  initialData,
  defaultCategory,
  categories,
  password,
  onSave,
  onCancel
}) => {
  const [title, setTitle] = useState(initialData?.title || '')
  const [category, setCategory] = useState<string>(
    initialData?.category || defaultCategory || categories[0] || '生活'
  )
  const [saving, setSaving] = useState(false)
  const [counts, setCounts] = useState({ chars: 0, words: 0 })
  const [fontSize, setFontSize] = useState<number>(() => {
    const saved = Number(localStorage.getItem('diary:font-size') || 16)
    return Number.isFinite(saved) ? saved : 16
  })
  const [showEmoji, setShowEmoji] = useState(false)
  const [wordTarget, setWordTarget] = useState<number>(() => {
    const saved = Number(localStorage.getItem('diary:word-target') || 0)
    return Number.isFinite(saved) ? saved : 0
  })
  const [showImageModal, setShowImageModal] = useState(false)
  const [imageUrl, setImageUrl] = useState('')
  const [showTemplateModal, setShowTemplateModal] = useState(false)
  const [showLinkModal, setShowLinkModal] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const draftPromptedRef = useRef(false)
  const [dragActive, setDragActive] = useState(false)
  const bubbleEl = useMemo(() => {
    const el = document.createElement('div')
    el.className = 'tiptap-bubble'
    el.innerHTML = `
      <button data-action="bold" data-active="false" title="加粗 B"><span class="tiptap-bubble-text-bold">B</span></button>
      <button data-action="italic" data-active="false" title="斜体 I"><span class="tiptap-bubble-text-italic">I</span></button>
      <button data-action="underline" data-active="false" title="下划线 U"><span class="tiptap-bubble-text-underline">U</span></button>
      <span class="tiptap-bubble-divider"></span>
      <button data-action="highlight" data-active="false" title="高亮">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17h7l9-9-7-7-9 9v7Zm2-2v-3.2L12 4.8 15.2 8 8.2 15H5Zm11 2h5v2h-5v-2Z"/></svg>
      </button>
      <button data-action="code" data-active="false" title="行内代码">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8.7 7.3-1.4-1.4L2.2 11l5.1 5.1 1.4-1.4L5 11l3.7-3.7Zm6.6 0L19 11l-3.7 3.7 1.4 1.4 5.1-5.1-5.1-5.1-1.4 1.4Z"/></svg>
      </button>
      <span class="tiptap-bubble-divider"></span>
      <button data-action="link" data-active="false" title="插入链接">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.6 13.4a1 1 0 0 1 0-1.4l2.8-2.8a3 3 0 1 1 4.2 4.2l-2 2a3 3 0 0 1-4.2 0 1 1 0 1 1 1.4-1.4 1 1 0 0 0 1.4 0l2-2a1 1 0 1 0-1.4-1.4L12 13.4a1 1 0 0 1-1.4 0Zm2.8-2.8a1 1 0 0 1 0 1.4l-2.8 2.8a3 3 0 1 1-4.2-4.2l2-2a3 3 0 0 1 4.2 0A1 1 0 1 1 11.2 10a1 1 0 0 0-1.4 0l-2 2a1 1 0 1 0 1.4 1.4l2.8-2.8a1 1 0 0 1 1.4 0Z"/></svg>
      </button>
      <button data-action="unlink" title="移除链接">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5.3 6.7 12 12 1.4-1.4-12-12-1.4 1.4ZM8.4 10.6l-2 2a3 3 0 1 0 4.2 4.2l1.6-1.6-1.4-1.4-1.6 1.6a1 1 0 1 1-1.4-1.4l2-2-1.4-1.4Zm7.2 2.8 2-2a3 3 0 0 0-4.2-4.2l-1.6 1.6 1.4 1.4 1.6-1.6a1 1 0 1 1 1.4 1.4l-2 2 1.4 1.4Z"/></svg>
      </button>
    `
    return el
  }, [])
  const [slashMenu, setSlashMenu] = useState<{ visible: boolean; x: number; y: number; query: string }>({
    visible: false,
    x: 0,
    y: 0,
    query: ''
  })
  const [slashActiveIndex, setSlashActiveIndex] = useState(0)

  const toOptimizedImageDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        const src = typeof reader.result === 'string' ? reader.result : ''
        if (!src) {
          reject(new Error('empty-image'))
          return
        }
        const img = new window.Image()
        img.onload = () => {
          const maxWidth = 1280
          const maxHeight = 1280
          let { width, height } = img
          if (width > maxWidth || height > maxHeight) {
            const ratio = Math.min(maxWidth / width, maxHeight / height)
            width = Math.round(width * ratio)
            height = Math.round(height * ratio)
          }
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const ctx = canvas.getContext('2d')
          if (!ctx) {
            reject(new Error('canvas-failed'))
            return
          }
          ctx.drawImage(img, 0, 0, width, height)
          resolve(canvas.toDataURL('image/jpeg', 0.82))
        }
        img.onerror = () => reject(new Error('image-load-failed'))
        img.src = src
      }
      reader.onerror = () => reject(new Error('read-image-failed'))
      reader.readAsDataURL(file)
    })
  }

  const runSlashCommand = (command: SlashCommand) => {
    if (!editor) return
    const from = editor.state.selection.from
    const textBefore = editor.state.doc.textBetween(Math.max(0, from - 50), from, '\n', '\n')
    const match = textBefore.match(/(?:^|\s)\/([^\s\/]*)$/)
    if (match) {
      const removeLen = match[0].length
      editor.chain().focus().deleteRange({ from: from - removeLen, to: from }).run()
    }
    if (command.key === 'insert-link') {
      openLinkModal()
    } else if (command.key === 'insert-image') {
      setShowImageModal(true)
    } else if (command.key === 'tpl-daily') {
      insertTemplate('daily')
    } else if (command.key === 'tpl-review') {
      insertTemplate('review')
    } else {
      command.run?.(editor)
    }
    setSlashMenu((prev) => ({ ...prev, visible: false }))
    setSlashActiveIndex(0)
  }

  const slashCommands: SlashCommand[] = [
    {
      key: 'h1',
      group: '标题',
      icon: 'H1',
      label: '标题 1',
      run: (ed) => ed.chain().focus().toggleHeading({ level: 1 }).run()
    },
    {
      key: 'h2',
      group: '标题',
      icon: 'H2',
      label: '标题 2',
      run: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run()
    },
    {
      key: 'h3',
      group: '标题',
      icon: 'H3',
      label: '标题 3',
      run: (ed) => ed.chain().focus().toggleHeading({ level: 3 }).run()
    },
    {
      key: 'list-ul',
      group: '列表',
      icon: '•',
      label: '无序列表',
      run: (ed) => ed.chain().focus().toggleBulletList().run()
    },
    {
      key: 'list-ol',
      group: '列表',
      icon: '1.',
      label: '有序列表',
      run: (ed) => ed.chain().focus().toggleOrderedList().run()
    },
    {
      key: 'task',
      group: '列表',
      icon: '☑',
      label: '任务列表',
      run: (ed) => ed.chain().focus().toggleTaskList().run()
    },
    {
      key: 'quote',
      group: '块',
      icon: '❝',
      label: '引用块',
      run: (ed) => ed.chain().focus().toggleBlockquote().run()
    },
    {
      key: 'code',
      group: '块',
      icon: '</>',
      label: '代码块',
      run: (ed) => ed.chain().focus().toggleCodeBlock().run()
    },
    {
      key: 'hr',
      group: '块',
      icon: '—',
      label: '分割线',
      run: (ed) => ed.chain().focus().setHorizontalRule().run()
    },
    {
      key: 'insert-link',
      group: '插入',
      icon: '🔗',
      label: '插入链接'
    },
    {
      key: 'insert-image',
      group: '插入',
      icon: '🖼',
      label: '插入图片'
    },
    {
      key: 'tpl-daily',
      group: '模板',
      icon: '📝',
      label: '今日记录模板'
    },
    {
      key: 'tpl-review',
      group: '模板',
      icon: '📊',
      label: '复盘模板'
    }
  ]

  const visibleSlashCommands = slashCommands.filter((c) =>
    c.label.toLowerCase().includes((slashMenu.query || '').toLowerCase())
  )

  const editor = useEditor({
    extensions: [
      StarterKit,
      BubbleMenuExt.configure({ element: bubbleEl }),
      Underline,
      Highlight,
      Link.configure({ openOnClick: false, autolink: true, defaultProtocol: 'https' }),
      ImageExtension,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: '开始记录今天的心情、灵感和想法…' }),
      TextAlign.configure({ types: ['heading', 'paragraph'] })
    ],
    content: initialData?.content || '<p></p>',
    editorProps: {
      attributes: {
        class: 'prose prose-indigo prose-lg mx-auto focus:outline-none min-h-[60vh] pb-20 diary-editor-content'
      },
      handlePaste: (_view, event) => {
        const imageFile = Array.from(event.clipboardData?.files || []).find((f) =>
          f.type.startsWith('image/')
        )
        if (imageFile) {
          event.preventDefault()
          void toOptimizedImageDataUrl(imageFile)
            .then((src) => {
              editor?.chain().focus().setImage({ src }).run()
            })
            .catch(() => {
              message.error('图片粘贴失败')
            })
          return true
        }
        const text = event.clipboardData?.getData('text/plain')
        if (text) {
          event.preventDefault()
          _view.dispatch(_view.state.tr.insertText(text))
          return true
        }
        return false
      }
    }
  })

  const insertTimestamp = () => {
    if (!editor) return
    const now = new Date()
    const text = `${now.getHours().toString().padStart(2, '0')}:${now
      .getMinutes()
      .toString()
      .padStart(2, '0')} `
    editor.chain().focus().insertContent(text).run()
  }

  const insertTemplate = (type: 'daily' | 'review') => {
    if (!editor) return
    if (type === 'daily') {
      editor
        .chain()
        .focus()
        .insertContent(
          `<h2>今日重点</h2><ul><li></li><li></li></ul><h2>事件记录</h2><p></p><h2>感受与反思</h2><blockquote><p></p></blockquote><h2>明日计划</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p></p></div></li></ul>`
        )
        .run()
    } else {
      editor
        .chain()
        .focus()
        .insertContent(
          `<h2>本周成果</h2><ul><li></li><li></li></ul><h2>问题与阻碍</h2><ul><li></li></ul><h2>经验沉淀</h2><blockquote><p></p></blockquote><h2>下周行动</h2><ol><li></li><li></li></ol>`
        )
        .run()
    }
    setShowTemplateModal(false)
  }

  const persistInlineImagesToStorage = async (contentHtml: string): Promise<string> => {
    const parser = new DOMParser()
    const doc = parser.parseFromString(contentHtml, 'text/html')
    const images = Array.from(doc.querySelectorAll('img'))
    for (const img of images) {
      const src = img.getAttribute('src') || ''
      if (!src.startsWith('data:image/')) continue
      const base64 = src.includes(',') ? src.slice(src.indexOf(',') + 1) : ''
      const mime = src.match(/^data:([^;]+);base64,/)?.[1] || 'image/jpeg'
      if (!base64) continue
      const result = await window.api.saveDiaryImageBase64({ dataBase64: base64, mime })
      if (result.success && result.fileName) {
        img.setAttribute('src', `${DIARY_IMAGE_PREFIX}${result.fileName}`)
      }
    }
    return doc.body.innerHTML
  }

  const hydrateStoredImagesToDataUrl = async (contentHtml: string): Promise<string> => {
    const parser = new DOMParser()
    const doc = parser.parseFromString(contentHtml, 'text/html')
    const images = Array.from(doc.querySelectorAll('img'))
    for (const img of images) {
      const src = img.getAttribute('src') || ''
      if (!src.startsWith(DIARY_IMAGE_PREFIX)) continue
      const fileName = src.replace(DIARY_IMAGE_PREFIX, '').trim()
      if (!fileName) continue
      const result = await window.api.readDiaryImage(fileName)
      if (result?.dataBase64) {
        img.setAttribute('src', `data:${result.mime};base64,${result.dataBase64}`)
      }
    }
    return doc.body.innerHTML
  }

  useEffect(() => {
    if (!editor) return
    const handler = (e: Event) => {
      const target = e.target as HTMLElement
      const btn = target.closest('[data-action]') as HTMLElement | null
      if (!btn) return
      const action = btn.getAttribute('data-action')
      if (action === 'bold') editor.chain().focus().toggleBold().run()
      if (action === 'italic') editor.chain().focus().toggleItalic().run()
      if (action === 'underline') editor.chain().focus().toggleUnderline().run()
      if (action === 'highlight') editor.chain().focus().toggleHighlight().run()
      if (action === 'code') editor.chain().focus().toggleCode().run()
      if (action === 'link') openLinkModal()
      if (action === 'unlink') editor.chain().focus().unsetLink().run()
    }
    bubbleEl.addEventListener('click', handler)
    return () => bubbleEl.removeEventListener('click', handler)
  }, [editor, bubbleEl])

  useEffect(() => {
    if (!editor) return
    const refresh = () => {
      const bold = bubbleEl.querySelector('[data-action="bold"]') as HTMLElement | null
      const italic = bubbleEl.querySelector('[data-action="italic"]') as HTMLElement | null
      const underline = bubbleEl.querySelector('[data-action="underline"]') as HTMLElement | null
      const highlight = bubbleEl.querySelector('[data-action="highlight"]') as HTMLElement | null
      const code = bubbleEl.querySelector('[data-action="code"]') as HTMLElement | null
      const link = bubbleEl.querySelector('[data-action="link"]') as HTMLElement | null
      if (bold) bold.setAttribute('data-active', String(!!editor.isActive('bold')))
      if (italic) italic.setAttribute('data-active', String(!!editor.isActive('italic')))
      if (underline) underline.setAttribute('data-active', String(!!editor.isActive('underline')))
      if (highlight) highlight.setAttribute('data-active', String(!!editor.isActive('highlight')))
      if (code) code.setAttribute('data-active', String(!!editor.isActive('code')))
      if (link) link.setAttribute('data-active', String(!!editor.isActive('link')))
    }
    refresh()
    editor.on('selectionUpdate', refresh)
    editor.on('update', refresh)
    return () => {
      editor.off('selectionUpdate', refresh)
      editor.off('update', refresh)
    }
  }, [editor, bubbleEl])
  const exportHTML = () => {
    if (!editor) return
    const html = editor.getHTML()
    const titleSafe = (title || '日记').replace(/[\\/:*?"<>|]/g, '_')
    const filename = `${date.format('YYYY-MM-DD')}-${titleSafe}.html`
    const doc = `<!doctype html><html><head><meta charset="utf-8"><title>${titleSafe}</title><meta name="viewport" content="width=device-width,initial-scale=1"/><style>body{font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;padding:24px;max-width:800px;margin:0 auto;line-height:1.6}h1,h2,h3,h4{margin:1em 0 .6em}blockquote{border-left:3px solid #c7d2fe;padding:.25rem 0 .25rem 1rem;background:#f8fafc;color:#334155}pre{background:#0f172a;color:#e2e8f0;padding:.75rem 1rem;border-radius:.5rem;overflow:auto}code{background:#f1f5f9;color:#0f172a;padding:.1rem .35rem;border-radius:.25rem}</style></head><body><h1>${titleSafe}</h1><div><em>${date.format(
      'YYYY年MM月DD日 dddd'
    )}</em></div><hr/>${html}</body></html>`
    const blob = new Blob([doc], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    message.success('已导出为 HTML')
  }

  const exportMarkdown = () => {
    if (!editor) return
    const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' })
    const markdown = turndown.turndown(editor.getHTML())
    const titleSafe = (title || '日记').replace(/[\\/:*?"<>|]/g, '_')
    const filename = `${date.format('YYYY-MM-DD')}-${titleSafe}.md`
    const blob = new Blob([`# ${titleSafe}\n\n${markdown}`], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    message.success('已导出为 Markdown')
  }

  const openLinkModal = () => {
    const current = editor?.getAttributes('link')?.href || ''
    setLinkUrl(current)
    setShowLinkModal(true)
  }

  const clearCurrentDraft = () => {
    const key = `diary:draft:${date.format('YYYY-MM-DD')}:${category}`
    try {
      localStorage.removeItem(key)
      message.success('已清除当前草稿')
    } catch {
      message.error('清除草稿失败')
    }
  }

  const applyLink = () => {
    if (!editor) return
    const trimmed = linkUrl.trim()
    if (!trimmed) {
      editor.chain().focus().unsetLink().run()
      setShowLinkModal(false)
      return
    }
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    editor.chain().focus().setLink({ href: normalized }).run()
    setShowLinkModal(false)
  }

  const applyImage = () => {
    if (!editor) return
    const trimmed = imageUrl.trim()
    if (!trimmed) return
    editor.chain().focus().setImage({ src: trimmed }).run()
    setImageUrl('')
    setShowImageModal(false)
  }

  useEffect(() => {
    if (!editor) return
    let disposed = false
    if (initialData) {
      setTitle(initialData.title || '')
      setCategory(initialData.category)
      if (initialData.content) {
        void hydrateStoredImagesToDataUrl(initialData.content).then((hydrated) => {
          if (disposed) return
          if (editor.getHTML() !== hydrated) {
            editor.commands.setContent(hydrated)
          }
        })
      }
      return
    }

    setTitle('')
    setCategory(defaultCategory || categories[0] || '生活')
    if (editor.getHTML() !== '<p></p>') {
      editor.commands.setContent('<p></p>')
    }
    setCounts({ chars: 0, words: 0 })
    return () => {
      disposed = true
    }
  }, [initialData, editor, defaultCategory])

  useEffect(() => {
    if (!editor) return
    const key = `diary:draft:${date.format('YYYY-MM-DD')}:${category}`
    const onUpdate = () => {
      const txt = editor.getText() || ''
      const words = txt.trim().split(/\s+/).filter(Boolean).length
      setCounts({ chars: txt.length, words })
      const payload = {
        title,
        content: editor.getHTML(),
        updatedAt: new Date().toISOString()
      }
      try {
        localStorage.setItem(key, JSON.stringify(payload))
      } catch {}
    }
    onUpdate()
    editor.on('update', onUpdate)
    return () => {
      editor.off('update', onUpdate)
    }
  }, [editor, title, date, category])

  useEffect(() => {
    if (!editor || initialData) return
    const key = `diary:draft:${date.format('YYYY-MM-DD')}:${category}`
    try {
      const raw = localStorage.getItem(key)
      if (raw && !draftPromptedRef.current && (editor.getText() || '').trim().length === 0) {
        draftPromptedRef.current = true
        const draft = JSON.parse(raw) as { title?: string; content?: string; updatedAt?: string }
        Modal.confirm({
          title: '检测到未提交的草稿',
          content: '是否恢复上次编辑内容？',
          okText: '恢复',
          cancelText: '忽略',
          onOk: () => {
            if (draft.title !== undefined) setTitle(draft.title)
            if (draft.content) editor.commands.setContent(draft.content)
          }
        })
      }
    } catch {}
  }, [editor, date, category, initialData])

  useEffect(() => {
    if (!editor) return
    const updateSlashMenu = () => {
      const from = editor.state.selection.from
      const $from = editor.state.selection.$from
      const textBefore = editor.state.doc.textBetween($from.start(), from, '\n', '\n')
      const match = textBefore.match(/(?:^|\s)\/([^\s\/]*)$/)
      if (!match) {
        setSlashMenu((prev) => ({ ...prev, visible: false, query: '' }))
        return
      }
      const query = match[1] || ''
      const coords = editor.view.coordsAtPos(from)
      setSlashMenu({
        visible: true,
        x: coords.left,
        y: coords.bottom + 6,
        query
      })
      setSlashActiveIndex(0)
    }
    editor.on('update', updateSlashMenu)
    editor.on('selectionUpdate', updateSlashMenu)
    return () => {
      editor.off('update', updateSlashMenu)
      editor.off('selectionUpdate', updateSlashMenu)
    }
  }, [editor])

  useEffect(() => {
    draftPromptedRef.current = false
  }, [date, category])

  useEffect(() => {
    localStorage.setItem('diary:font-size', String(fontSize))
  }, [fontSize])

  useEffect(() => {
    localStorage.setItem('diary:word-target', String(wordTarget || 0))
  }, [wordTarget])

  const handleSave = async () => {
    if (!title.trim()) {
      message.warning('请输入日记标题')
      return
    }

    if (!editor) return

    setSaving(true)
    try {
      const diaryData: CreateDiaryDTO = {
        title,
        content: await persistInlineImagesToStorage(editor.getHTML()),
        date: date.format('YYYY-MM-DD'),
        category
      }

      const res = await window.api.saveDiary(diaryData, password)
      if (res.success) {
        message.success('日记保存成功')
        try {
          const key = `diary:draft:${date.format('YYYY-MM-DD')}:${category}`
          localStorage.removeItem(key)
        } catch {}
        onSave()
      } else {
        message.error(res.error || '保存失败')
      }
    } catch (error) {
      console.error(error)
      message.error('保存出错')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="diary-editor-shell flex flex-col h-full bg-white max-w-4xl mx-auto w-full shadow-2xl rounded-2xl overflow-hidden my-4 border border-gray-100">
      {/* Header */}
      <div className="flex justify-between items-center px-8 py-4 bg-gray-50/50 border-b border-gray-100">
        <Space size="middle">
          <Button
            type="text"
            icon={<LeftOutlined />}
            onClick={onCancel}
            className="text-gray-500 hover:text-gray-800 hover:bg-gray-200"
          >
            返回
          </Button>
          <div className="flex flex-col">
            <span className="text-xs text-gray-400 font-medium uppercase tracking-wider">
              {date.format('dddd')}
            </span>
            <span className="text-gray-700 font-semibold">{date.format('YYYY年MM月DD日')}</span>
          </div>
        </Space>
        <Space>
          <Select
            value={category}
            onChange={setCategory}
            options={categories.map((c) => ({ value: c, label: c }))}
            bordered={false}
            className="bg-white rounded-md shadow-sm"
            popupMatchSelectWidth={false}
          />
          <Button
            type="primary"
            icon={<SaveOutlined />}
            onClick={handleSave}
            loading={saving}
            className="shadow-md shadow-indigo-200"
          >
            保存日记
          </Button>
        </Space>
      </div>

      {/* Editor Area */}
      <div
        className="flex-1 overflow-y-auto px-8 py-10 custom-scrollbar relative"
        onKeyDown={(e) => {
          if (slashMenu.visible && visibleSlashCommands.length > 0) {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setSlashActiveIndex((prev) => (prev + 1) % visibleSlashCommands.length)
              return
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              setSlashActiveIndex((prev) =>
                prev === 0 ? visibleSlashCommands.length - 1 : prev - 1
              )
              return
            }
            if (e.key === 'Enter') {
              e.preventDefault()
              runSlashCommand(visibleSlashCommands[slashActiveIndex] || visibleSlashCommands[0])
              return
            }
            if (e.key === 'Escape') {
              e.preventDefault()
              setSlashMenu((prev) => ({ ...prev, visible: false }))
              return
            }
          }
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault()
            void handleSave()
          }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault()
            openLinkModal()
          }
        }}
      >
        <div className="max-w-2xl mx-auto">
          <Input
            placeholder="日记标题"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            bordered={false}
            className="text-4xl font-bold mb-8 px-0 text-gray-800 placeholder-gray-300"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <MenuBar
              editor={editor}
              fontSize={fontSize}
              onFontSizeChange={setFontSize}
              onInsertLink={openLinkModal}
              onInsertImage={() => setShowImageModal(true)}
            />
            <div className="flex flex-wrap items-center gap-1 diary-editor-actions">
              <Select
                value={wordTarget || undefined}
                placeholder="目标字数"
                onChange={(v) => setWordTarget(Number(v) || 0)}
                options={[0, 200, 500, 1000, 1500].map((v) => ({
                  value: v,
                  label: v === 0 ? '无' : `${v}`
                }))}
                className="w-[96px]"
                popupMatchSelectWidth={false}
              />
              <Tooltip title="插入时间戳">
                <Button type="text" icon={<FieldTimeOutlined />} onClick={insertTimestamp} />
              </Tooltip>
              <Tooltip title="插入表情">
                <Button type="text" icon={<SmileOutlined />} onClick={() => setShowEmoji(true)} />
              </Tooltip>
              <Tooltip title="插入模板">
                <Button type="text" icon={<BlockOutlined />} onClick={() => setShowTemplateModal(true)} />
              </Tooltip>
              <Tooltip title="导出为 HTML">
                <Button type="text" icon={<DownloadOutlined />} onClick={exportHTML} />
              </Tooltip>
              <Tooltip title="导出为 Markdown">
                <Button type="text" icon={<DownloadOutlined />} onClick={exportMarkdown} />
              </Tooltip>
              <Tooltip title="清除当前草稿">
                <Button type="text" icon={<ClearOutlined />} onClick={clearCurrentDraft} />
              </Tooltip>
            </div>
          </div>
          <div
            className={`diary-editor-root relative transition-all ${dragActive ? 'ring-2 ring-indigo-300 ring-offset-2 rounded-lg bg-indigo-50/30' : ''}`}
            style={{ ['--diary-editor-font-size' as any]: `${fontSize}px` }}
            onDragOver={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragActive(false)
              const files = Array.from(e.dataTransfer.files || []).filter((f) =>
                f.type.startsWith('image/')
              )
              files.forEach((file) => {
                void toOptimizedImageDataUrl(file)
                  .then((src) => {
                    editor?.chain().focus().setImage({ src }).run()
                  })
                  .catch(() => {
                    message.error('图片插入失败')
                  })
              })
            }}
          >
            <EditorContent editor={editor} />
            {dragActive && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center text-indigo-600 text-sm font-medium">
                松开鼠标即可插入图片
              </div>
            )}
            {slashMenu.visible && visibleSlashCommands.length > 0 && (
              <div
                className="slash-menu fixed z-[1200] w-56 rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden"
                style={{ left: slashMenu.x, top: slashMenu.y }}
              >
                {visibleSlashCommands.slice(0, 8).map((item, index) => (
                  <div key={item.key}>
                    {(index === 0 ||
                      item.group !== visibleSlashCommands.slice(0, 8)[index - 1].group) && (
                      <div className="slash-menu-group">{item.group}</div>
                    )}
                    <button
                      className={`slash-menu-item ${index === slashActiveIndex ? 'is-active' : ''}`}
                      onMouseDown={(e) => {
                        e.preventDefault()
                        runSlashCommand(item)
                      }}
                    >
                      <span className="slash-menu-icon">{item.icon}</span>
                      <span className="slash-menu-label">{item.label}</span>
                    </button>
                  </div>
                ))}
                <div className="slash-menu-hint">↑↓ 选择 · Enter 确认 · Esc 关闭</div>
              </div>
            )}
          </div>
          <div className="text-xs text-gray-400 mt-4 text-right">
            {counts.words} 词 · {counts.chars} 字符
            {wordTarget > 0 && (
              <span className="ml-2">
                · 目标 {wordTarget}（{Math.min(100, Math.round((counts.words / wordTarget) * 100))}%）
              </span>
            )}
          </div>
          {wordTarget > 0 && (
            <Progress
              percent={Math.min(100, Math.round((counts.words / wordTarget) * 100))}
              showInfo={false}
              size="small"
              strokeColor="#6366f1"
              className="mt-2"
            />
          )}
        </div>
      </div>
      <Modal
        open={showEmoji}
        title="选择表情"
        onCancel={() => setShowEmoji(false)}
        footer={null}
        width={360}
      >
        <div className="flex flex-wrap gap-2 text-2xl">
          {['😀','😂','😊','😍','🤔','😴','😢','😡','👍','🎉','✨','🌟','🌈','🌧️','☕','📚','📝','💡','❤️','🌙'].map((e) => (
            <button
              key={e}
              onClick={() => {
                editor?.chain().focus().insertContent(e).run()
                setShowEmoji(false)
              }}
              style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}
              aria-label={e}
            >
              {e}
            </button>
          ))}
        </div>
      </Modal>
      <Modal
        open={showLinkModal}
        title="插入链接"
        onCancel={() => setShowLinkModal(false)}
        onOk={applyLink}
        okText="应用"
        cancelText="取消"
      >
        <Input
          value={linkUrl}
          onChange={(e) => setLinkUrl(e.target.value)}
          placeholder="https://example.com"
          onPressEnter={(e) => {
            e.preventDefault()
            applyLink()
          }}
        />
      </Modal>
      <Modal
        open={showImageModal}
        title="插入图片 URL"
        onCancel={() => setShowImageModal(false)}
        onOk={applyImage}
        okText="插入"
        cancelText="取消"
      >
        <Input
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
          placeholder="https://example.com/image.png"
          onPressEnter={(e) => {
            e.preventDefault()
            applyImage()
          }}
        />
      </Modal>
      <Modal
        open={showTemplateModal}
        title="选择写作模板"
        onCancel={() => setShowTemplateModal(false)}
        footer={null}
        width={480}
      >
        <div className="grid grid-cols-1 gap-3">
          <button
            className="text-left border border-gray-200 rounded-lg p-3 hover:border-indigo-300 hover:bg-indigo-50 transition"
            onClick={() => insertTemplate('daily')}
          >
            <div className="text-sm font-semibold text-gray-800">今日记录模板</div>
            <div className="text-xs text-gray-500 mt-1">今日重点、事件记录、感受反思、明日计划</div>
          </button>
          <button
            className="text-left border border-gray-200 rounded-lg p-3 hover:border-indigo-300 hover:bg-indigo-50 transition"
            onClick={() => insertTemplate('review')}
          >
            <div className="text-sm font-semibold text-gray-800">复盘模板</div>
            <div className="text-xs text-gray-500 mt-1">成果、问题、经验沉淀、下周行动</div>
          </button>
        </div>
      </Modal>
    </div>
  )
}

export default DiaryEditor
