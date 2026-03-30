// Components
export { Viewer, type ViewerProps } from './components/viewer'
export { SignalPanel, type SignalPanelProps, type ChannelPosition } from './components/signal-panel'
export { Labels, type LabelsProps } from './components/labels'
export { Waveforms, type WaveformsProps } from './components/waveforms'
export { TimeAxis } from './components/time-axis'
export { Cursor, type CursorProps } from './components/cursor'
export { Loading } from './components/loading'
export { ChannelSelector, type ChannelSelectorProps } from './components/channel-selector'
export { useViewerContext, type ViewerContextValue } from './components/context'

// Hooks
export { useViewer, type UseViewerResult } from './hooks/use-viewer'

// Provider types
export type {
  EEGDataProvider,
  EEGMetadata,
  EEGDataChunk,
  EEGDataRequest,
  EEGSample,
} from './providers/types'

// EDF Provider
export { EDFProvider } from './providers/edf/edf-provider'
export type { EDFMetadata, EDFWorkerCommand, EDFWorkerResponse } from './providers/edf/types'

// Viewer types
export type { ChannelConfig, ViewerHandle, ViewerEvent } from './types'
