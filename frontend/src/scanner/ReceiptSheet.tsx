import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Drawer, Form, Input, InputNumber, message } from 'antd'
import dayjs from 'dayjs'
import { useState } from 'react'

import { ApiError } from '../api/client'
import { createReceipt } from '../api/stock'
import type { Product } from '../api/types'
import { SupplierSelect } from '../components/SupplierSelect'
import { UNIT_LABELS } from '../shared'

interface FormValues {
  supplier_id: number
  batch_no: string
  quantity: string
  unit_cost: string
  expires_at?: string
}

interface Props {
  product: Product | null
  onClose: () => void
  onDone: () => void
}

/** Приход партии товара, найденного сканированием. Дата прихода — сегодня. */
export function ReceiptSheet({ product, onClose, onDone }: Props) {
  const [form] = Form.useForm<FormValues>()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)

  const receipt = useMutation({
    mutationFn: (values: FormValues) =>
      createReceipt({
        product_id: (product as Product).id,
        supplier_id: values.supplier_id,
        batch_no: values.batch_no.trim(),
        quantity: values.quantity,
        unit_cost: values.unit_cost,
        received_at: dayjs().format('YYYY-MM-DD'),
        expires_at: values.expires_at ? values.expires_at : null,
      }),
    onSuccess: (batch) => {
      message.success(`Партия ${batch.batch_no} принята`)
      void queryClient.invalidateQueries({ queryKey: ['stock'] })
      form.resetFields()
      setError(null)
      onDone()
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : 'Не удалось принять партию'),
  })

  return (
    <Drawer
      title={product ? `Приход: ${product.name}` : ''}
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
        initialValues={{ batch_no: dayjs().format('YYYYMMDD-HHmmss') }}
        onFinish={(values) => {
          setError(null)
          receipt.mutate(values)
        }}
      >
        <Form.Item
          label="Поставщик"
          name="supplier_id"
          rules={[{ required: true, message: 'Выберите поставщика' }]}
        >
          <SupplierSelect />
        </Form.Item>
        <Form.Item
          label="Номер партии"
          name="batch_no"
          rules={[{ required: true, whitespace: true, message: 'Введите номер партии' }]}
        >
          <Input size="large" maxLength={64} />
        </Form.Item>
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
          />
        </Form.Item>
        <Form.Item
          label="Закупочная цена за единицу, ₽"
          name="unit_cost"
          rules={[{ required: true, message: 'Введите цену' }]}
        >
          <InputNumber stringMode min="0" size="large" inputMode="decimal" precision={2} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          label="Срок годности (необязательно)"
          name="expires_at"
          rules={[
            {
              validator: (_, value: string | undefined) =>
                value && dayjs(value).isBefore(dayjs(), 'day')
                  ? Promise.reject(new Error('Срок годности раньше сегодняшнего дня'))
                  : Promise.resolve(),
            },
          ]}
        >
          {/* родной выбор даты iOS удобнее календаря-выпадашки */}
          <Input size="large" type="date" />
        </Form.Item>
        <Button type="primary" htmlType="submit" size="large" block loading={receipt.isPending} style={{ marginBottom: 8 }}>
          Принять
        </Button>
      </Form>
    </Drawer>
  )
}
