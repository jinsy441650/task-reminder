import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Button, Input, Select, Space, message, Tooltip, Divider } from 'antd'
import {
  BoldOutlined,
  ItalicOutlined,
  StrikethroughOutlined,
  UnorderedListOutlined,
  OrderedListOutlined,
  SaveOutlined,
  LeftOutlined
} from '@ant-design/icons'
import { useState, useEffect } from 'react'
import { CreateDiaryDTO, Diary } from '../../../shared/types'
import dayjs from 'dayjs'

interface DiaryEditorProps {
  date: dayjs.Dayjs
  initialData?: Diary
  defaultCategory?: string
  categories: string[]
  password: string
  onSave: () => void
  onCancel: () => void
}

const MenuBar = ({ editor }: { editor: any }) => {
  if (!editor) return null

  return (
    <div className="flex gap-1 mb-6 p-2 bg-white rounded-lg shadow-sm border border-gray-100 sticky top-0 z-10 w-fit mx-auto">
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
      <Tooltip title="删除线">
        <Button
          type={editor.isActive('strike') ? 'primary' : 'text'}
          icon={<StrikethroughOutlined />}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        />
      </Tooltip>
      <Divider type="vertical" className="h-8 mx-2" />
      <Tooltip title="大标题">
        <Button
          type={editor.isActive('heading', { level: 1 }) ? 'primary' : 'text'}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          className="font-bold font-serif"
        >
          H1
        </Button>
      </Tooltip>
      <Tooltip title="小标题">
        <Button
          type={editor.isActive('heading', { level: 2 }) ? 'primary' : 'text'}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          className="font-bold font-serif"
        >
          H2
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

  const editor = useEditor({
    extensions: [StarterKit],
    content: initialData?.content || '<p>今天发生了什么有趣的事...</p>',
    editorProps: {
      attributes: {
        class: 'prose prose-indigo prose-lg mx-auto focus:outline-none min-h-[60vh] pb-20'
      }
    }
  })

  useEffect(() => {
    if (!editor) return
    if (initialData) {
      setTitle(initialData.title || '')
      setCategory(initialData.category)
      if (initialData.content && editor.getHTML() !== initialData.content) {
        editor.commands.setContent(initialData.content)
      }
      return
    }

    setTitle('')
    setCategory(defaultCategory || categories[0] || '生活')
    if (editor.getHTML() !== '<p>今天发生了什么有趣的事...</p>') {
      editor.commands.setContent('<p>今天发生了什么有趣的事...</p>')
    }
  }, [initialData, editor, defaultCategory])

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
        content: editor.getHTML(),
        date: date.format('YYYY-MM-DD'),
        category
      }

      const res = await window.api.saveDiary(diaryData, password)
      if (res.success) {
        message.success('日记保存成功')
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
    <div className="flex flex-col h-full bg-white max-w-4xl mx-auto w-full shadow-2xl rounded-2xl overflow-hidden my-4 border border-gray-100">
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
      <div className="flex-1 overflow-y-auto px-8 py-10 custom-scrollbar relative">
        <div className="max-w-2xl mx-auto">
          <Input
            placeholder="日记标题"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            bordered={false}
            className="text-4xl font-bold mb-8 px-0 text-gray-800 placeholder-gray-300"
          />
          <MenuBar editor={editor} />
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  )
}

export default DiaryEditor
