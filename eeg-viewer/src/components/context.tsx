'use client'

import { createContext, useContext } from 'react'
import type { EEGMetadata, EEGDataChunk } from '../providers/types'
import type { ChannelConfig, ViewerEvent } from '../types'

export interface ViewerContextValue {
  metadata: EEGMetadata | null
  chunk: EEGDataChunk | null
  channels: ChannelConfig[]
  hiddenChannels: Set<string>
  visibleChannels: ChannelConfig[]
  currentTime: number
  windowSize: number
  sensitivity: number
  loading: boolean
  error: Error | null
  seekTo: (timeMs: number) => void
  scrollBy: (deltaMs: number) => void
  toggleChannel: (id: string) => void
  emitEvent: (event: ViewerEvent) => void
}

export const ViewerContext = createContext<ViewerContextValue | null>(null)

export function useViewerContext() {
  const ctx = useContext(ViewerContext)
  if (!ctx) throw new Error('Must be used within Viewer')
  return ctx
}
