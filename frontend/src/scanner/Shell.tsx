import { AuditOutlined, LogoutOutlined, PrinterOutlined, ScanOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { NavLink, Outlet } from 'react-router-dom'

import { useAuth } from '../features/auth/auth-state'

const TABS = [
  { to: '/', label: 'Скан', icon: <ScanOutlined />, end: true },
  { to: '/inventory', label: 'Инвентаризация', icon: <AuditOutlined />, end: false },
  { to: '/labels', label: 'Этикетки', icon: <PrinterOutlined />, end: false },
]

export function Shell() {
  const { user, logout } = useAuth()

  return (
    <div className="m-shell">
      <header className="m-header">
        <h1>WMS сканер</h1>
        <Button
          type="text"
          size="small"
          icon={<LogoutOutlined />}
          style={{ color: '#fff' }}
          onClick={logout}
          aria-label={`Выйти (${user?.email ?? ''})`}
        >
          Выйти
        </Button>
      </header>
      <main className="m-content">
        <Outlet />
      </main>
      <nav className="m-tabbar">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => `m-tab${isActive ? ' active' : ''}`}
          >
            {tab.icon}
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
