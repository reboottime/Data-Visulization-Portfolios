// Types for EDF file loading and worker communication

export interface EDFMetadata {
  patientId: string
  recordingId: string
  startDate: Date
  channels: string[]
  sampleRate: number
  duration: number // ms
}

// Worker Messages: Main -> Worker
export type EDFWorkerCommand =
  | { type: 'PARSE'; buffer: ArrayBuffer }
  | { type: 'GET_DATA'; startMs: number; endMs: number; requestId: string }

// Worker Messages: Worker -> Main
export type EDFWorkerResponse =
  | { type: 'METADATA'; metadata: EDFMetadata }
  | { type: 'PARSE_ERROR'; error: string }
  | { type: 'DATA_RESULT'; requestId: string; samples: EDFSample[] }
  | { type: 'DATA_ERROR'; requestId: string; error: string }

export interface EDFSample {
  timestamp: number
  values: number[]
}

// Loader component states
export type LoaderState = 'idle' | 'loading' | 'ready' | 'error'
