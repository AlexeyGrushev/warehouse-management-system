import { ApiError, apiFetch, apiFetchText } from './client'
import type { Product, ScanResult } from './types'

/** Что сделать с отсканированной строкой; код нормализует и сервер, но лишние пробелы режем и тут. */
export function fetchScan(code: string): Promise<ScanResult> {
  return apiFetch<ScanResult>(`/scan/${encodeURIComponent(code.trim())}`)
}

export type LookupOutcome =
  | { ok: true; result: ScanResult }
  | { ok: false; unknown: boolean; message: string }

/** Разбор скана для интерфейса: «код не найден» — обычный исход, а не сбой. */
export async function lookupCode(code: string): Promise<LookupOutcome> {
  const trimmed = code.trim()
  if (trimmed === '') {
    return { ok: false, unknown: true, message: 'Пустой код' }
  }
  try {
    return { ok: true, result: await fetchScan(trimmed) }
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      return { ok: false, unknown: true, message: `Код «${trimmed}» не найден в системе` }
    }
    return {
      ok: false,
      unknown: false,
      message: e instanceof ApiError ? e.message : 'Не удалось проверить код',
    }
  }
}

/** Внутренний EAN-13 для товара без штрихкода. */
export function generateBarcode(productId: number): Promise<Product> {
  return apiFetch<Product>(`/products/${productId}/barcode`, { method: 'POST' })
}

/** SVG этикетки приходит с токеном, поэтому <img src> не подходит: берём текст и делаем blob. */
export function fetchProductLabel(productId: number): Promise<string> {
  return apiFetchText(`/products/${productId}/label.svg`)
}

export function fetchBatchLabel(batchId: number): Promise<string> {
  return apiFetchText(`/batches/${batchId}/label.svg`)
}
