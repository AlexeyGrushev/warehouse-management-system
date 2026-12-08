import { Alert, Button, Form, Input, Typography } from 'antd'
import { useState } from 'react'

import { ApiError } from '../api/client'
import { useAuth } from '../features/auth/auth-state'

interface LoginForm {
  email: string
  password: string
}

export function LoginScreen() {
  const { login } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onFinish(values: LoginForm) {
    setSubmitting(true)
    setError(null)
    try {
      await login(values.email.trim(), values.password)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Не удалось выполнить вход')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="m-shell" style={{ justifyContent: 'center', padding: 20 }}>
      <div className="m-card" style={{ padding: 20 }}>
        <Typography.Title level={3} style={{ marginTop: 0 }}>
          WMS сканер
        </Typography.Title>
        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
        <Form<LoginForm> layout="vertical" requiredMark={false} onFinish={onFinish}>
          <Form.Item label="Email" name="email" rules={[{ required: true, message: 'Введите email' }]}>
            <Input size="large" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" />
          </Form.Item>
          <Form.Item
            label="Пароль"
            name="password"
            rules={[{ required: true, message: 'Введите пароль' }]}
          >
            <Input.Password size="large" autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" size="large" block loading={submitting}>
            Войти
          </Button>
        </Form>
      </div>
    </div>
  )
}
