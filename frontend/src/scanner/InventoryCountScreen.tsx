import { CameraOutlined, LeftOutlined, MinusOutlined, PlusOutlined } from '@ant-design/icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Input, Progress, Segmented, Space, Spin, Typography, message } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { ApiError } from '../api/client'
import { lookupCode } from '../api/scan'
import { fetchStocktaking, setCountedQuantity } from '../api/stocktaking'
import type { StocktakingDetail, StocktakingLine } from '../api/types'
import { beepError, beepOk } from '../features/scan/beep'
import { CameraScanner } from '../features/scan/CameraScanner'
import { UNIT_LABELS, formatQuantity } from '../shared'

type Filter = 'all' | 'todo'

/** Подсчёт сканированием на телефоне: скан = +1, а кнопки «−» и «+» правят количество вручную. */
export function InventoryCountScreen() {
  const id = Number(useParams().id)
  const queryClient = useQueryClient()
  const [cameraOn, setCameraOn] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [lastId, setLastId] = useState<number>()
  const [lastScan, setLastScan] = useState<string>()
  // Сканы идут по очереди: следующий считает от ответа сервера на предыдущий
  const queue = useRef<Promise<void>>(Promise.resolve())

  const session = useQuery({ queryKey: ['stocktaking', id], queryFn: () => fetchStocktaking(id) })

  useEffect(() => {
    if (lastId === undefined) {
      return
    }
    const timer = setTimeout(() => setLastId(undefined), 2500)
    return () => clearTimeout(timer)
  }, [lastId])

  const save = async (productId: number, next: number): Promise<StocktakingLine | undefined> => {
    try {
      const result = await setCountedQuantity(id, productId, String(next))
      queryClient.setQueryData<StocktakingDetail>(['stocktaking', id], result)
      void queryClient.invalidateQueries({ queryKey: ['stocktakings'] })
      return result.lines.find((line) => line.product_id === productId)
    } catch (e) {
      beepError()
      message.error(e instanceof ApiError ? e.message : 'Не удалось сохранить')
      return undefined
    }
  }

  async function countScan(code: string) {
    const outcome = await lookupCode(code)
    if (!outcome.ok) {
      beepError()
      message.warning(outcome.message)
      return
    }
    const { product } = outcome.result
    const current = queryClient.getQueryData<StocktakingDetail>(['stocktaking', id])
    const line = current?.lines.find((item) => item.product_id === product.id)
    if (!line) {
      beepError()
      message.warning(`«${product.name}» не входит в эту инвентаризацию`)
      return
    }
    const next = Number(line.counted_qty ?? 0) + 1
    const saved = await save(product.id, next)
    if (saved) {
      beepOk()
      setLastId(product.id)
      setLastScan(`${product.name}: ${formatQuantity(String(next))} ${UNIT_LABELS[line.unit] ?? ''}`)
    }
  }

  function handleScan(code: string) {
    queue.current = queue.current.then(() => countScan(code))
  }

  function step(line: StocktakingLine, delta: number) {
    const next = Math.max(0, Number(line.counted_qty ?? 0) + delta)
    queue.current = queue.current.then(async () => {
      await save(line.product_id, next)
    })
  }

  if (session.isPending) {
    return <Spin style={{ display: 'block', marginTop: 40 }} />
  }
  if (session.isError) {
    return <Alert type="error" showIcon message={session.error.message} />
  }
  const data = session.data
  if (data.status !== 'IN_PROGRESS') {
    return (
      <Alert
        type="info"
        showIcon
        message="Эта инвентаризация уже не идёт: считать в ней нельзя."
        description={<Link to="/inventory">К списку</Link>}
      />
    )
  }

  const needle = search.trim().toLowerCase()
  const lines = data.lines
    .filter((line) => (filter === 'todo' ? line.counted_qty === null : true))
    .filter((line) => !needle || `${line.sku} ${line.name}`.toLowerCase().includes(needle))
    // только что посчитанная строка поднимается наверх, чтобы её было видно
    .sort((a, b) => Number(b.product_id === lastId) - Number(a.product_id === lastId))

  return (
    <>
      <Link to="/inventory">
        <LeftOutlined /> Все инвентаризации
      </Link>
      <Typography.Title level={4} style={{ margin: '6px 0' }}>
        Инвентаризация №{data.id}
      </Typography.Title>
      <Progress
        percent={Math.round((data.lines_counted / Math.max(data.lines_total, 1)) * 100)}
        format={() => `${data.lines_counted} из ${data.lines_total}`}
      />

      <div className="m-card" style={{ padding: 10, marginTop: 8 }}>
        {cameraOn ? (
          <div className="m-camera">
            <CameraScanner onScan={handleScan} />
            <Button block style={{ marginTop: 8 }} onClick={() => setCameraOn(false)}>
              Выключить камеру
            </Button>
          </div>
        ) : (
          <Button
            type="primary"
            size="large"
            block
            className="m-big-button"
            icon={<CameraOutlined />}
            onClick={() => {
              beepOk()
              setCameraOn(true)
            }}
          >
            Считать сканированием
          </Button>
        )}
        <Typography.Paragraph style={{ margin: '10px 0 0' }}>
          {lastScan ? (
            <>
              Последний скан: <strong>{lastScan}</strong>
            </>
          ) : (
            'Каждый скан прибавляет единицу к «насчитали».'
          )}
        </Typography.Paragraph>
      </div>

      <Space direction="vertical" size={8} style={{ width: '100%', marginBottom: 8 }}>
        <Segmented<Filter>
          block
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'Все' },
            { value: 'todo', label: 'Не посчитаны' },
          ]}
        />
        <Input.Search
          allowClear
          size="large"
          placeholder="Поиск по названию или артикулу"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </Space>

      {lines.map((line) => (
        <div
          key={line.product_id}
          className={`m-card${line.product_id === lastId ? ' m-flash' : ''}`}
          style={{ display: 'flex', alignItems: 'center', gap: 10 }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <Typography.Text strong>{line.name}</Typography.Text>
            <br />
            <Typography.Text type="secondary">
              {line.sku}
              {line.expected_qty !== null
                ? ` · ожидали ${formatQuantity(line.expected_qty)} ${UNIT_LABELS[line.unit] ?? ''}`
                : ''}
            </Typography.Text>
          </div>
          <Button
            shape="circle"
            icon={<MinusOutlined />}
            disabled={Number(line.counted_qty ?? 0) <= 0}
            onClick={() => step(line, -1)}
            aria-label={`Уменьшить: ${line.name}`}
          />
          <strong style={{ minWidth: 34, textAlign: 'center', fontSize: 18 }}>
            {line.counted_qty === null ? '—' : formatQuantity(line.counted_qty)}
          </strong>
          <Button
            shape="circle"
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => step(line, 1)}
            aria-label={`Увеличить: ${line.name}`}
          />
        </div>
      ))}
      {lines.length === 0 && (
        <Typography.Paragraph type="secondary" style={{ textAlign: 'center' }}>
          {filter === 'todo' ? 'Всё посчитано' : 'Ничего не найдено'}
        </Typography.Paragraph>
      )}
    </>
  )
}
