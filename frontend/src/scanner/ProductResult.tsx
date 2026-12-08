import { MinusCircleOutlined, PlusCircleOutlined, PrinterOutlined } from '@ant-design/icons'
import { Alert, Button, Space, Tag, Typography } from 'antd'
import dayjs from 'dayjs'

import type { ScanResult } from '../api/types'
import { UNIT_LABELS, formatQuantity } from '../shared'

interface Props {
  result: ScanResult
  canWrite: boolean
  /** Меняется при каждом скане: карточка коротко подсвечивается, даже если товар тот же. */
  flashKey: number
  onWriteOff: () => void
  onReceipt: () => void
  onLabel: () => void
}

/** Что нашлось по скану: товар или партия, остатки и действия. */
export function ProductResult({ result, canWrite, flashKey, onWriteOff, onReceipt, onLabel }: Props) {
  const { product, batch, stock } = result
  const unit = UNIT_LABELS[product.unit] ?? product.unit
  const quantity = (value: string) => formatQuantity(value)

  return (
    <div className="m-card m-flash" key={flashKey}>
      <Space size={6} wrap>
        <Tag color={result.kind === 'batch' ? 'purple' : 'blue'}>
          {result.kind === 'batch' ? 'Партия (QR)' : result.matched_by === 'sku' ? 'Артикул' : 'Штрихкод'}
        </Tag>
        {result.is_archived && <Tag color="red">в архиве</Tag>}
      </Space>
      <Typography.Title level={4} style={{ margin: '8px 0 0' }}>
        {product.name}
      </Typography.Title>
      <Typography.Text type="secondary">
        {product.sku}
        {product.barcode ? ` · ${product.barcode}` : ''}
      </Typography.Text>

      {batch && (
        <div style={{ marginTop: 10 }}>
          <Typography.Text strong>Партия {batch.batch_no}</Typography.Text>
          <br />
          <Typography.Text>
            Остаток партии: {quantity(batch.qty_remaining)} {unit}
            {batch.expires_at ? `, годен до ${dayjs(batch.expires_at).format('DD.MM.YYYY')}` : ''}
          </Typography.Text>
        </div>
      )}

      <div className="m-stock">
        <div>
          <b>{quantity(stock.on_hand)}</b>
          <span>на складе, {unit}</span>
        </div>
        <div>
          <b>{quantity(stock.reserved)}</b>
          <span>в резерве</span>
        </div>
        <div>
          <b style={{ color: Number(stock.available) <= 0 ? '#cf1322' : undefined }}>
            {quantity(stock.available)}
          </b>
          <span>доступно</span>
        </div>
      </div>

      {result.is_archived && (
        <Alert
          type="warning"
          showIcon
          message="Товар в архиве: приход и списание недоступны"
          style={{ marginBottom: 12 }}
        />
      )}

      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        {canWrite && !result.is_archived && (
          <Space.Compact block>
            <Button
              danger
              className="m-big-button"
              icon={<MinusCircleOutlined />}
              style={{ width: '50%' }}
              onClick={onWriteOff}
            >
              Списать
            </Button>
            <Button
              type="primary"
              className="m-big-button"
              icon={<PlusCircleOutlined />}
              style={{ width: '50%' }}
              onClick={onReceipt}
            >
              Принять
            </Button>
          </Space.Compact>
        )}
        <Button className="m-big-button" icon={<PrinterOutlined />} block onClick={onLabel}>
          Этикетка
        </Button>
      </Space>
    </div>
  )
}
