import { Modal, Form, Input, Button, message } from 'antd'
import { useState, useEffect } from 'react'
import { LockOutlined } from '@ant-design/icons'

interface PasswordModalProps {
  visible: boolean
  onCancel: () => void
  onSuccess: (password: string) => void
}

const PasswordModal: React.FC<PasswordModalProps> = ({ visible, onCancel, onSuccess }) => {
  const [form] = Form.useForm()
  const [hasPassword, setHasPassword] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (visible) {
      form.resetFields()
      checkPasswordStatus()
    }
  }, [visible, form])

  const checkPasswordStatus = async () => {
    try {
      const status = await window.api.hasDiaryPassword()
      setHasPassword(status)
    } catch (error) {
      console.error(error)
    }
  }

  const handleOk = async () => {
    try {
      const values = await form.validateFields()
      setLoading(true)

      if (hasPassword) {
        // Verify password
        const isValid = await window.api.verifyDiaryPassword(values.password)
        if (isValid) {
          onSuccess(values.password)
        } else {
          message.error('密码错误，请重试')
          form.setFields([{ name: 'password', errors: ['密码错误'] }])
        }
      } else {
        // Set new password
        if (values.password !== values.confirmPassword) {
          message.error('两次输入的密码不一致')
          return
        }
        const success = await window.api.setDiaryPassword(values.password)
        if (success) {
          message.success('密码设置成功！')
          onSuccess(values.password)
        } else {
          message.error('密码设置失败')
        }
      }
    } catch (error) {
      // Validation failed
    } finally {
      setLoading(false)
    }
  }

  if (hasPassword === null) return null

  return (
    <Modal
      title={
        <div className="modal-title flex items-center gap-2">
          <LockOutlined className="text-blue-500" />
          <span>{hasPassword ? '请输入日记密码' : '设置日记密码'}</span>
        </div>
      }
      open={visible}
      onCancel={onCancel}
      className="app-shell"
      footer={[
        <Button key="cancel" onClick={onCancel}>
          取消
        </Button>,
        <Button key="submit" type="primary" loading={loading} onClick={handleOk}>
          确认
        </Button>
      ]}
      width={400}
    >
      <div className="my-4 settings-form">
        {!hasPassword && (
          <p className="text-gray-500 mb-4 text-sm">
            初次使用日记功能，请设置一个访问密码。此密码将用于保护您的私密日记。
          </p>
        )}
        <Form form={form} layout="vertical">
          <Form.Item
            name="password"
            label="密码"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password
              placeholder="请输入密码"
              onPressEnter={(e) => {
                e.preventDefault()
                void handleOk()
              }}
            />
          </Form.Item>

          {!hasPassword && (
            <Form.Item
              name="confirmPassword"
              label="确认密码"
              rules={[{ required: true, message: '请再次输入密码' }]}
            >
              <Input.Password
                placeholder="请再次输入密码"
                onPressEnter={(e) => {
                  e.preventDefault()
                  void handleOk()
                }}
              />
            </Form.Item>
          )}
        </Form>
      </div>
    </Modal>
  )
}

export default PasswordModal
