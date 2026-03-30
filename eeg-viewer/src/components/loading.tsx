'use client'

import type { HTMLAttributes } from 'react'
import { cn } from '../lib/cn'
import { useViewerContext } from './context'

/**
 * Loading indicator for the EEG viewer.
 *
 * Uses a very light overlay (10% opacity) to preserve visibility of existing
 * waveform data while indicating a fetch is in progress. The spinner container
 * is also semi-transparent so data remains visible underneath.
 *
 * Design rationale (based on UX research):
 * - Light overlay for seek operations (user may reference previous data)
 * - Small, non-intrusive spinner
 * - Semi-transparent throughout to maintain data context
 */
export function Loading({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  const { loading } = useViewerContext()
  if (!loading) return null

  return (
    <div
      className={cn(
        'absolute inset-0 z-10 flex items-center justify-center pointer-events-none',
        'bg-surface-base/10',
        className
      )}
      role="progressbar"
      aria-label="Loading data"
      {...props}
    >
      <div className="rounded-full bg-surface-overlay/50 p-2.5 backdrop-blur-sm">
        <svg className="h-4 w-4 animate-spin text-text-secondary" viewBox="0 0 24 24" fill="none">
          <circle
            className="opacity-20"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="3"
          />
          <path
            className="opacity-60"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      </div>
    </div>
  )
}
