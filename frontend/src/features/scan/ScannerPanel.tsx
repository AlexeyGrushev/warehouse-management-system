import { CameraOutlined, UsbOutlined } from '@ant-design/icons'
import { Segmented } from 'antd'
import { useState } from 'react'

import { CameraScanner } from './CameraScanner'
import { UsbScanner } from './UsbScanner'

type Mode = 'camera' | 'usb'

const MODE_KEY = 'wms_scan_mode'

function initialMode(): Mode {
  const saved = localStorage.getItem(MODE_KEY)
  return saved === 'camera' || saved === 'usb' ? saved : 'usb'
}

interface Props {
  onScan: (code: string) => void
}

/** Два способа сканирования в одном месте: камера и USB-сканер. Выбор запоминается. */
export function ScannerPanel({ onScan }: Props) {
  const [mode, setMode] = useState<Mode>(initialMode)

  return (
    <div>
      <Segmented<Mode>
        block
        value={mode}
        onChange={(next) => {
          localStorage.setItem(MODE_KEY, next)
          setMode(next)
        }}
        options={[
          { value: 'usb', label: 'USB-сканер', icon: <UsbOutlined /> },
          { value: 'camera', label: 'Камера', icon: <CameraOutlined /> },
        ]}
        style={{ marginBottom: 12 }}
      />
      {mode === 'camera' ? <CameraScanner onScan={onScan} /> : <UsbScanner onScan={onScan} />}
    </div>
  )
}
