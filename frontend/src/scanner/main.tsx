import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ConfigProvider } from 'antd'
import ruRU from 'antd/locale/ru_RU'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'

import { setTokenStorage } from '../api/client'
import { AuthProvider } from '../features/auth/AuthProvider'
import { ScannerApp } from './ScannerApp'
import './mobile.css'

// До создания AuthProvider: он сразу читает сохранённый токен
setTokenStorage(localStorage)

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider locale={ruRU} theme={{ token: { colorPrimary: '#0b3d91', borderRadius: 10 } }}>
      <QueryClientProvider client={queryClient}>
        <HashRouter>
          <AuthProvider>
            <ScannerApp />
          </AuthProvider>
        </HashRouter>
      </QueryClientProvider>
    </ConfigProvider>
  </StrictMode>,
)
