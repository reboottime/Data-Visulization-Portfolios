/**
 * EEG Viewer Types
 */

// Re-export provider types for backwards compatibility
export type {
  EEGDataProvider,
  EEGDataRequest,
  EEGDataChunk,
  EEGSample,
  EEGMetadata,
} from './providers/types'

// ============================================================================
// Channel Display Config
// ============================================================================

export interface ChannelConfig {
  id: string
  label: string
  color: string
}

// ============================================================================
// Viewer Handle (for imperative control)
// ============================================================================

export interface ViewerHandle {
  seekTo(timeMs: number): void
  getCurrentTime(): number
}

// ============================================================================
// Viewer Events
// ============================================================================

export type ViewerEvent =
  | { type: 'hover'; hovering: boolean; time?: number }
  | { type: 'seek'; time: number }
  | { type: 'scroll'; direction: 'forward' | 'back'; time: number }
  | { type: 'fullscreen'; active: boolean }
  | { type: 'channelToggle'; channelId: string; visible: boolean }
