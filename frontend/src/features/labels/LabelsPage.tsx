import { BarcodeOutlined, PrinterOutlined } from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Card, InputNumber, Input, Space, Switch, Table, Tabs, Tag, Typography, message } from 'antd'
import type { TableColumnsType } from 'antd'
import dayjs from 'dayjs'
import { useState } from 'react'
import { createPortal } from 'react-dom'

import { fetchProducts } from '../../api/catalog'
import { ApiError } from '../../api/client'
import { generateBarcode } from '../../api/scan'
import { fetchBatches } from '../../api/stock'
import type { BatchDetail, Product } from '../../api/types'
import { ProductSelect } from '../../components/ProductSelect'
import { useDebounced } from '../../hooks'
import { formatQuantity } from '../../shared'
import { useAuth } from '../auth/auth-state'
import { LabelSheet } from './LabelSheet'
import type { LabelItem } from './LabelSheet'
import './labels.css'

const PAGE_SIZE = 10
const LABELS_PER_SHEET = 21
const MAX_COPIES = 63

export function LabelsPage() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const canWrite = user !== null && user.role !== 'viewer'
  const [items, setItems] = useState<Record<string, LabelItem>>({})

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounced(search.trim())
  const [productPage, setProductPage] = useState(1)
  const [batchProduct, setBatchProduct] = useState<number>()
  const [onlyInStock, setOnlyInStock] = useState(true)
  const [batchPage, setBatchPage] = useState(1)

  const products = useQuery({
    queryKey: ['label-products', debouncedSearch, productPage],
    queryFn: () => fetchProducts({ q: debouncedSearch, isActive: true, page: productPage, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })
  const batches = useQuery({
    queryKey: ['label-batches', batchProduct, onlyInStock, batchPage],
    queryFn: () => fetchBatches({ productId: batchProduct, onlyInStock, page: batchPage, size: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })

  const assign = useMutation({
    mutationFn: (productId: number) => generateBarcode(productId),
    onSuccess: (product) => {
      message.success(`Для «${product.name}» создан внутренний код ${product.barcode}`)
      for (const key of ['label-products', 'products', 'product-options']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
    onError: (e) => message.error(e instanceof ApiError ? e.message : 'Не удалось создать код'),
  })

  function toggle(item: Omit<LabelItem, 'copies'>, selected: boolean) {
    setItems((current) => {
      const next = { ...current }
      if (selected) {
        next[item.key] = { ...item, copies: current[item.key]?.copies ?? 1 }
      } else {
        delete next[item.key]
      }
      return next
    })
  }

  const productItem = (product: Product): Omit<LabelItem, 'copies'> => ({
    key: `product-${product.id}`,
    kind: 'product',
    id: product.id,
    title: `${product.sku} · ${product.name}`,
    barcode: product.barcode,
  })
  const batchItem = (batch: BatchDetail): Omit<LabelItem, 'copies'> => ({
    key: `batch-${batch.id}`,
    kind: 'batch',
    id: batch.id,
    title: `Партия ${batch.batch_no} · ${batch.product_name}`,
  })

  const productColumns: TableColumnsType<Product> = [
    { title: 'Артикул', dataIndex: 'sku', width: 120 },
    { title: 'Название', dataIndex: 'name' },
    {
      title: 'Штрихкод',
      dataIndex: 'barcode',
      width: 230,
      render: (barcode: string | null, row) =>
        barcode ? (
          barcode
        ) : canWrite ? (
          <Button
            size="small"
            icon={<BarcodeOutlined />}
            loading={assign.isPending && assign.variables === row.id}
            onClick={() => assign.mutate(row.id)}
          >
            Создать внутренний код
          </Button>
        ) : (
          <Tag>нет штрихкода</Tag>
        ),
    },
  ]
  const batchColumns: TableColumnsType<BatchDetail> = [
    { title: 'Партия', dataIndex: 'batch_no', width: 150 },
    {
      title: 'Товар',
      dataIndex: 'product_name',
      render: (name: string, row) => `${row.product_sku} · ${name}`,
    },
    {
      title: 'Остаток',
      dataIndex: 'qty_remaining',
      align: 'right',
      render: (value: string) => formatQuantity(value),
    },
    {
      title: 'Годен до',
      dataIndex: 'expires_at',
      width: 120,
      render: (value: string | null) => (value ? dayjs(value).format('DD.MM.YYYY') : '—'),
    },
  ]

  const selected = Object.values(items)
  const total = selected.reduce((sum, item) => sum + item.copies, 0)
  const sheets = Math.ceil(total / LABELS_PER_SHEET)
  const keysOf = (kind: LabelItem['kind']) => selected.filter((item) => item.kind === kind).map((item) => item.key)

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Этикетки
      </Typography.Title>
      <Tabs
        items={[
          {
            key: 'products',
            label: 'Товары',
            children: (
              <>
                <Input.Search
                  allowClear
                  placeholder="Поиск по названию или артикулу"
                  style={{ width: 360, marginBottom: 16 }}
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setProductPage(1)
                  }}
                />
                <Table<Product>
                  rowKey="id"
                  size="small"
                  columns={productColumns}
                  dataSource={products.data?.items}
                  loading={products.isFetching}
                  rowSelection={{
                    type: 'checkbox',
                    selectedRowKeys: keysOf('product').map((key) => Number(key.split('-')[1])),
                    // без штрихкода печатать нечего: сначала нужно создать внутренний код
                    getCheckboxProps: (row) => ({ disabled: !row.barcode }),
                    onSelect: (row, checked) => toggle(productItem(row), checked),
                    onSelectAll: (checked, _rows, changed) =>
                      changed.forEach((row) => toggle(productItem(row), checked)),
                  }}
                  pagination={{
                    current: productPage,
                    pageSize: PAGE_SIZE,
                    total: products.data?.total ?? 0,
                    showSizeChanger: false,
                    onChange: setProductPage,
                  }}
                  locale={{ emptyText: 'Товары не найдены' }}
                />
              </>
            ),
          },
          {
            key: 'batches',
            label: 'Партии',
            children: (
              <>
                <Space wrap size="large" style={{ marginBottom: 16 }}>
                  <div style={{ width: 360 }}>
                    <ProductSelect
                      allowClear
                      placeholder="Все товары"
                      value={batchProduct}
                      onChange={(id) => {
                        setBatchProduct(id)
                        setBatchPage(1)
                      }}
                    />
                  </div>
                  <Space>
                    <Switch
                      checked={onlyInStock}
                      onChange={(checked) => {
                        setOnlyInStock(checked)
                        setBatchPage(1)
                      }}
                    />
                    Только с остатком
                  </Space>
                </Space>
                <Table<BatchDetail>
                  rowKey="id"
                  size="small"
                  columns={batchColumns}
                  dataSource={batches.data?.items}
                  loading={batches.isFetching}
                  rowSelection={{
                    type: 'checkbox',
                    selectedRowKeys: keysOf('batch').map((key) => Number(key.split('-')[1])),
                    onSelect: (row, checked) => toggle(batchItem(row), checked),
                    onSelectAll: (checked, _rows, changed) =>
                      changed.forEach((row) => toggle(batchItem(row), checked)),
                  }}
                  pagination={{
                    current: batchPage,
                    pageSize: PAGE_SIZE,
                    total: batches.data?.total ?? 0,
                    showSizeChanger: false,
                    onChange: setBatchPage,
                  }}
                  locale={{ emptyText: 'Партий нет' }}
                />
              </>
            ),
          },
        ]}
      />

      <Card
        title="К печати"
        extra={
          <Button
            type="primary"
            icon={<PrinterOutlined />}
            disabled={selected.length === 0}
            onClick={() => window.print()}
          >
            Печать
          </Button>
        }
      >
        {selected.length === 0 ? (
          <Alert
            type="info"
            showIcon
            message="Отметьте товары и партии в таблицах выше: здесь появится предпросмотр листа A4."
          />
        ) : (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Space direction="vertical" size={8}>
              {selected.map((item) => (
                <Space key={item.key}>
                  <InputNumber
                    min={1}
                    max={MAX_COPIES}
                    precision={0}
                    value={item.copies}
                    onChange={(value) =>
                      setItems((current) => ({
                        ...current,
                        [item.key]: { ...item, copies: value ?? 1 },
                      }))
                    }
                    aria-label={`Копий: ${item.title}`}
                  />
                  <span>{item.title}</span>
                  <Button size="small" type="link" onClick={() => toggle(item, false)}>
                    Убрать
                  </Button>
                </Space>
              ))}
            </Space>
            <Typography.Text type="secondary">
              Этикеток: {total}, листов A4: {sheets}. При печати выберите масштаб 100% (без «по размеру
              страницы»), иначе размер этикетки и штрихкода изменится.
            </Typography.Text>
            <div className="label-preview-scroll">
              <LabelSheet items={selected} />
            </div>
            {createPortal(
              <div className="label-print-root">
                <LabelSheet items={selected} />
              </div>,
              document.body,
            )}
          </Space>
        )}
      </Card>
    </Space>
  )
}
