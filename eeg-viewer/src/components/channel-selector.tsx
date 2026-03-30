'use client'

import { useState, useMemo, useRef, useEffect, type HTMLAttributes } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '../lib/cn'
import { useViewerContext } from './context'
import type { ChannelConfig } from '../types'

/**
 * Parse EEG channel name to determine brain region.
 * Based on 10-20/10-10 international electrode placement system.
 */
function getChannelRegion(label: string): string {
  const upper = label.toUpperCase()

  // Order matters - check longer prefixes first
  if (upper.startsWith('FP')) return 'Frontopolar'
  if (upper.startsWith('AF')) return 'Anterior Frontal'
  if (upper.startsWith('FC')) return 'Frontal-Central'
  if (upper.startsWith('FT')) return 'Frontal-Temporal'
  if (upper.startsWith('CP')) return 'Central-Parietal'
  if (upper.startsWith('TP')) return 'Temporal-Parietal'
  if (upper.startsWith('PO')) return 'Parietal-Occipital'
  if (upper.startsWith('F')) return 'Frontal'
  if (upper.startsWith('C')) return 'Central'
  if (upper.startsWith('P')) return 'Parietal'
  if (upper.startsWith('O')) return 'Occipital'
  if (upper.startsWith('T')) return 'Temporal'
  if (upper.startsWith('A')) return 'Auricular'
  if (upper.startsWith('M')) return 'Mastoid'

  return 'Other'
}

interface ChannelGroup {
  name: string
  channels: ChannelConfig[]
}

/** Checkbox with indeterminate state support */
function GroupCheckbox({
  visibility,
  onToggle,
}: {
  visibility: 'all' | 'none' | 'partial'
  onToggle: () => void
}) {
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = visibility === 'partial'
    }
  }, [visibility])

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={visibility === 'all'}
      onChange={onToggle}
      className="h-3.5 w-3.5 rounded border-border-default accent-accent-primary cursor-pointer"
      title={visibility === 'all' ? 'Hide all' : 'Show all'}
    />
  )
}

export interface ChannelSelectorProps extends HTMLAttributes<HTMLDivElement> {
  /** Group channels by brain region (10-20 system) */
  groupByArea?: boolean
}

export function ChannelSelector({
  className,
  groupByArea = false,
  ...props
}: ChannelSelectorProps) {
  const { channels, hiddenChannels, toggleChannel } = useViewerContext()
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set())

  // Group channels by region
  const groups = useMemo<ChannelGroup[]>(() => {
    if (!groupByArea) {
      return [{ name: '', channels }]
    }

    const groupMap = new Map<string, ChannelConfig[]>()

    for (const ch of channels) {
      const region = getChannelRegion(ch.label)
      const existing = groupMap.get(region) || []
      existing.push(ch)
      groupMap.set(region, existing)
    }

    // Sort groups by standard EEG order (anterior to posterior)
    const order = [
      'Frontopolar',
      'Anterior Frontal',
      'Frontal',
      'Frontal-Central',
      'Frontal-Temporal',
      'Central',
      'Central-Parietal',
      'Temporal',
      'Temporal-Parietal',
      'Parietal',
      'Parietal-Occipital',
      'Occipital',
      'Auricular',
      'Mastoid',
      'Other',
    ]

    return order
      .filter((name) => groupMap.has(name))
      .map((name) => ({ name, channels: groupMap.get(name)! }))
  }, [channels, groupByArea])

  const toggleGroup = (groupName: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(groupName)) {
        next.delete(groupName)
      } else {
        next.add(groupName)
      }
      return next
    })
  }

  const toggleGroupVisibility = (group: ChannelGroup, show: boolean) => {
    for (const ch of group.channels) {
      const isCurrentlyVisible = !hiddenChannels.has(ch.id)
      if (isCurrentlyVisible !== show) {
        toggleChannel(ch.id)
      }
    }
  }

  const getGroupVisibility = (group: ChannelGroup) => {
    const visibleCount = group.channels.filter((ch) => !hiddenChannels.has(ch.id)).length
    if (visibleCount === 0) return 'none'
    if (visibleCount === group.channels.length) return 'all'
    return 'partial'
  }

  return (
    <div className={cn('flex flex-col', className)} {...props}>
      {groups.map((group) => {
        const isCollapsed = collapsedGroups.has(group.name)
        const visibility = getGroupVisibility(group)
        const hasGroupHeader = groupByArea && group.name

        return (
          <div key={group.name || 'ungrouped'}>
            {/* Group Header */}
            {hasGroupHeader && (
              <div className="flex items-center gap-1 px-2 py-1.5 bg-surface-raised border-b border-border-default">
                <button
                  onClick={() => toggleGroup(group.name)}
                  className="p-0.5 rounded hover:bg-surface-hover text-text-secondary"
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                <span className="flex-1 text-xs font-medium text-text-secondary">{group.name}</span>

                <span className="text-xs text-text-tertiary">
                  {group.channels.filter((ch) => !hiddenChannels.has(ch.id)).length}/
                  {group.channels.length}
                </span>

                {/* Group visibility toggle */}
                <GroupCheckbox
                  visibility={visibility}
                  onToggle={() => toggleGroupVisibility(group, visibility !== 'all')}
                />
              </div>
            )}

            {/* Channel List */}
            {!isCollapsed && (
              <div className="flex flex-col gap-0.5 p-2">
                {group.channels.map((ch) => {
                  const isVisible = !hiddenChannels.has(ch.id)
                  return (
                    <label
                      key={ch.id}
                      className="flex items-center gap-2 cursor-pointer text-sm px-1 py-1 rounded hover:bg-surface-hover"
                    >
                      <input
                        type="checkbox"
                        checked={isVisible}
                        onChange={() => toggleChannel(ch.id)}
                        className="h-3.5 w-3.5 rounded border-border-default accent-accent-primary"
                      />
                      <div
                        className="h-2 w-2 rounded-full flex-shrink-0"
                        style={{ backgroundColor: ch.color }}
                      />
                      <span className={cn(isVisible ? 'text-text-primary' : 'text-text-tertiary')}>
                        {ch.label}
                      </span>
                    </label>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
