export function cameraErrorMessage(error: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Камера в браузере работает только на localhost или по HTTPS. Откройте приложение по https:// или с компьютера через localhost, либо используйте USB-сканер.'
  }
  const name = error instanceof DOMException || error instanceof Error ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'Доступ к камере запрещён. Разрешите камеру для этого сайта в настройках браузера и откройте окно сканирования заново.'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'Камера не найдена. Подключите камеру или используйте USB-сканер.'
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Камеру занимает другое приложение. Закройте его и попробуйте снова.'
    default:
      return 'Не удалось включить камеру. Можно ввести код вручную или использовать USB-сканер.'
  }
}
