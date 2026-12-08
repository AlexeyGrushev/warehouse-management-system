/** Телефон или планшет: по User-Agent и по касаниям (iPadOS в Safari выдаёт себя за Mac). */
export function isTouchDevice(): boolean {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua)) {
    return true
  }
  return /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1
}

/**
 * Приложение сканера на компьютере не открывается. Это ограничение удобства, а не защита:
 * User-Agent можно подделать, а права доступа всё равно проверяет backend по токену.
 * В режиме разработки (npm run dev) проверка выключена, чтобы можно было отлаживать с компьютера.
 */
export function isDeviceAllowed(): boolean {
  return import.meta.env.DEV || isTouchDevice()
}
