import { ScanOutlined } from '@ant-design/icons'
import { Input, Typography } from 'antd'
import type { InputRef } from 'antd'
import { useEffect, useRef, useState } from 'react'

interface Props {
  onScan: (code: string) => void
}

/**
 * Режим USB-сканера: сканер работает как клавиатура, вводит код и нажимает Enter.
 * Поле держим в фокусе; код можно и набрать руками.
 */
export function UsbScanner({ onScan }: Props) {
  const inputRef = useRef<InputRef>(null)
  const [value, setValue] = useState('')

  useEffect(() => {
    // в модальном окне фокус отдаётся после анимации открытия, поэтому с небольшой задержкой
    const timer = setTimeout(() => inputRef.current?.focus(), 150)
    return () => clearTimeout(timer)
  }, [])

  function submit() {
    const code = value.trim()
    setValue('')
    if (code !== '') {
      onScan(code)
    }
    inputRef.current?.focus()
  }

  return (
    <div>
      <Input
        ref={inputRef}
        size="large"
        prefix={<ScanOutlined />}
        value={value}
        autoComplete="off"
        placeholder="Отсканируйте код или введите вручную"
        onChange={(event) => setValue(event.target.value)}
        onPressEnter={submit}
      />
      <Typography.Paragraph type="secondary" style={{ margin: '8px 0 0' }}>
        Щёлкните в поле и отсканируйте код: сканер сам нажмёт Enter. Если ничего не происходит,
        проверьте, что курсор стоит в этом поле.
      </Typography.Paragraph>
    </div>
  )
}
