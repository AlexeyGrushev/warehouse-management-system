import { BarcodeOutlined, PrinterOutlined } from '@ant-design/icons'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Drawer, Segmented, Space, Typography, message } from 'antd'
import { useState } from 'react'
import { createPortal } from 'react-dom'

import { ApiError } from '../api/client'
import { generateBarcode } from '../api/scan'
import type { Batch, Product } from '../api/types'
import { useAuth } from '../features/auth/auth-state'
import { LabelSheet } from '../features/labels/LabelSheet'
import type { LabelItem } from '../features/labels/LabelSheet'
import '../features/labels/labels.css'

interface Props {
  product: Product | null
  batch?: Batch | null
  onClose: () => void
  /** Товар получил внутренний код: родителю нужно обновить карточку. */
  onProductChanged?: (product: Product) => void
}

/** Предпросмотр этикетки и печать (на iPhone — через AirPrint, лист A4 с этикеткой). */
export function LabelDrawer({ product, batch, onClose, onProductChanged }: Props) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const canWrite = user !== null && user.role !== 'viewer'
  const [what, setWhat] = useState<'product' | 'batch'>('product')
  const showBatch = batch != null && what === 'batch'

  const assign = useMutation({
    mutationFn: () => generateBarcode((product as Product).id),
    onSuccess: (updated) => {
      message.success(`Создан внутренний код ${updated.barcode}`)
      void queryClient.invalidateQueries({ queryKey: ['label'] })
      onProductChanged?.(updated)
    },
    onError: (e) => message.error(e instanceof ApiError ? e.message : 'Не удалось создать код'),
  })

  let items: LabelItem[] = []
  if (product && showBatch && batch) {
    items = [{ key: `b${batch.id}`, kind: 'batch', id: batch.id, title: `Партия ${batch.batch_no}`, copies: 1 }]
  } else if (product && product.barcode) {
    items = [
      {
        key: `p${product.id}`,
        kind: 'product',
        id: product.id,
        title: product.name,
        barcode: product.barcode,
        copies: 1,
      },
    ]
  }

  return (
    <Drawer
      title="Этикетка"
      placement="bottom"
      height="auto"
      open={product !== null}
      onClose={onClose}
      destroyOnHidden
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        {batch && (
          <Segmented
            block
            value={what}
            onChange={setWhat}
            options={[
              { value: 'product', label: 'Товара' },
              { value: 'batch', label: `Партии ${batch.batch_no}` },
            ]}
          />
        )}
        {items.length === 0 ? (
          <>
            <Alert type="info" showIcon message="У товара нет штрихкода: этикетку напечатать нельзя." />
            {canWrite && (
              <Button
                type="primary"
                size="large"
                block
                icon={<BarcodeOutlined />}
                loading={assign.isPending}
                onClick={() => assign.mutate()}
              >
                Создать внутренний код
              </Button>
            )}
          </>
        ) : (
          <>
            <div style={{ display: 'grid', placeItems: 'center', background: '#f0f0f0', padding: 12, borderRadius: 10 }}>
              <div className="m-label-preview">
                <LabelSheet items={items} />
              </div>
            </div>
            <Typography.Text type="secondary">
              Печать идёт через системное окно печати (AirPrint). Масштаб 100%, этикетка выходит в левом верхнем углу
              листа A4.
            </Typography.Text>
            <Button type="primary" size="large" block icon={<PrinterOutlined />} onClick={() => window.print()}>
              Печать
            </Button>
            {createPortal(
              <div className="label-print-root">
                <LabelSheet items={items} />
              </div>,
              document.body,
            )}
          </>
        )}
      </Space>
    </Drawer>
  )
}
