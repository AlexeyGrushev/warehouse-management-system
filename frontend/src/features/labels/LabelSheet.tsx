import { useQueries } from '@tanstack/react-query'
import { Alert, Spin } from 'antd'

import { fetchBatchLabel, fetchProductLabel } from '../../api/scan'

export interface LabelItem {
  key: string
  kind: 'product' | 'batch'
  id: number
  title: string
  barcode?: string | null
  copies: number
}

interface Props {
  items: LabelItem[]
}

function svgSource(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Этикетки выбранных позиций сеткой 3 × 7 на лист A4: то, что видно на экране, и уходит на печать. */
export function LabelSheet({ items }: Props) {
  const labels = useQueries({
    queries: items.map((item) => ({
      // штрихкод в ключе: после выдачи внутреннего кода этикетка перерисуется
      queryKey: ['label', item.kind, item.id, item.barcode ?? null],
      queryFn: () => (item.kind === 'product' ? fetchProductLabel(item.id) : fetchBatchLabel(item.id)),
    })),
  })

  const failed = labels.find((label) => label.isError)
  if (failed?.error) {
    return <Alert type="error" showIcon message={failed.error.message} />
  }
  if (labels.some((label) => label.isPending)) {
    return <Spin />
  }

  const cells = items.flatMap((item, index) =>
    Array.from({ length: item.copies }, (_, copy) => ({
      key: `${item.key}-${copy}`,
      title: item.title,
      svg: labels[index].data ?? '',
    })),
  )

  return (
    <div className="label-sheet">
      {cells.map((cell) => (
        <div className="label-cell" key={cell.key}>
          <img src={svgSource(cell.svg)} alt={`Этикетка: ${cell.title}`} />
        </div>
      ))}
    </div>
  )
}
