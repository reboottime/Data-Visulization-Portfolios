'use client'

import {
  useRef,
  useEffect,
  useCallback,
  useState,
  forwardRef,
  useLayoutEffect,
  type HTMLAttributes,
} from 'react'
import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'
import { cn } from '../lib/cn'
import { useViewerContext } from './context'
import type { ChannelPosition } from './signal-panel'

export interface WaveformsProps extends HTMLAttributes<HTMLDivElement> {
  /** Container height from parent */
  containerHeight: number
  /** Height per channel in pixels */
  channelHeight: number
  /** Current scroll position for vertical channel scroll */
  scrollTop: number
  /** Pre-calculated channel positions (with group spacing) */
  channelPositions: ChannelPosition[]
  /** Total content height including padding and group spacing */
  totalContentHeight: number
  /** Whether channels are grouped by area */
  groupByArea: boolean
}

export const Waveforms = forwardRef<HTMLDivElement, WaveformsProps>(function Waveforms(
  {
    className,
    containerHeight,
    channelHeight,
    scrollTop,
    channelPositions,
    totalContentHeight,
    groupByArea,
    ...props
  },
  ref
) {
  const {
    chunk,
    visibleChannels,
    sensitivity,
    scrollBy,
    channels,
    windowSize,
    currentTime,
    emitEvent,
  } = useViewerContext()
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasWrapperRef = useRef<HTMLDivElement>(null)
  const uplotRef = useRef<uPlot | null>(null)
  const [width, setWidth] = useState(0)

  // Stable refs for values used in event handlers to avoid callback recreation
  const currentTimeRef = useRef(currentTime)
  const emitEventRef = useRef(emitEvent)
  useLayoutEffect(() => {
    currentTimeRef.current = currentTime
    emitEventRef.current = emitEvent
  })

  // Wheel handler: scroll time (horizontal navigation) - uses refs to avoid recreation
  const handleWheel = useCallback(
    (e: WheelEvent) => {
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

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [handleWheel])

  // Track container width only
  const rafIdRef = useRef<number>(0)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) {
        const newWidth = entry.contentRect.width
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = requestAnimationFrame(() => {
          setWidth((prev) => (prev === newWidth ? prev : newWidth))
        })
      }
    })

    observer.observe(container)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(rafIdRef.current)
    }
  }, [])

  // Render with uPlot
  useEffect(() => {
    const wrapper = canvasWrapperRef.current
    if (!wrapper || !chunk || channelPositions.length === 0) return

    if (width === 0 || totalContentHeight === 0) return

    // µV range per channel (sensitivity defines the ± range)
    const channelHeightUV = sensitivity * 2

    // Build data: [timestamps, ...channelValues with offsets]
    const timestamps = chunk.samples.map((s) => s.timestamp / 1000)
    const data: uPlot.AlignedData = [timestamps]

    // O(1) channel index lookup for accessing raw data
    const channelIndexMap = new Map(channels.map((c, idx) => [c.id, idx]))

    // Calculate total µV height based on pixel positions
    // Each channel occupies channelHeightUV in µV space, positioned by its pixel top
    const pixelToUV = channelHeightUV / channelHeight
    const totalHeightUV = totalContentHeight * pixelToUV

    // Position channels based on their calculated positions
    for (const pos of channelPositions) {
      const ch = pos.channel
      const dataIndex = channelIndexMap.get(ch.id) ?? -1

      // Convert pixel position to µV offset (invert for canvas coordinate system)
      // Bottom of content is 0 in µV, top is totalHeightUV
      // Waveform values are ±sensitivity around center, so offset is just the centerY conversion
      const centerY = pos.top + pos.height / 2
      const offsetUV = (totalContentHeight - centerY) * pixelToUV

      if (dataIndex >= 0) {
        data.push(
          chunk.samples.map((s) => {
            const value = s.values[dataIndex]
            if (value === undefined && process.env.NODE_ENV === 'development') {
              console.warn(`[EEG] Missing data for channel ${ch.id} at timestamp ${s.timestamp}`)
            }
            const rawValue = value ?? 0
            const clamped = Math.max(-sensitivity, Math.min(sensitivity, rawValue))
            return clamped + offsetUV
          })
        )
      }
    }

    const series: uPlot.Series[] = [
      {},
      ...channelPositions.map((pos) => ({
        stroke: pos.channel.color,
        width: 1.5,
      })),
    ]

    const xMin = chunk.startTime / 1000
    const xMax = (chunk.startTime + windowSize) / 1000

    const opts: uPlot.Options = {
      width,
      height: totalContentHeight,
      scales: {
        x: { time: false, auto: false, range: [xMin, xMax] },
        y: { auto: false, range: [0, totalHeightUV] },
      },
      axes: [{ show: false }, { show: false }],
      series,
      cursor: { show: false },
      legend: { show: false },
    }

    uplotRef.current?.destroy()
    uplotRef.current = new uPlot(opts, data, wrapper)

    return () => {
      uplotRef.current?.destroy()
      uplotRef.current = null
    }
  }, [
    chunk,
    channelPositions,
    sensitivity,
    channels,
    width,
    windowSize,
    totalContentHeight,
    channelHeight,
    currentTime,
  ])

  // Sync scroll when labels scroll
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = scrollTop
    }
  }, [scrollTop])

  return (
    <div
      ref={(node) => {
        containerRef.current = node
        if (typeof ref === 'function') {
          ref(node)
        } else if (ref) {
          ref.current = node
        }
      }}
      className={cn('flex-1 overflow-hidden relative', className)}
      style={{
        // Explicit height constraint - required to clip canvas content properly
        height: containerHeight > 0 ? containerHeight : undefined,
        overflowY: 'hidden',
      }}
      {...props}
    >
      {/* Canvas wrapper - offset by scrollTop to sync with labels */}
      <div
        ref={canvasWrapperRef}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: totalContentHeight,
          transform: `translateY(${-scrollTop}px)`,
        }}
      />
    </div>
  )
})
