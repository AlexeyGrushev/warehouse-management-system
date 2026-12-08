// Звуковой сигнал при скане: короткий высокий — успех, два низких — ошибка или неизвестный код.
// Звук рисуем через Web Audio, отдельных файлов не нужно. Браузер разрешает звук после действия
// пользователя; скан с USB-сканера приходит как нажатия клавиш, поэтому тоже считается действием.

let context: AudioContext | null = null

function tone(frequency: number, durationMs: number, type: OscillatorType, delayMs = 0): void {
  try {
    context ??= new AudioContext()
    void context.resume()
    const start = context.currentTime + delayMs / 1000
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = type
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.15, start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + durationMs / 1000)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + durationMs / 1000)
  } catch {
    // звук необязателен: без него интерфейс работает, просто молча
  }
}

export function beepOk(): void {
  tone(1200, 110, 'sine')
}

export function beepError(): void {
  tone(260, 160, 'square')
  tone(200, 220, 'square', 190)
}
