/**
 * EEG Data Provider Types
 *
 * These types define the contract between the viewer and data sources.
 * Implement EEGDataProvider to connect any data source to the viewer.
 */

// ============================================================================
// Data Format (standardized - viewer only understands this)
// ============================================================================

export interface EEGSample {
  timestamp: number
  values: number[]
}

export interface EEGDataChunk {
  startTime: number
  endTime: number
  samples: EEGSample[]
}

export interface EEGMetadata {
  channels: string[]
  sampleRate: number
  duration: number | null // null for live streaming
}

// ============================================================================
// Data Provider (developer implements this)
// ============================================================================

export interface EEGDataRequest {
  startTime: number
  endTime: number
}

export interface EEGDataProvider {
  getMetadata(): Promise<EEGMetadata> | EEGMetadata
  getData(request: EEGDataRequest): Promise<EEGDataChunk> | EEGDataChunk
  subscribe?(callback: (chunk: EEGDataChunk) => void): () => void
}
