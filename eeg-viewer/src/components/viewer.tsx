'use client'

import {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  forwardRef,
  useImperativeHandle,
  useCallback,
  type ReactNode,
  type HTMLAttributes,
} from 'react'
import { cn } from '../lib/cn'
import { useViewer } from '../hooks/use-viewer'
import { ViewerContext } from './context'
import { Labels } from './labels'
import { ChannelSelector } from './channel-selector'
import { Waveforms } from './waveforms'
import { SignalPanel } from './signal-panel'
import { TimeAxis } from './time-axis'
import { Loading } from './loading'
import { Cursor } from './cursor'
import type { EEGDataProvider } from '../providers/types'
import type { ChannelConfig, ViewerHandle, ViewerEvent } from '../types'

export interface ViewerProps extends HTMLAttributes<HTMLDivElement> {
  dataProvider: EEGDataProvider
  channels: ChannelConfig[]
  hiddenChannels?: string[]
  windowSize?: number // seconds
  sensitivity?: number // µV
  onEvent?: (event: ViewerEvent) => void
  children?: ReactNode
}

const ViewerRoot = forwardRef<ViewerHandle, ViewerProps>(function Viewer(
  {
    dataProvider,
    channels,
    hiddenChannels: initialHidden = [],
    windowSize = 10,
    sensitivity = 100,
    onEvent,
    children,
    className,
    ...props
  },
  ref
) {
  const windowSizeMs = windowSize * 1000
  const { metadata, chunk, currentTime, loading, seekTo, scrollBy } = useViewer({
    dataProvider,
    windowSize: windowSizeMs,
  })

  const [hiddenSet, setHiddenSet] = useState(() => new Set(initialHidden))

  const emitEvent = useCallback(
    (event: ViewerEvent) => {
      onEvent?.(event)
    },
    [onEvent]
  )

  // Sync internal state when prop changes (for external control)
  // Compare by value to avoid infinite loop from array reference changes
  const initialHiddenKey = JSON.stringify(initialHidden.slice().sort())
  useEffect(() => {
    setHiddenSet(new Set(initialHidden))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialHiddenKey])

  const toggleChannel = useCallback(
    (id: string) => {
      const wasHidden = hiddenSet.has(id)
      setHiddenSet((prev) => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      })
      emitEvent({ type: 'channelToggle', channelId: id, visible: wasHidden })
    },
    [emitEvent, hiddenSet]
  )

  const visibleChannels = channels.filter((ch) => !hiddenSet.has(ch.id))

  // Use ref to always return latest currentTime without recreating handle
  const currentTimeRef = useRef(currentTime)
  useLayoutEffect(() => {
    currentTimeRef.current = currentTime
  })

  useImperativeHandle(
    ref,
    () => ({
      seekTo,
      getCurrentTime: () => currentTimeRef.current,
    }),
    [seekTo]
  )

  const contextValue = {
    metadata,
    chunk,
    channels,
    hiddenChannels: hiddenSet,
    visibleChannels,
    currentTime,
    windowSize: windowSizeMs,
    sensitivity,
    loading,
    seekTo,
    scrollBy,
    toggleChannel,
    emitEvent,
  }

  return (
    <ViewerContext.Provider value={contextValue}>
      <div className={cn('relative flex h-full flex-col bg-surface-base', className)} {...props}>
        {children}
      </div>
    </ViewerContext.Provider>
  )
})

export const Viewer = Object.assign(ViewerRoot, {
  Labels,
  ChannelSelector,
  Waveforms,
  SignalPanel,
  TimeAxis,
  Loading,
  Cursor,
})
