/// <reference lib="webworker" />

// edfjs types based on actual API from source
interface EDFChannel {
  label: string
  physical_dimension: string
  physical_minimum: number
  physical_maximum: number
  digital_minimum: number
  digital_maximum: number
  samples_per_record: number
}

declare class EDF {
  read_buffer(buffer: ArrayBuffer, header_only?: boolean): void
  channels: EDFChannel[]
  sampling_rate: Record<string, number>
  duration: number
  startdatetime: Date
  get_physical_samples(
    t0: number,
    dt: number,
    channels: string[],
    n: number
  ): Promise<Record<string, Float64Array>>
}

declare const edfjs: { EDF: typeof EDF }
declare function importScripts(...urls: string[]): void

// Types inlined to avoid ES module imports in classic worker
interface EDFMetadata {
  patientId: string
  recordingId: string
  startDate: Date
  channels: string[]
  sampleRate: number
  duration: number
}

interface EDFSample {
  timestamp: number
  values: number[]
}

type EDFWorkerCommand =
  | { type: 'PARSE'; buffer: ArrayBuffer }
  | { type: 'GET_DATA'; startMs: number; endMs: number; requestId: string }

type EDFWorkerResponse =
  | { type: 'METADATA'; metadata: EDFMetadata }
  | { type: 'PARSE_ERROR'; error: string }
  | { type: 'DATA_RESULT'; requestId: string; samples: EDFSample[] }
  | { type: 'DATA_ERROR'; requestId: string; error: string }

// Load edfjs from CDN (pinned version for stability)
importScripts('https://cdn.jsdelivr.net/npm/edfjs@0.6.0/dist/edf.min.js')

let edf: EDF | null = null
let metadata: EDFMetadata | null = null
let channelLabels: string[] = []

function send(message: EDFWorkerResponse) {
  self.postMessage(message)
}

function parseEDF(buffer: ArrayBuffer) {
  try {
    edf = new edfjs.EDF()
    edf.read_buffer(buffer)

    // Get channel labels from channels array
    channelLabels = edf.channels.map((ch) => ch.label.trim())

    // Get sample rate (use first channel's rate as representative)
    const firstLabel = channelLabels[0]
    const sampleRate = firstLabel ? edf.sampling_rate[firstLabel] : 256

    // Duration is in seconds, convert to ms
    const duration = edf.duration * 1000

    metadata = {
      patientId: '',
      recordingId: '',
      startDate: edf.startdatetime || new Date(),
      channels: channelLabels,
      sampleRate,
      duration,
    }

    send({ type: 'METADATA', metadata })
  } catch (err) {
    send({ type: 'PARSE_ERROR', error: err instanceof Error ? err.message : 'Failed to parse EDF' })
  }
}

async function getData(startMs: number, endMs: number, requestId: string, isRetry = false) {
  if (!edf || !metadata) {
    send({ type: 'DATA_ERROR', requestId, error: 'EDF not loaded' })
    return
  }

  try {
    const { sampleRate } = metadata
    const t0 = startMs / 1000 // start time in seconds
    const dt = (endMs - startMs) / 1000 // duration in seconds
    // Use floor+1 for predictable sample count that doesn't exceed endMs
    const n = Math.floor(dt * sampleRate) + 1

    // Get physical samples for all channels (returns Promise)
    const channelData = await edf.get_physical_samples(t0, dt, channelLabels, n)

    // Validate all channels have data - edfjs may return incomplete data on first call
    // for large files while internal indexes are being built lazily.
    // Note: We only check for empty arrays, not zero values. Legitimate EEG data can
    // contain flatlines (e.g., disconnected electrodes, isoelectric signals).
    const emptyChannels = channelLabels.filter((label) => {
      const samples = channelData[label]
      return !samples || samples.length === 0
    })

    // If channels missing data on first call, retry once after short delay
    if (emptyChannels.length > 0 && !isRetry) {
      await new Promise((r) => setTimeout(r, 100))
      return getData(startMs, endMs, requestId, true)
    }

    const samples: EDFSample[] = []

    // Build sample array
    for (let i = 0; i < n; i++) {
      const timestamp = startMs + (i / sampleRate) * 1000
      const values: number[] = []

      for (const label of channelLabels) {
        const channelSamples = channelData[label]
        values.push(channelSamples?.[i] ?? 0)
      }

      samples.push({ timestamp, values })
    }

    send({ type: 'DATA_RESULT', requestId, samples })
  } catch (err) {
    send({
      type: 'DATA_ERROR',
      requestId,
      error: err instanceof Error ? err.message : 'Failed to get data',
    })
  }
}

self.onmessage = (event: MessageEvent<EDFWorkerCommand>) => {
  const { data } = event

  switch (data.type) {
    case 'PARSE':
      parseEDF(data.buffer)
      break
    case 'GET_DATA':
      getData(data.startMs, data.endMs, data.requestId)
      break
  }
}
