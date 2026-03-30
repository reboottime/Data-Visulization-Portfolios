'use client'

import { useRef, useEffect, useState, useCallback, useMemo, type HTMLAttributes } from 'react'
import { cn } from '../lib/cn'
import { useViewerContext } from './context'
import { Labels } from './labels'
import { Waveforms } from './waveforms'
import type { ChannelConfig } from '../types'

/**
 * Minimum channel height in pixels (ACNS clinical standard).
 */
const MIN_CHANNEL_HEIGHT_PX = 40

/**
 * Spacing between channel groups when grouped by area (pixels).
 */
const GROUP_SPACING_PX = 16

/**
 * Vertical padding at top and bottom of content area (pixels).
 */
const VERTICAL_PADDING_PX = 8

/**
 * Parse EEG channel name to determine brain region.
 * Based on 10-20/10-10 international electrode placement system.
 */
function getChannelRegion(label: string): string {
  const upper = label.toUpperCase()

  // Order matters - check longer prefixes first
  if (upper.startsWith('FP')) return 'Frontopolar'
  if (upper.startsWith('AF')) return 'Anterior Frontal'
  if (upper.startsWith('FC')) return 'Frontal-Central'
  if (upper.startsWith('FT')) return 'Frontal-Temporal'
  if (upper.startsWith('CP')) return 'Central-Parietal'
  if (upper.startsWith('TP')) return 'Temporal-Parietal'
  if (upper.startsWith('PO')) return 'Parietal-Occipital'
  if (upper.startsWith('F')) return 'Frontal'
  if (upper.startsWith('C')) return 'Central'
  if (upper.startsWith('P')) return 'Parietal'
  if (upper.startsWith('O')) return 'Occipital'
  if (upper.startsWith('T')) return 'Temporal'
  if (upper.startsWith('A')) return 'Auricular'
  if (upper.startsWith('M')) return 'Mastoid'

  return 'Other'
}

export interface ChannelPosition {
  channel: ChannelConfig
  top: number
  height: number
  groupIndex: number
}

export interface SignalPanelProps extends HTMLAttributes<HTMLDivElement> {
  /** Group channels by brain region with spacing between groups */
  groupByArea?: boolean
}

/**
 * SignalPanel displays EEG waveforms with synchronized labels.
 *
 * Contains Labels (left sidebar) and Waveforms (canvas) with shared
 * vertical scroll. Each channel row is 40px height with 8px padding.
 *
 * Scroll behavior:
 * - Mouse wheel on waveforms → scrolls time (horizontal)
 * - Mouse wheel on labels → scrolls channels (vertical)
 */
export function SignalPanel({ className, groupByArea = false, ...props }: SignalPanelProps) {
  const { visibleChannels } = useViewerContext()
  const containerRef = useRef<HTMLDivElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const waveformsRef = useRef<HTMLDivElement>(null)
  const [containerHeight, setContainerHeight] = useState(0)
  const [scrollTop, setScrollTop] = useState(0)
  const rafIdRef = useRef<number>(0)

  // Measure container height
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) {
        const { height } = entry.contentRect
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = requestAnimationFrame(() => {
          setContainerHeight((prev) => (prev === height ? prev : height))
        })
      }
    })

    observer.observe(container)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(rafIdRef.current)
    }
  }, [])

  // Calculate channel positions with group spacing
  const { channelPositions, totalContentHeight } = useMemo(() => {
    const positions: ChannelPosition[] = []
    let currentTop = VERTICAL_PADDING_PX
    let currentGroup = ''
    let groupIndex = 0

    // Sort by region order if groupByArea
    const regionOrder = [
      'Frontopolar',
      'Anterior Frontal',
      'Frontal',
      'Frontal-Central',
      'Frontal-Temporal',
      'Central',
      'Central-Parietal',
      'Temporal',
      'Temporal-Parietal',
      'Parietal',
      'Parietal-Occipital',
      'Occipital',
      'Auricular',
      'Mastoid',
      'Other',
    ]

    const sortedChannels = groupByArea
      ? [...visibleChannels].sort((a, b) => {
          const regionA = getChannelRegion(a.label)
          const regionB = getChannelRegion(b.label)
          return regionOrder.indexOf(regionA) - regionOrder.indexOf(regionB)
        })
      : visibleChannels

    for (const channel of sortedChannels) {
      const region = groupByArea ? getChannelRegion(channel.label) : ''

      // Add group spacing when entering a new group (except first)
      if (groupByArea && region !== currentGroup && positions.length > 0) {
        currentTop += GROUP_SPACING_PX
        groupIndex++
      }
      currentGroup = region

      positions.push({
        channel,
        top: currentTop,
        height: MIN_CHANNEL_HEIGHT_PX,
        groupIndex,
      })

      currentTop += MIN_CHANNEL_HEIGHT_PX
    }

    // Add bottom padding
    const totalHeight = currentTop + VERTICAL_PADDING_PX

    return { channelPositions: positions, totalContentHeight: totalHeight }
  }, [visibleChannels, groupByArea])

  const channelHeightPx = MIN_CHANNEL_HEIGHT_PX
  const needsScroll = totalContentHeight > containerHeight && containerHeight > 0
  const maxScroll = Math.max(0, totalContentHeight - containerHeight)

  // Handle scroll sync between labels and waveforms
  const handleScroll = useCallback(
    (newScrollTop: number) => {
      const clamped = Math.max(0, Math.min(maxScroll, newScrollTop))
      setScrollTop(clamped)

      // Sync waveforms scroll
      if (waveformsRef.current) {
        waveformsRef.current.scrollTop = clamped
      }
    },
    [maxScroll]
  )

  // Handle labels scroll event
  const handleLabelsScroll = useCallback(
    (e: Event) => {
      const target = e.target as HTMLDivElement
      handleScroll(target.scrollTop)
    },
    [handleScroll]
  )

  // Attach scroll listener to labels
  useEffect(() => {
    const labels = labelsRef.current
    if (!labels) return
    labels.addEventListener('scroll', handleLabelsScroll)
    return () => labels.removeEventListener('scroll', handleLabelsScroll)
  }, [handleLabelsScroll])

  // Reset scroll when channels change
  useEffect(() => {
    setScrollTop(0)
    if (labelsRef.current) labelsRef.current.scrollTop = 0
    if (waveformsRef.current) waveformsRef.current.scrollTop = 0
  }, [visibleChannels.length])

  return (
    <div ref={containerRef} className={cn('flex flex-1 min-h-0 overflow-hidden', className)} {...props}>
      <Labels
        ref={labelsRef}
        containerHeight={containerHeight}
        channelHeight={channelHeightPx}
        totalContentHeight={totalContentHeight}
        scrollTop={scrollTop}
        needsScroll={needsScroll}
        channelPositions={channelPositions}
        groupByArea={groupByArea}
      />
      <Waveforms
        ref={waveformsRef}
        containerHeight={containerHeight}
        channelHeight={channelHeightPx}
        scrollTop={scrollTop}
        channelPositions={channelPositions}
        totalContentHeight={totalContentHeight}
        groupByArea={groupByArea}
      />
    </div>
  )
}
