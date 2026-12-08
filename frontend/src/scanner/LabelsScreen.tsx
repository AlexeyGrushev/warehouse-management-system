import { RightOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { Alert, Input, Segmented, Spin, Tag, Typography } from 'antd'
import dayjs from 'dayjs'
import { useState } from 'react'

import { fetchProducts } from '../api/catalog'
import { fetchBatches } from '../api/stock'
import type { BatchDetail, Product } from '../api/types'
import { useDebounced } from '../hooks'
import { formatQuantity } from '../shared'
import { LabelDrawer } from './LabelDrawer'

type Mode = 'products' | 'batches'

/** Выбор товара или партии, предпросмотр этикетки и печать. */
export function LabelsScreen() {
  const [mode, setMode] = useState<Mode>('products')
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search.trim())
  const [picked, setPicked] = useState<{ product: Product; batch?: BatchDetail } | null>(null)

  const products = useQuery({
    queryKey: ['label-products', debounced],
    queryFn: () => fetchProducts({ q: debounced, isActive: true, page: 1, size: 30 }),
    enabled: mode === 'products',
  })
  const batches = useQuery({
    queryKey: ['label-batches'],
    queryFn: () => fetchBatches({ onlyInStock: true, page: 1, size: 30 }),
    enabled: mode === 'batches',
  })

  async function openBatch(batch: BatchDetail) {
    // для этикетки партии нужен и товар: берём его по артикулу из списка товаров
    const found = await fetchProducts({ q: batch.product_sku, isActive: true, page: 1, size: 5 })
    const product = found.items.find((item) => item.id === batch.product_id)
    if (product) {
      setPicked({ product, batch })
    }
  }

  const active = mode === 'products' ? products : batches
  return (
    <>
      <Segmented<Mode>
        block
        value={mode}
        onChange={setMode}
        options={[
          { value: 'products', label: 'Товары' },
          { value: 'batches', label: 'Партии' },
        ]}
        style={{ marginBottom: 10 }}
      />
      {mode === 'products' && (
        <Input.Search
          allowClear
          size="large"
          placeholder="Название или артикул"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          style={{ marginBottom: 10 }}
        />
      )}
      {active.isPending && <Spin style={{ display: 'block', marginTop: 24 }} />}
      {active.isError && <Alert type="error" showIcon message={active.error.message} />}

      {mode === 'products' &&
        products.data?.items.map((product) => (
          <div
            key={product.id}
            className="m-card"
            style={{ display: 'flex', alignItems: 'center', gap: 10 }}
            onClick={() => setPicked({ product })}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <Typography.Text strong>{product.name}</Typography.Text>
              <br />
              <Typography.Text type="secondary">{product.sku}</Typography.Text>{' '}
              {!product.barcode && <Tag>нет штрихкода</Tag>}
            </div>
            <RightOutlined />
          </div>
        ))}

      {mode === 'batches' &&
        batches.data?.items.map((batch) => (
          <div
            key={batch.id}
            className="m-card"
            style={{ display: 'flex', alignItems: 'center', gap: 10 }}
            onClick={() => void openBatch(batch)}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <Typography.Text strong>Партия {batch.batch_no}</Typography.Text>
              <br />
              <Typography.Text type="secondary">
                {batch.product_name} · остаток {formatQuantity(batch.qty_remaining)}
                {batch.expires_at ? ` · до ${dayjs(batch.expires_at).format('DD.MM.YYYY')}` : ''}
              </Typography.Text>
            </div>
            <RightOutlined />
          </div>
        ))}

      <LabelDrawer
        product={picked?.product ?? null}
        batch={picked?.batch}
        onClose={() => setPicked(null)}
        onProductChanged={(product) => setPicked((current) => (current ? { ...current, product } : current))}
      />
    </>
  )
}
