import { ScanOutlined } from '@ant-design/icons'
import { Button, Modal } from 'antd'
import { useState } from 'react'

import { ScannerPanel } from './ScannerPanel'

interface Props {
  /** Получает строку, считанную сканером или камерой. */
  onScan: (code: string) => void
  /** Оставить окно открытым после скана (для серии сканов). По умолчанию закрывается. */
  keepOpen?: boolean
  label?: string
  disabled?: boolean
  size?: 'small' | 'middle' | 'large'
}

/** Кнопка «Сканировать»: открывает окно с камерой и полем для USB-сканера. */
export function ScanButton({ onScan, keepOpen, label, disabled, size }: Props) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        icon={<ScanOutlined />}
        size={size}
        disabled={disabled}
        onClick={() => setOpen(true)}
        aria-label="Сканировать код"
      >
        {label}
      </Button>
      <Modal
        title="Сканирование"
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        destroyOnHidden
        width={440}
      >
        <ScannerPanel
          onScan={(code) => {
            if (!keepOpen) {
              setOpen(false)
            }
            onScan(code)
          }}
        />
      </Modal>
    </>
  )
}
