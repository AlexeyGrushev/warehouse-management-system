import { RightOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { Alert, Empty, Progress, Spin, Typography } from 'antd'
import dayjs from 'dayjs'
import { Link } from 'react-router-dom'

import { fetchStocktakings } from '../api/stocktaking'

/** Инвентаризации, которые идут сейчас: именно в них можно считать сканированием. */
export function InventoryListScreen() {
  const sessions = useQuery({
    queryKey: ['stocktakings', 'in-progress'],
    queryFn: () => fetchStocktakings({ status: 'IN_PROGRESS', page: 1, size: 20 }),
  })

  if (sessions.isPending) {
    return <Spin style={{ display: 'block', marginTop: 40 }} />
  }
  if (sessions.isError) {
    return <Alert type="error" showIcon message={sessions.error.message} />
  }
  const items = sessions.data.items

  return (
    <>
      <Typography.Title level={4} style={{ marginTop: 4 }}>
        Инвентаризация
      </Typography.Title>
      {items.length === 0 ? (
        <Empty
          description="Сейчас нет начатых инвентаризаций. Создайте и начните её в основном интерфейсе склада."
          style={{ marginTop: 32 }}
        />
      ) : (
        items.map((session) => (
          <Link key={session.id} to={`/inventory/${session.id}`} style={{ color: 'inherit' }}>
            <div className="m-card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <Typography.Text strong>Инвентаризация №{session.id}</Typography.Text>
                <br />
                <Typography.Text type="secondary">
                  начата {session.started_at ? dayjs(session.started_at).format('DD.MM HH:mm') : '—'}
                </Typography.Text>
                <Progress
                  percent={Math.round((session.lines_counted / Math.max(session.lines_total, 1)) * 100)}
                  format={() => `${session.lines_counted} из ${session.lines_total}`}
                />
              </div>
              <RightOutlined />
            </div>
          </Link>
        ))
      )}
    </>
  )
}
