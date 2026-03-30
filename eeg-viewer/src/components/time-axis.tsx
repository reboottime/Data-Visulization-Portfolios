'use client'

import type { HTMLAttributes } from 'react'
import { useMemo } from 'react'
import { cn } from '../lib/cn'
import { useViewerContext } from './context'

const MICRO_TICK_INTERVAL = 100 // 0.1 seconds in ms (1/10)
const MINOR_TICK_INTERVAL = 500 // 0.5 seconds in ms (5/10)
const MAJOR_TICK_INTERVAL = 1000 // 1 second in ms
const MICRO_TICK_HEIGHT = 3
const MINOR_TICK_HEIGHT = 6
const MAJOR_TICK_HEIGHT = 11

export interface TimeAxisProps extends HTMLAttributes<HTMLDivElement> {
  /** Left offset in pixels to align with waveform area (default: 48 to match Labels width) */
  labelOffset?: number
}

export function TimeAxis({ className, labelOffset = 48, ...props }: TimeAxisProps) {
  const { currentTime, windowSize } = useViewerContext()

  const formatTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000)
    const hours = Math.floor(totalSeconds / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60

    if (hours > 0) {
      return `${hours}h ${minutes}m`
    }
    if (minutes > 0) {
      return `${minutes}m ${seconds.toString().padStart(2, '0')}s`
    }
    return `${seconds}s`
  }

  const ticks = useMemo(() => {
    const result: { time: number; tickType: 'micro' | 'minor' | 'major'; position: number }[] = []

    // Find the first tick position (round up to nearest 100ms)
    const startTick = Math.ceil(currentTime / MICRO_TICK_INTERVAL) * MICRO_TICK_INTERVAL
    const endTime = currentTime + windowSize

    for (let time = startTick; time < endTime; time += MICRO_TICK_INTERVAL) {
      // Determine tick type: major (1s) > minor (0.5s) > micro (0.1s)
      const tickType =
        time % MAJOR_TICK_INTERVAL === 0
          ? 'major'
          : time % MINOR_TICK_INTERVAL === 0
            ? 'minor'
            : 'micro'
      // Calculate position as percentage across the visible window
      const position = ((time - currentTime) / windowSize) * 100
      result.push({ time, tickType, position })
    }

    return result
  }, [currentTime, windowSize])

  return (
    <div className={cn('relative h-8 border-t border-border-default', className)} {...props}>
      {/* Inner container offset to align with waveform area */}
      <div className="absolute inset-y-0 right-0" style={{ left: labelOffset }}>
        {ticks.map(({ time, tickType, position }) => {
          const height =
            tickType === 'major'
              ? MAJOR_TICK_HEIGHT
              : tickType === 'minor'
                ? MINOR_TICK_HEIGHT
                : MICRO_TICK_HEIGHT
          return (
            <div
              key={time}
              className="absolute top-0 flex flex-col items-center"
              style={{ left: `${position}%`, transform: 'translateX(-50%)' }}
            >
              {/* Tick mark */}
              <div
                className="bg-border-default"
                style={{
                  width: 1,
                  height,
                }}
              />
              {/* Label for major and minor ticks */}
              {tickType === 'major' && (
                <span className="text-xs text-text-tertiary mt-0.5">{formatTime(time)}</span>
              )}
              {tickType === 'minor' && (
                <span className="text-[10px] text-text-tertiary/70 mt-0.5">
                  {(time / 1000).toFixed(1)}s
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
