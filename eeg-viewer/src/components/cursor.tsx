'use client'

import {
  useRef,
  useState,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  type HTMLAttributes,
  type MouseEvent,
} from 'react'
import { cn } from '../lib/cn'
import { useViewerContext } from './context'

/** Format time in ms to readable label with units (e.g., "5.2s", "10m07s", "2h30m15s") */
function formatTimeLabel(ms: number): string {
  const totalSeconds = ms / 1000
  if (totalSeconds < 60) {
    return `${totalSeconds.toFixed(1)}s`
  }
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = Math.floor(totalSeconds % 60)

  if (hours > 0) {
    return `${hours}h${minutes.toString().padStart(2, '0')}m${seconds.toString().padStart(2, '0')}s`
  }
  return `${minutes}m${seconds.toString().padStart(2, '0')}s`
}

export interface CursorProps extends HTMLAttributes<HTMLDivElement> {
  hover?: boolean // Enable mouse hover cursor
  time?: number | null // External time position in ms (e.g., video time)
  hoverColor?: string // Color for hover line (default: subtle gray)
  timeColor?: string // Color for external time line (default: accent color)
  /** Left offset in pixels to align with waveform area (default: 48 to match Labels width) */
  labelOffset?: number
}

/**
 * Renders vertical cursor lines over the waveform area.
 *
 * Two cursor types:
 * 1. **Hover cursor** (dashed) - follows mouse, shows time label
 *    - Enable via `hover` prop
 *    - Emits hover events with time position
 *
 * 2. **External time cursor** (solid) - shows external playhead
 *    - Set via `time` prop (ms)
 *    - Use case: sync with video player
 *
 * @example
 * <Viewer.Cursor hover />                     // hover only
 * <Viewer.Cursor time={videoTimeMs} />        // playhead only
 * <Viewer.Cursor hover time={videoTimeMs} />  // both
 */
export function Cursor({
  hover = false,
  time,
  hoverColor = 'rgba(128, 128, 128, 0.5)',
  timeColor,
  labelOffset = 48,
  className,
  ...props
}: CursorProps) {
  const { currentTime, windowSize, scrollBy, emitEvent } = useViewerContext()
  const containerRef = useRef<HTMLDivElement>(null)
  const [hoverX, setHoverX] = useState<number | null>(null)
  const [isHovering, setIsHovering] = useState(false)

  // Stable ref for emitEvent to avoid re-triggering useEffect when callback identity changes
  const emitEventRef = useRef(emitEvent)
  useLayoutEffect(() => {
    emitEventRef.current = emitEvent
  })

  // Stable ref for currentTime to avoid recreating callbacks
  const currentTimeRef = useRef(currentTime)
  useLayoutEffect(() => {
    currentTimeRef.current = currentTime
  })

  // Convert time to x percentage (0-100) - memoized for external time cursor
  const timeToPercent = useMemo(() => {
    return (t: number): number | null => {
      const percent = ((t - currentTime) / windowSize) * 100
      if (percent < 0 || percent > 100) return null
      return percent
    }
  }, [currentTime, windowSize])

  // Convert x percentage to time in ms - stable callback using ref
  const percentToTime = useCallback(
    (percent: number): number => {
      return currentTimeRef.current + (percent / 100) * windowSize
    },
    [windowSize]
  )

  // Mouse tracking for hover cursor
  const handleMouseMove = useCallback((e: MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current
    if (!container) return
    const rect = container.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * 100
    setHoverX(Math.max(0, Math.min(100, x)))
  }, [])

  const handleMouseEnter = useCallback(() => {
    setIsHovering(true)
  }, [])

  const handleMouseLeave = useCallback(() => {
    setHoverX(null)
    setIsHovering(false)
  }, [])

  // Forward wheel events to scrollBy - uses refs to avoid callback recreation
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault()
      const scrollAmount = windowSize * 0.2
      const delta = e.deltaY > 0 ? scrollAmount : -scrollAmount
      scrollBy(delta)
      emitEventRef.current({
        type: 'scroll',
        direction: delta > 0 ? 'forward' : 'back',
        time: Math.max(0, currentTimeRef.current + delta),
      })
    },
    [scrollBy, windowSize]
  )

  // Emit hover events when hovering state changes
  useEffect(() => {
    if (isHovering) {
      const hoverTime = hoverX != null ? percentToTime(hoverX) : undefined
      emitEventRef.current({ type: 'hover', hovering: true, time: hoverTime })
    } else {
      emitEventRef.current({ type: 'hover', hovering: false })
    }
  }, [isHovering, hoverX, percentToTime])

  // Calculate external time cursor position
  const timePercent = time != null ? timeToPercent(time) : null

  // Don't render if nothing to show
  if (!hover && time == null) return null

  return (
    <div
      ref={containerRef}
      className={cn('pointer-events-none absolute inset-y-0 right-0', className)}
      style={{ left: labelOffset }}
      {...props}
    >
      {/* Invisible overlay for mouse tracking */}
      {hover && (
        <div
          className="pointer-events-auto absolute inset-0"
          onMouseEnter={handleMouseEnter}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onWheel={handleWheel}
        />
      )}

      {/* Hover cursor line (dashed) with time label */}
      {hover && hoverX != null && (
        <div
          className="absolute top-0 bottom-0 w-px"
          style={{
            left: `${hoverX}%`,
            borderLeft: `1px dashed ${hoverColor}`,
          }}
        >
          {/* Time label at bottom */}
          <div
            className="absolute bottom-0 left-0 -translate-x-1/2 px-1 py-0.5 text-[10px] font-mono text-text-secondary bg-surface-base/90 rounded whitespace-nowrap"
            style={{ marginBottom: 2 }}
          >
            {formatTimeLabel(percentToTime(hoverX))}
          </div>
        </div>
      )}

      {/* External time cursor line (playhead - solid, 1px) */}
      {timePercent != null && (
        <div
          className="absolute top-0 bottom-0 w-px bg-primary"
          style={{
            left: `${timePercent}%`,
            ...(timeColor ? { backgroundColor: timeColor } : {}),
          }}
        />
      )}
    </div>
  )
}
