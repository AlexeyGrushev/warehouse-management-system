import { useQuery } from '@tanstack/react-query'
import { Select, Space } from 'antd'
import { useState } from 'react'

import { fetchProducts } from '../api/catalog'
import type { Product } from '../api/types'
import { ScanButton } from '../features/scan/ScanButton'
import { useScanProduct } from '../features/scan/useScanProduct'
import { useDebounced } from '../hooks'

interface Props {
  value?: number
  onChange?: (id: number | undefined, product?: Product) => void
  allowClear?: boolean
  placeholder?: string
  /** Кнопка сканирования рядом с выбором: найденный по коду товар подставляется в поле. */
  withScan?: boolean
}

/** Выбор товара с поиском по названию и артикулу (только активные товары). */
export function ProductSelect({ value, onChange, allowClear, placeholder, withScan }: Props) {
  const [search, setSearch] = useState('')
  // Товар, найденный сканированием, может не попасть в первые 20 результатов поиска
  const [scanned, setScanned] = useState<Product>()
  const handleScan = useScanProduct((result) => {
    setScanned(result.product)
    onChange?.(result.product.id, result.product)
  })
  const debounced = useDebounced(search.trim())
  const products = useQuery({
    queryKey: ['product-options', debounced],
    queryFn: () => fetchProducts({ q: debounced, isActive: true, page: 1, size: 20 }),
  })
  const found = products.data?.items ?? []
  const items = scanned && !found.some((item) => item.id === scanned.id) ? [scanned, ...found] : found

  const select = (
    <Select
      showSearch
      allowClear={allowClear}
      value={value}
      placeholder={placeholder ?? 'Начните вводить название или артикул'}
      filterOption={false}
      onSearch={setSearch}
      loading={products.isFetching}
      notFoundContent="Ничего не найдено"
      options={items.map((product) => ({
        value: product.id,
        label: `${product.sku} · ${product.name}`,
      }))}
      onChange={(id) => onChange?.(id, items.find((product) => product.id === id))}
      style={withScan ? { flex: 1 } : undefined}
    />
  )

  if (!withScan) {
    return select
  }
  return (
    <Space.Compact style={{ width: '100%' }}>
      {select}
      <ScanButton onScan={(code) => void handleScan(code)} />
    </Space.Compact>
  )
}
