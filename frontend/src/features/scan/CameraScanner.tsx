import { BrowserMultiFormatReader } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'
import { Alert, Spin, Typography } from 'antd'
import { useEffect, useRef, useState } from 'react'

import { cameraErrorMessage } from './cameraError'

interface Props {
  onScan: (code: string) => void
  /** Повторное чтение того же кода раньше этого срока игнорируется (камера видит код много кадров подряд). */
  repeatDelayMs?: number
}

const HINTS = new Map<DecodeHintType, unknown>([
  [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.QR_CODE]],
  [DecodeHintType.TRY_HARDER, true],
])

/** Читает EAN-13 и QR-коды с камеры телефона или ноутбука, пока компонент на экране. */
export function CameraScanner({ onScan, repeatDelayMs = 1500 }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const onScanRef = useRef(onScan)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(true)
  // без mediaDevices (небезопасный адрес или старый браузер) камеру включить нельзя в принципе
  const unsupported = !navigator.mediaDevices?.getUserMedia

  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    if (unsupported) {
      return
    }

    let cancelled = false
    let stop: (() => void) | undefined
    let last = { code: '', at: 0 }
    const reader = new BrowserMultiFormatReader(HINTS, { delayBetweenScanAttempts: 120 })

    reader
      .decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } }, audio: false },
        videoRef.current ?? undefined,
        (result) => {
          if (!result) {
            return
          }
          const code = result.getText()
          const now = Date.now()
          if (code === last.code && now - last.at < repeatDelayMs) {
            last = { code, at: now }
            return
          }
          last = { code, at: now }
          onScanRef.current(code)
        },
      )
      .then((controls) => {
        if (cancelled) {
          controls.stop()
          return
        }
        stop = () => controls.stop()
        setStarting(false)
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(cameraErrorMessage(e))
          setStarting(false)
        }
      })

    return () => {
      cancelled = true
      stop?.()
    }
  }, [repeatDelayMs, unsupported])

  const problem = unsupported ? cameraErrorMessage(null) : error
  if (problem) {
    return <Alert type="warning" showIcon message="Камера недоступна" description={problem} />
  }

  return (
    <div>
      <Spin spinning={starting} tip="Запрашиваем доступ к камере…">
        <video
          ref={videoRef}
          muted
          playsInline
          style={{
            width: '100%',
            maxHeight: 320,
            background: '#000',
            borderRadius: 8,
            display: 'block',
          }}
        />
      </Spin>
      <Typography.Paragraph type="secondary" style={{ margin: '8px 0 0' }}>
        Наведите камеру на штрихкод или QR-код. Чтобы посчитать тот же товар ещё раз, уберите код из
        кадра и покажите снова.
      </Typography.Paragraph>
    </div>
  )
}
