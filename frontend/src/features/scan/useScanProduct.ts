import { message } from 'antd'
import { useCallback } from 'react'

import { lookupCode } from '../../api/scan'
import type { ScanResult } from '../../api/types'
import { beepError, beepOk } from './beep'

/**
 * Обработчик скана для форм: ищет товар по коду, сообщает о неизвестном коде и об архивном товаре.
 * onFound вызывается только для товара, с которым можно работать.
 */
export function useScanProduct(onFound: (result: ScanResult) => void) {
  return useCallback(
    async (code: string) => {
      const outcome = await lookupCode(code)
      if (!outcome.ok) {
        beepError()
        message.warning(outcome.message)
        return
      }
      const { result } = outcome
      if (result.is_archived) {
        beepError()
        message.warning(`Товар «${result.product.name}» в архиве`)
        return
      }
      beepOk()
      onFound(result)
    },
    [onFound],
  )
}
