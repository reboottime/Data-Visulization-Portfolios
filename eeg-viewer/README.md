# EEG Viewer

Real-time EEG waveform visualization built with React and uPlot.

## What the User Sees

```
┌─────────────────────────────────────────────────────────────────────┐
│                        CONTROL BAR                                  │
│  [◀ ▶]  [▶ Play]  [Window: 10s ▼]  [Sensitivity: 100µV]  [📷]      │
├──────────┬──────────────────────────────────────────────────────────┤
│          │                    TIME AXIS                             │
│          │    0s        5s        10s       15s       20s           │
│          │    │    │    │    │    │    │    │    │    │             │
│ CHANNEL  ├──────────────────────────────────────────────────────────┤
│ SELECTOR │                                                          │
│          │  FC5  ∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿         │
│ ☑ Frontal│                                                          │
│   ☑ FC5  │  FC3  ∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿         │
│   ☑ FC3  │                        WAVEFORMS                         │
│   ☐ FC1  │  FC1  ∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿         │
│          │                      (uPlot canvas)                      │
│ ☑ Central│  C3   ∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿         │
│   ☑ C3   │                                                          │
│   ☑ C1   │  C1   ∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿∿         │
│          │                          │                               │
├──────────┴──────────────────────────┼───────────────────────────────┤
│  Recording: 2m30s | 256 Hz | 64ch   │ ← CURSOR (playhead)           │
└─────────────────────────────────────────────────────────────────────┘
```

## Component Architecture

```
                              ┌─────────────────┐
                              │     Viewer      │
                              │  (Root + Ref)   │
                              └────────┬────────┘
                                       │
                                       ▼
                         ┌─────────────────────────┐
                         │    ViewerContext        │
                         │  (State Distribution)   │
                         └─────────────┬───────────┘
                                       │
            ┌──────────────────────────┼──────────────────────────┐
            │                          │                          │
            ▼                          ▼                          ▼
   ┌─────────────────┐      ┌─────────────────┐      ┌─────────────────┐
   │  SignalPanel    │      │    TimeAxis     │      │ ChannelSelector │
   │ (Scroll Sync)   │      │  (Tick Marks)   │      │  (Visibility)   │
   └────────┬────────┘      └─────────────────┘      └─────────────────┘
            │
     ┌──────┴──────┐
     │             │
     ▼             ▼
┌─────────┐  ┌───────────┐
│ Labels  │  │ Waveforms │
│(Sidebar)│  │ (Canvas)  │
└─────────┘  └───────────┘
```

## Provider Abstraction (OOP Pattern)

```
┌─────────────────────────────────────────────────────────────────────┐
│                     INTERFACE (Contract)                            │
│                                                                     │
│   EEGDataProvider {                                                 │
│     getMetadata(): Promise<EEGMetadata> | EEGMetadata              │
│     getData(request): Promise<EEGDataChunk> | EEGDataChunk         │
│     subscribe?(callback): () => void   // optional, for live       │
│   }                                                                 │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
                                   △
                                   │ implements
                                   │
         ┌─────────────────────────┼─────────────────────────┐
         │                         │                         │
         ▼                         ▼                         ▼
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   EDFProvider   │     │  LiveProvider   │     │  MockProvider   │
│                 │     │   (future)      │     │   (testing)     │
│ • Worker-based  │     │ • WebSocket     │     │ • Fixture data  │
│ • File parsing  │     │ • Real-time     │     │ • Deterministic │
│ • Replay mode   │     │ • subscribe()   │     │                 │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

### Why This Pattern?

**Decoupling** - Viewer only knows interface, not implementation details.

| Benefit              | Example                                       |
|----------------------|-----------------------------------------------|
| Swap data source     | EDF file → WebSocket stream → mock data       |
| Test without files   | Inject MockProvider with deterministic data   |
| Hide complexity      | Worker threading is EDFProvider's problem     |
| Single responsibility| Viewer renders, Provider fetches              |

## Data Pipeline

```
┌──────────────┐
│  .EDF FILE   │
│  (Binary)    │
└──────┬───────┘
       │ ArrayBuffer
       ▼
┌──────────────────────────────────────────────────────────────┐
│                        WEB WORKER                            │
│  ┌────────────┐    ┌─────────────┐    ┌─────────────────┐   │
│  │  edfjs     │ →  │   Parse     │ →  │    Metadata     │   │
│  │ (library)  │    │   Header    │    │ channels, rate  │   │
│  └────────────┘    └─────────────┘    └─────────────────┘   │
└──────────────────────────────────────────────────────────────┘
       │
       │ postMessage
       ▼
┌──────────────────┐
│   EDFProvider    │  ← Wraps worker communication
│  (Main Thread)   │  ← Implements EEGDataProvider interface
└────────┬─────────┘
         │
         │ getMetadata(), getData(start, end)
         ▼
┌──────────────────┐
│   useViewer      │  ← Hook: orchestrates data loading
│     (Hook)       │  ← Handles seek, scroll, loading state
└────────┬─────────┘
         │
         │ metadata, chunk, currentTime
         ▼
┌──────────────────┐
│  ViewerContext   │  ← Distributes state to all children
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│   Waveforms      │  ← Transforms data for uPlot
│   (Component)    │  ← Renders canvas
└──────────────────┘
```

## Usage

```tsx
import { Viewer } from './components/viewer'
import { EDFProvider } from './providers/edf'

// Create provider from loaded file
const provider = new EDFProvider(worker, metadata)

// Render viewer with compound components
<Viewer dataProvider={provider} channels={channels}>
  <Viewer.SignalPanel />
  <Viewer.TimeAxis />
  <Viewer.Cursor hover />
  <Viewer.Loading />
</Viewer>
```

## Key Design Decisions

| Decision | Why |
|----------|-----|
| **Compound Components** | Flexible layout - user composes `<Viewer.Labels>`, `<Viewer.Waveforms>` etc. |
| **Web Worker** | EDF parsing is CPU-intensive, keeps UI responsive |
| **Context API** | 10+ components need shared state, avoids prop drilling |
| **uPlot** | High-performance canvas for 64+ channels at 256Hz |
| **Provider Interface** | Decouples viewer from data source (file, WebSocket, mock) |

## File Structure

```
eeg-viewer/
├── src/
│   ├── components/
│   │   ├── viewer.tsx        # Root compound component
│   │   ├── context.tsx       # ViewerContext + useViewerContext
│   │   ├── signal-panel.tsx  # Labels + Waveforms with synced scroll
│   │   ├── waveforms.tsx     # uPlot canvas + transforms
│   │   ├── labels.tsx        # Channel name sidebar
│   │   ├── time-axis.tsx     # Tick marks and labels
│   │   ├── cursor.tsx        # Hover + playhead cursors
│   │   └── loading.tsx       # Spinner overlay
│   ├── providers/
│   │   ├── types.ts          # EEGDataProvider interface
│   │   └── edf/
│   │       ├── edf-provider.ts   # Main thread wrapper
│   │       └── edf.worker.ts     # Web Worker (parsing)
│   ├── hooks/
│   │   └── use-viewer.ts     # Data loading orchestration
│   └── types.ts              # ChannelConfig, ViewerHandle, ViewerEvent
└── README.md
```

## Patterns Documented

See [PATTERNS.md](./PATTERNS.md) for detailed documentation of:

- Compound Components with Object.assign
- Provider/Adapter Pattern for Worker communication
- Promise Bridge for async Worker calls
- Pending Requests Map for request-response correlation
