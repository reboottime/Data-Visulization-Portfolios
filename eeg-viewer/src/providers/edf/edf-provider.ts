import type { EEGDataProvider, EEGMetadata, EEGDataChunk, EEGDataRequest } from '../types'
import type { EDFMetadata, EDFWorkerCommand, EDFWorkerResponse } from './types'

export class EDFProvider implements EEGDataProvider {
  private worker: Worker
  private metadata: EDFMetadata
  private pendingRequests = new Map<
    string,
    {
      resolve: (chunk: EEGDataChunk) => void
      reject: (error: Error) => void
      startTime: number
      endTime: number
    }
  >()
  private requestCounter = 0

  constructor(worker: Worker, metadata: EDFMetadata) {
    this.worker = worker
    this.metadata = metadata

    this.worker.onmessage = (event: MessageEvent<EDFWorkerResponse>) => {
      const { data } = event

      if (data.type === 'DATA_RESULT') {
        const pending = this.pendingRequests.get(data.requestId)
        if (pending) {
          pending.resolve({
            // Use requested times, not sample timestamps, to avoid chunk boundary gaps
            startTime: pending.startTime,
            endTime: pending.endTime,
            samples: data.samples.map((s) => ({
              timestamp: s.timestamp,
              values: s.values,
            })),
          })
          this.pendingRequests.delete(data.requestId)
        }
      } else if (data.type === 'DATA_ERROR') {
        const pending = this.pendingRequests.get(data.requestId)
        if (pending) {
          pending.reject(new Error(data.error))
          this.pendingRequests.delete(data.requestId)
        }
      }
    }
  }

  getMetadata(): EEGMetadata {
    return {
      channels: this.metadata.channels,
      sampleRate: this.metadata.sampleRate,
      duration: this.metadata.duration,
    }
  }

  getData(request: EEGDataRequest): Promise<EEGDataChunk> {
    return new Promise((resolve, reject) => {
      const requestId = `req-${++this.requestCounter}`
      this.pendingRequests.set(requestId, {
        resolve,
        reject,
        startTime: request.startTime,
        endTime: request.endTime,
      })

      const command: EDFWorkerCommand = {
        type: 'GET_DATA',
        startMs: request.startTime,
        endMs: request.endTime,
        requestId,
      }
      this.worker.postMessage(command)
    })
  }

  getEDFMetadata(): EDFMetadata {
    return this.metadata
  }

  terminate() {
    // Reject all pending requests before terminating
    for (const { reject } of this.pendingRequests.values()) {
      reject(new Error('Provider terminated'))
    }
    this.pendingRequests.clear()
    this.worker.terminate()
  }
}
