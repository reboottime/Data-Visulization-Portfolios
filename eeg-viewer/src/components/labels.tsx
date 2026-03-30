'use client'

import { forwardRef, type HTMLAttributes } from 'react'
import { cn } from '../lib/cn'
import { useViewerContext } from './context'
import type { ChannelPosition } from './signal-panel'

export interface LabelsProps extends HTMLAttributes<HTMLDivElement> {
  /** Container height from parent */
  containerHeight: number
  /** Height per channel in pixels */
  channelHeight: number
  /** Total scrollable content height */
  totalContentHeight: number
  /** Current scroll position */
  scrollTop: number
  /** Whether vertical scroll is needed */
  needsScroll: boolean
  /** Pre-calculated channel positions (with group spacing) */
  channelPositions: ChannelPosition[]
  /** Whether channels are grouped by area */
  groupByArea: boolean
}

export const Labels = forwardRef<HTMLDivElement, LabelsProps>(function Labels(
  {
    className,
    containerHeight,
    channelHeight,
    totalContentHeight,
    scrollTop,
    needsScroll,
    channelPositions,
    groupByArea,
    ...props
  },
  ref
) {
  const { visibleChannels } = useViewerContext()

  // Don't render labels until container is measured
  const isReady = containerHeight > 0

  if (visibleChannels.length === 0) {
    return (
      <div
        ref={ref}
        className={cn(
          'relative border-r border-border-default bg-surface-base w-12 shrink-0 overflow-hidden',
          className
        )}
        {...props}
      />
    )
  }

  return (
    <div
      ref={ref}
      className={cn(
        'relative border-r border-border-default bg-surface-base w-12 shrink-0',
        needsScroll ? 'overflow-y-auto' : 'overflow-hidden',
        // Custom thin scrollbar styling
        needsScroll && 'scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border-default hover:scrollbar-thumb-text-tertiary',
        className
      )}
      style={{
        // Explicit height constraint - required for overflow-y-auto to show scrollbar
        height: containerHeight > 0 ? containerHeight : undefined,
        // Firefox scrollbar styling
        scrollbarWidth: needsScroll ? 'thin' : 'none',
        scrollbarColor: needsScroll ? 'var(--border-default) transparent' : undefined,
      }}
      {...props}
    >
      {/* Content wrapper with total height */}
      <div
        style={{
          position: 'relative',
          height: totalContentHeight,
          minHeight: '100%',
        }}
      >
        {isReady &&
          channelPositions.map((pos) => (
            <div
              key={pos.channel.id}
              className="absolute left-0 right-0 flex items-center justify-center px-1 text-xs text-text-secondary"
              style={{
                top: pos.top,
                height: pos.height,
              }}
            >
              <span className="truncate">{pos.channel.label}</span>
            </div>
          ))}
      </div>
    </div>
  )
})
