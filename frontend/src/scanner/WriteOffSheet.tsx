import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Drawer, Form, Input, InputNumber, Select, message } from 'antd'
import { useState } from 'react'

import { ApiError } from '../api/client'
import { createWriteOff } from '../api/stock'
import type { Product, WriteOffReason } from '../api/types'
import { REASON_LABELS, UNIT_LABELS } from '../shared'

interface FormValues {
  quantity: string
  reason: WriteOffReason
  comment?: string
}

interface Props {
  product: Product | null
  onClose: () => void
  onDone: () => void
}

const REASONS = Object.entries(REASON_LABELS).map(([value, label]) => ({ value, label }))

/** Списание из карточки отсканированного товара (FEFO считает сервер). */
export function WriteOffSheet({ product, onClose, onDone }: Props) {
  const [form] = Form.useForm<FormValues>()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)

  const writeOff = useMutation({
    mutationFn: (values: FormValues) =>
      createWriteOff({
        product_id: (product as Product).id,
        quantity: values.quantity,
        reason: values.reason,
        comment: values.comment?.trim() ? values.comment.trim() : null,
      }),
    onSuccess: (result) => {
      message.success(`Списано ${result.quantity} ${UNIT_LABELS[product?.unit ?? ''] ?? ''}`.trim())
      void queryClient.invalidateQueries({ queryKey: ['stock'] })
      form.resetFields()
      setError(null)
      onDone()
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : 'Не удалось списать'),
  })

  return (
    <Drawer
      title={product ? `Списать: ${product.name}` : ''}
      placement="bottom"
      height="auto"
      open={product !== null}
      onClose={() => {
        setError(null)
        onClose()
      }}
      destroyOnHidden
    >
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}
      <Form<FormValues>
        form={form}
        layout="vertical"
        requiredMark={false}
        initialValues={{ reason: 'SALE' }}
        onFinish={(values) => {
          setError(null)
          writeOff.mutate(values)
        }}
      >
        <Form.Item
          label={`Количество, ${UNIT_LABELS[product?.unit ?? ''] ?? ''}`}
          name="quantity"
          rules={[
            { required: true, message: 'Введите количество' },
            {
              validator: (_, value: string | null) =>
                value && Number(value) <= 0
                  ? Promise.reject(new Error('Количество должно быть больше нуля'))
                  : Promise.resolve(),
            },
          ]}
        >
          <InputNumber
            stringMode
            min="0"
            size="large"
            inputMode="decimal"
            precision={product?.unit === 'pcs' ? 0 : 3}
            style={{ width: '100%' }}
            autoFocus
          />
        </Form.Item>
        <Form.Item label="Причина" name="reason" rules={[{ required: true }]}>
          <Select size="large" options={REASONS} />
        </Form.Item>
        <Form.Item label="Комментарий (необязательно)" name="comment">
          <Input size="large" maxLength={500} />
        </Form.Item>
        <Button
          danger
          type="primary"
          htmlType="submit"
          size="large"
          block
          loading={writeOff.isPending}
          style={{ marginBottom: 8 }}
        >
          Списать
        </Button>
      </Form>
    </Drawer>
  )
}
