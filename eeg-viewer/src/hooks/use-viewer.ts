'use client'

import { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react'
import type { EEGDataProvider, EEGMetadata, EEGDataChunk } from '../providers/types'

interface UseViewerOptions {
  /**
   * Data provider instance. MUST be memoized (useMemo) or stored in state (useState).
   * Passing an unmemoized provider will cause an infinite render loop.
   */
  dataProvider: EEGDataProvider
  windowSize: number // ms
}

export interface UseViewerResult {
  metadata: EEGMetadata | null
  chunk: EEGDataChunk | null
  currentTime: number
  loading: boolean
  error: Error | null
  seekTo: (timeMs: number) => void
  scrollBy: (deltaMs: number) => void
}

export function useViewer({ dataProvider, windowSize }: UseViewerOptions): UseViewerResult {
  const [metadata, setMetadata] = useState<EEGMetadata | null>(null)
  const [chunk, setChunk] = useState<EEGDataChunk | null>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const providerRef = useRef(dataProvider)
  providerRef.current = dataProvider

  // Ref for currentTime to avoid recreating scrollBy on every time change
  const currentTimeRef = useRef(currentTime)
  useLayoutEffect(() => {
    currentTimeRef.current = currentTime
  })

  // Load metadata when provider changes
  useEffect(() => {
    let cancelled = false

    // Reset state when provider changes
    setCurrentTime(0)
    setChunk(null)
    setError(null)

    async function loadMetadata() {
      try {
        setLoading(true)
        const meta = await Promise.resolve(providerRef.current.getMetadata())
        if (!cancelled) {
          setMetadata(meta)
          setLoading(false)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err as Error)
          setLoading(false)
        }
      }
    }

    loadMetadata()
    return () => {
      cancelled = true
    }
  }, [dataProvider])

  // Fetch data when time changes (replay mode)
  // Note: We do NOT clear the previous chunk while loading. This allows the
  // waveform component to keep displaying the old data with a loading overlay,
  // rather than showing a blank screen during seek operations.
  useEffect(() => {
    if (!metadata) return
    if (providerRef.current.subscribe) return // Live mode uses subscribe

    let cancelled = false

    async function loadData() {
      try {
        setLoading(true)
        const data = await Promise.resolve(
          providerRef.current.getData({
            startTime: currentTime,
            endTime: currentTime + windowSize,
          })
        )
        if (!cancelled) {
          setChunk(data)
          setLoading(false)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err as Error)
          setLoading(false)
        }
      }
    }

    loadData()
    return () => {
      cancelled = true
    }
  }, [metadata, currentTime, windowSize])

  // Subscribe to live data
  useEffect(() => {
    if (!metadata) return
    if (!providerRef.current.subscribe) return

    const unsubscribe = providerRef.current.subscribe((newChunk) => {
      setChunk(newChunk)
      setCurrentTime(Math.max(0, newChunk.startTime))
    })

    return unsubscribe
  }, [metadata])

  // Use refs to access latest values without recreating the callback
  const metadataRef = useRef(metadata)
  const windowSizeRef = useRef(windowSize)
  useLayoutEffect(() => {
    metadataRef.current = metadata
    windowSizeRef.current = windowSize
  })

  const seekTo = useCallback((timeMs: number) => {
    const meta = metadataRef.current
    const winSize = windowSizeRef.current
    if (!meta) return
    const maxTime = meta.duration ? meta.duration - winSize : 0
    setCurrentTime(Math.max(0, Math.min(timeMs, maxTime)))
  }, [])

  const scrollBy = useCallback(
    (deltaMs: number) => {
      seekTo(currentTimeRef.current + deltaMs)
    },
    [seekTo]
  )

  return {
    metadata,
    chunk,
    currentTime,
    loading,
    error,
    seekTo,
    scrollBy,
  }
}
