'use client'

import { createContext, useContext } from 'react'

import { useLocale } from '@/lib/locale'

type TimelineOrder = { newestFirst: boolean; setOrder: (reverse: boolean) => void }

export const OrderContext = createContext<TimelineOrder | null>(null)

export function useTimelineOrder() {
  const order = useContext(OrderContext)
  if (!order) throw new Error('Timeline controls require the explorer layout')
  return order
}

export function OrderPicker({ newestFirst, setOrder, className = '' }: TimelineOrder & { className?: string }) {
  const { t: { explorer } } = useLocale()
  return (
    <div className={`segmented ${className}`} role="group" aria-label={explorer.order}>
      {[false, true].map(reverse => (
        <button key={String(reverse)} type="button" className={newestFirst === reverse ? 'active' : ''}
          aria-pressed={newestFirst === reverse} onClick={() => setOrder(reverse)}>
          {reverse ? explorer.newest : explorer.oldest}
        </button>
      ))}
    </div>
  )
}
