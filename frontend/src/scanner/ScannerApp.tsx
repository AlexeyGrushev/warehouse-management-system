import { Result, Spin } from 'antd'
import { Navigate, Route, Routes } from 'react-router-dom'

import { useAuth } from '../features/auth/auth-state'
import { isDeviceAllowed } from './device'
import { LoginScreen } from './LoginScreen'
import { ScanScreen } from './ScanScreen'
import { Shell } from './Shell'

function DesktopBlocked() {
  return (
    <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <Result
        status="info"
        title="Откройте на телефоне"
        subTitle="Приложение сканера работает только на телефоне или планшете. На компьютере пользуйтесь основным интерфейсом склада."
      />
    </div>
  )
}

export function ScannerApp() {
  const { user, loading } = useAuth()

  if (!isDeviceAllowed()) {
    return <DesktopBlocked />
  }
  if (loading) {
    return <Spin fullscreen />
  }
  if (user === null) {
    return (
      <Routes>
        <Route path="*" element={<LoginScreen />} />
      </Routes>
    )
  }
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="/" element={<ScanScreen />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
