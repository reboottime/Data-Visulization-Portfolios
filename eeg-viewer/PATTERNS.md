# Design Patterns

Detailed documentation of patterns used in the EEG Viewer.

## 1. Compound Components with Object.assign

**Source:** `src/components/viewer.tsx`

### The Pattern

```tsx
// 1. Define the root component (with forwardRef for imperative handle)
const ViewerRoot = forwardRef<ViewerHandle, ViewerProps>(function Viewer(
  { dataProvider, channels, children, ...props },
  ref
) {
  // ... hook calls, state, context setup ...

  return (
    <ViewerContext.Provider value={contextValue}>
      <div {...props}>
        {children}  {/* <-- children renders subcomponents */}
      </div>
    </ViewerContext.Provider>
  )
})

// 2. Attach subcomponents to root using Object.assign
export const Viewer = Object.assign(ViewerRoot, {
  Labels,
  ChannelSelector,
  Waveforms,
  SignalPanel,
  TimeAxis,
  Loading,
  Cursor,
})
```

### Why This Works

`Object.assign` merges properties onto the function object. In JavaScript, functions are objects, so you can attach properties to them:

```ts
// ViewerRoot is a function (React component)
// After Object.assign, Viewer has both:
//   - callable as <Viewer ... />
//   - properties like Viewer.Labels, Viewer.Waveforms
```

### Usage (Consumer Side)

```tsx
<Viewer dataProvider={provider} channels={channels}>
  <Viewer.ChannelSelector />
  <Viewer.SignalPanel />
  <Viewer.TimeAxis />
  <Viewer.Cursor hover time={videoTime} />
  <Viewer.Loading />
</Viewer>
```

### Benefits

| Benefit                | Explanation                                        |
|------------------------|-----------------------------------------------------|
| **Namespaced API**     | `Viewer.Labels` instead of `ViewerLabels`          |
| **Flexible composition**| Consumer decides layout order and nesting         |
| **Discoverability**    | IDE autocomplete shows all subcomponents           |
| **Encapsulation**      | Subcomponents only work inside `<Viewer>` (context)|

### How Subcomponents Access Shared State

All subcomponents use `useViewerContext()` to access the parent's state:

```tsx
// Inside Labels, Waveforms, etc.
const { visibleChannels, currentTime, sensitivity } = useViewerContext()
```

---

## 2. Provider/Adapter Pattern

`EDFProvider` wraps the Web Worker and adapts it to the `EEGDataProvider` interface.

### Interface (Contract)

```ts
interface EEGDataProvider {
  getMetadata(): Promise<EEGMetadata> | EEGMetadata
  getData(request: EEGDataRequest): Promise<EEGDataChunk> | EEGDataChunk
  subscribe?(callback: (chunk: EEGDataChunk) => void): () => void
}
```

### Adapter Implementation

```ts
class EDFProvider implements EEGDataProvider {
  private worker: Worker
  private metadata: EDFMetadata

  getMetadata(): EEGMetadata {
    // Translate EDF-specific → generic interface
    return {
      channels: this.metadata.channels,
      sampleRate: this.metadata.sampleRate,
      duration: this.metadata.duration,
    }
  }

  getData(request: EEGDataRequest): Promise<EEGDataChunk> {
    // Bridge Worker's postMessage to Promise
    return new Promise((resolve, reject) => {
      // ...
    })
  }
}
```

### Why Adapter?

```
EEGDataProvider  (generic interface)
       ^
  EDFProvider    (adapter)
       |
  Web Worker     (EDF-specific logic)
```

The consumer (Viewer) never knows:
- What file format is being parsed
- That a Worker is involved
- How threading works

---

## 3. Promise Bridge

Workers communicate via callbacks (`postMessage` / `onmessage`). The Promise bridge wraps this in async/await:

```ts
getData(request: EEGDataRequest): Promise<EEGDataChunk> {
  return new Promise((resolve, reject) => {
    const requestId = `req-${this.requestCounter++}`

    // Store handlers for later
    this.pendingRequests.set(requestId, { resolve, reject })

    // Send command to worker
    this.worker.postMessage({
      type: 'GET_DATA',
      requestId,
      startMs: request.startTime,
      endMs: request.endTime,
    })
  })
}

// In constructor - handle worker responses
this.worker.onmessage = (e) => {
  if (e.data.type === 'DATA_RESULT') {
    const pending = this.pendingRequests.get(e.data.requestId)
    if (pending) {
      pending.resolve(e.data.chunk)
      this.pendingRequests.delete(e.data.requestId)
    }
  }
}
```

### Consumer Experience

```ts
// Clean async/await - no postMessage knowledge needed
const chunk = await provider.getData({ startTime: 0, endTime: 10000 })
```

---

## 4. Pending Requests Map

Multiple `getData()` calls can be in-flight simultaneously. A Map correlates responses:

```
getData() called          Worker responds
  -> store resolve/reject    -> look up "req-1" in Map
     under "req-1"           -> call resolve(chunk)
  -> postMessage             -> delete from Map
     { requestId: "req-1" }
```

```ts
private pendingRequests = new Map<string, {
  resolve: (chunk: EEGDataChunk) => void
  reject: (error: Error) => void
}>()
```

---

## 5. Windowed Data Loading

The viewer renders windowed data, not the whole file.

### How It Works

```ts
// use-viewer.ts
getData({
  startTime: currentTime,
  endTime: currentTime + windowSize,
})
```

When a new chunk arrives, it **replaces** the previous one — no accumulation. The main thread holds at most one `EEGDataChunk` at any moment.

### Memory Layout

```
WORKER MEMORY          MAIN THREAD MEMORY
+------------------+   +----------------------+
| full raw binary  |   | one decoded window   |
| (bytes, cheap)   |   | (Float64, small)     |
+------------------+   +----------------------+
       |                        ^
       | decode on demand       |
       +------------------------+
```

### Why This Works

- Raw binary bytes are cheap (~100MB for 1-hour EEG)
- Fully decoded floats would be ~800MB+
- Worker has isolated memory, doesn't affect React rendering

---

## Pattern Summary

| Pattern          | Role                                                   |
|------------------|--------------------------------------------------------|
| Compound Components | Flexible, composable UI API                         |
| Adapter          | Translates EDF/Worker internals → generic interface    |
| Promise bridge   | Converts event-based Worker comms → async/await        |
| Pending Map      | Correlates async responses to their originating promises |
| Windowed Loading | Memory-efficient streaming of large files              |

The **Adapter + Promise bridge** combination is common when bridging low-level transports (Workers, WebSockets, IndexedDB) to application-level code.
