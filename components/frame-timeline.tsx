"use client"

import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import type { Frame, Annotation } from "@/app/page"

type FrameTimelineProps = {
  frames: Frame[]
  selectedFrame: Frame | null
  onSelectFrame: (frame: Frame) => void
  annotations: Annotation[]
}

export function FrameTimeline({ frames, selectedFrame, onSelectFrame, annotations }: FrameTimelineProps) {
  return (
    <ScrollArea className="w-full">
      <div className="flex gap-3 pb-2">
        {frames.map((frame, index) => {
          const frameAnnotations = annotations.filter((a) => a.frameId === frame.id)
          const isSelected = selectedFrame?.id === frame.id

          return (
            <button
              key={frame.id}
              onClick={() => onSelectFrame(frame)}
              className={cn(
                "group relative flex-shrink-0 overflow-hidden rounded-lg border-2 transition-all",
                isSelected ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-primary/50",
              )}
            >
              <div className="relative h-24 w-36">
                <img
                  src={frame.imageUrl || "/placeholder.svg"}
                  alt={`Frame ${index + 1}`}
                  className="h-full w-full object-cover"
                />

                {frameAnnotations.length > 0 && (
                  <div className="absolute right-1 top-1 flex items-center gap-1 rounded bg-primary px-1.5 py-0.5 text-xs font-medium text-primary-foreground">
                    <span className="text-xs">💬</span>
                    {frameAnnotations.length}
                  </div>
                )}
              </div>

              <div className="border-t border-border bg-muted/50 px-2 py-1">
                <p className="text-xs font-medium text-foreground">Frame {index + 1}</p>
                <p className="text-xs text-muted-foreground">{frame.timestamp.toFixed(1)}s</p>
              </div>
            </button>
          )
        })}
      </div>
    </ScrollArea>
  )
}
