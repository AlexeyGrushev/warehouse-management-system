const TOKEN_KEY = 'wms_token'

let token: string | null = null
// Основной интерфейс держит токен до закрытия вкладки; мобильное приложение сканера переключает
// хранилище на localStorage, чтобы после закрытия приложения на телефоне не входить заново.
let storage: Storage = sessionStorage
let onUnauthorized: (() => void) | null = null

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, detail: string) {
    super(detail)
    this.status = status
    this.code = code
  }
}

export function setTokenStorage(next: Storage): void {
  storage = next
  token = null
}

export function getToken(): string | null {
  if (token === null) {
    token = storage.getItem(TOKEN_KEY)
  }
  return token
}

export function setToken(value: string | null): void {
  token = value
  if (value === null) {
    storage.removeItem(TOKEN_KEY)
  } else {
    storage.setItem(TOKEN_KEY, value)
  }
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler
}

async function request(path: string, init: RequestInit, accept: string): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('Accept', accept)
  if (init.body !== undefined) {
    headers.set('Content-Type', 'application/json')
  }
  const current = getToken()
  if (current !== null) {
    headers.set('Authorization', `Bearer ${current}`)
  }

  const response = await fetch(`/api/v1${path}`, { ...init, headers })
  if (response.ok) {
    return response
  }

  const body = await response.json().catch(() => ({}))
  // 401 на любом запросе, кроме самого логина, означает «токен больше не годится»
  if (response.status === 401 && current !== null) {
    setToken(null)
    onUnauthorized?.()
  }
  throw new ApiError(
    response.status,
    body.code ?? 'ERROR',
    body.detail ?? `Ошибка запроса (${response.status})`,
  )
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await request(path, init, 'application/json')
  return (response.status === 204 ? undefined : await response.json()) as T
}

/** Для ответов не в JSON (например, SVG этикетки). */
export async function apiFetchText(path: string, init: RequestInit = {}): Promise<string> {
  const response = await request(path, init, '*/*')
  return response.text()
}
