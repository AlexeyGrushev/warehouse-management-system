import { CameraOutlined } from '@ant-design/icons'
import { Alert, Button, Input, Typography } from 'antd'
import { useCallback, useState } from 'react'

import { lookupCode } from '../api/scan'
import type { Product, ScanResult } from '../api/types'
import { useAuth } from '../features/auth/auth-state'
import { beepError, beepOk } from '../features/scan/beep'
import { CameraScanner } from '../features/scan/CameraScanner'
import { LabelDrawer } from './LabelDrawer'
import { ProductResult } from './ProductResult'
import { ReceiptSheet } from './ReceiptSheet'
import { WriteOffSheet } from './WriteOffSheet'

type Sheet = 'writeoff' | 'receipt' | 'label' | null

export function ScanScreen() {
  const { user } = useAuth()
  const canWrite = user !== null && user.role !== 'viewer'
  const [cameraOn, setCameraOn] = useState(false)
  const [result, setResult] = useState<ScanResult | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [flashKey, setFlashKey] = useState(0)
  const [sheet, setSheet] = useState<Sheet>(null)

  const handleScan = useCallback(async (code: string) => {
    const outcome = await lookupCode(code)
    if (!outcome.ok) {
      beepError()
      setProblem(outcome.message)
      return
    }
    beepOk()
    setProblem(null)
    setResult(outcome.result)
    setFlashKey((key) => key + 1)
  }, [])

  // После списания или прихода остатки изменились: перечитываем тот же код
  async function refresh() {
    setSheet(null)
    if (result) {
      const outcome = await lookupCode(result.code)
      if (outcome.ok) {
        setResult(outcome.result)
        setFlashKey((key) => key + 1)
      }
    }
  }

  function onProductChanged(product: Product) {
    setResult((current) => (current ? { ...current, product } : current))
  }

  return (
    <>
      <div className="m-card" style={{ padding: 10 }}>
        {cameraOn ? (
          <div className="m-camera">
            <CameraScanner onScan={(code) => void handleScan(code)} />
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
            // нажатие нужно и для звука: iOS разрешает его только после действия пользователя
            onClick={() => {
              beepOk()
              setCameraOn(true)
            }}
          >
            Включить камеру
          </Button>
        )}
        <Input.Search
          size="large"
          allowClear
          enterButton="Найти"
          placeholder="Или введите код вручную"
          style={{ marginTop: 10 }}
          onSearch={(value) => value.trim() && void handleScan(value)}
        />
      </div>

      {problem && (
        <Alert
          type="warning"
          showIcon
          message={problem}
          closable
          onClose={() => setProblem(null)}
          style={{ marginBottom: 12 }}
        />
      )}

      {result ? (
        <ProductResult
          result={result}
          canWrite={canWrite}
          flashKey={flashKey}
          onWriteOff={() => setSheet('writeoff')}
          onReceipt={() => setSheet('receipt')}
          onLabel={() => setSheet('label')}
        />
      ) : (
        <Typography.Paragraph type="secondary" style={{ textAlign: 'center', marginTop: 24 }}>
          Наведите камеру на штрихкод товара или QR-код партии.
          <br />
          Здесь появятся остатки и действия.
        </Typography.Paragraph>
      )}

      <WriteOffSheet
        product={sheet === 'writeoff' && result ? result.product : null}
        onClose={() => setSheet(null)}
        onDone={() => void refresh()}
      />
      <ReceiptSheet
        product={sheet === 'receipt' && result ? result.product : null}
        onClose={() => setSheet(null)}
        onDone={() => void refresh()}
      />
      <LabelDrawer
        product={sheet === 'label' && result ? result.product : null}
        batch={result?.batch}
        onClose={() => setSheet(null)}
        onProductChanged={onProductChanged}
      />
    </>
  )
}
