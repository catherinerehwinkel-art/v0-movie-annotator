"use client"

import type React from "react"

import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { Frame, Annotation, CameraParams } from "@/app/page"

type AnnotationCanvasProps = {
  frame: Frame
  annotations: Annotation[]
  onAddAnnotation: (annotation: Omit<Annotation, "id">) => void
  onEditAnnotation: (annotationId: string, newText: string) => void
  onDeleteAnnotation: (annotationId: string) => void
  onUpdateCameraParams: (frameId: string, params: CameraParams) => void
  onUpdateSceneDescription?: (frameId: string, description: string) => void
}

export function AnnotationCanvas({
  frame,
  annotations,
  onAddAnnotation,
  onEditAnnotation,
  onDeleteAnnotation,
  onUpdateCameraParams,
  onUpdateSceneDescription,
}: AnnotationCanvasProps) {
  const [isAddingAnnotation, setIsAddingAnnotation] = useState(false)
  const [newAnnotationPos, setNewAnnotationPos] = useState<{ x: number; y: number } | null>(null)
  const [newAnnotationText, setNewAnnotationText] = useState("")
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState("")
  const [isEditingCamera, setIsEditingCamera] = useState(false)
  const [editedCameraParams, setEditedCameraParams] = useState<CameraParams>(
    frame.cameraParams || {
      model: "35mm",
      aperture: "f/4",
      focalLength: "35mm",
      depthOfField: "5-15m",
      fieldOfView: "63°",
      filmPlaneDistance: { fromGround: "1.5m", fromHorizon: "0m" },
    },
  )
  const [isEditingScene, setIsEditingScene] = useState(false)
  const [editedSceneDescription, setEditedSceneDescription] = useState(frame.sceneDescription || "")
  const containerRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || !imageRef.current || isEditingCamera || isEditingScene) return

    const rect = imageRef.current.getBoundingClientRect()

    // Check if click is within image bounds (not letterbox area)
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      return // Click was in letterbox area, ignore
    }

    const x = ((e.clientX - rect.left) / rect.width) * 100
    const y = ((e.clientY - rect.top) / rect.height) * 100

    setNewAnnotationPos({ x, y })
    setIsAddingAnnotation(true)
  }

  const handleSaveAnnotation = () => {
    if (!newAnnotationPos || !newAnnotationText.trim()) return

    onAddAnnotation({
      frameId: frame.id,
      x: newAnnotationPos.x,
      y: newAnnotationPos.y,
      text: newAnnotationText,
    })

    setNewAnnotationText("")
    setNewAnnotationPos(null)
    setIsAddingAnnotation(false)
  }

  const handleCancelAnnotation = () => {
    setNewAnnotationText("")
    setNewAnnotationPos(null)
    setIsAddingAnnotation(false)
  }

  const handleStartEdit = (annotation: Annotation) => {
    setEditingAnnotationId(annotation.id)
    setEditingText(annotation.text)
  }

  const handleSaveEdit = () => {
    if (editingAnnotationId && editingText.trim()) {
      onEditAnnotation(editingAnnotationId, editingText)
    }
    setEditingAnnotationId(null)
    setEditingText("")
  }

  const handleCancelEdit = () => {
    setEditingAnnotationId(null)
    setEditingText("")
  }

  const handleSaveCameraParams = () => {
    onUpdateCameraParams(frame.id, editedCameraParams)
    setIsEditingCamera(false)
  }

  const handleSaveSceneDescription = () => {
    if (onUpdateSceneDescription && editedSceneDescription.trim()) {
      onUpdateSceneDescription(frame.id, editedSceneDescription)
    }
    setIsEditingScene(false)
  }

  return (
    <div className="space-y-3 sm:space-y-4">
      {frame.sceneDescription && (
        <Card className="bg-muted/30 border-blue-500/30">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium flex items-center gap-2 text-blue-400">
                <span className="text-base">📄</span>
                Scene Analysis Prompt
              </CardTitle>
              {!isEditingScene && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditedSceneDescription(frame.sceneDescription || "")
                    setIsEditingScene(true)
                  }}
                >
                  <span className="text-sm mr-1">✏️</span>
                  Edit
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {isEditingScene ? (
              <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                <Textarea
                  value={editedSceneDescription}
                  onChange={(e) => setEditedSceneDescription(e.target.value)}
                  className="min-h-[100px] text-xs"
                  placeholder="Describe the scene to inform depth reconstruction..."
                />
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => setIsEditingScene(false)}>
                    Cancel
                  </Button>
                  <Button size="sm" onClick={handleSaveSceneDescription} disabled={!editedSceneDescription.trim()}>
                    <span className="text-sm mr-1">✓</span>
                    Save & Regenerate Depth
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-xs sm:text-sm text-foreground/80 leading-relaxed">{frame.sceneDescription}</p>
                <p className="text-xs sm:text-sm text-muted-foreground mt-2 italic">
                  This analysis informs the 3D depth reconstruction and spatial mapping. Edit to refine depth inference.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <p className="text-xs sm:text-sm text-muted-foreground">
          Click directly on the image below to add an annotation
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={(e) => {
            e.stopPropagation()
            setEditedCameraParams(frame.cameraParams || editedCameraParams)
            setIsEditingCamera(!isEditingCamera)
          }}
        >
          <span className="text-sm mr-1">📹</span>
          {isEditingCamera ? "Cancel Edit" : "Edit Camera"}
        </Button>
      </div>

      <div
        ref={containerRef}
        className="relative mx-auto max-w-full cursor-crosshair overflow-hidden rounded-lg border-2 border-border bg-black flex items-center justify-center aspect-video"
        onClick={handleCanvasClick}
      >
        <img
          ref={imageRef}
          src={frame.imageUrl || "/placeholder.svg"}
          alt="Frame"
          className="w-full h-full object-contain"
          draggable={false}
        />

        {!isEditingCamera ? (
          <>
            {/* Top letterbox - Camera model and focal length */}
            <div className="absolute top-2 sm:top-4 left-2 sm:left-4 rounded-lg bg-black/80 px-2 sm:px-3 py-1.5 sm:py-2 text-[10px] sm:text-xs text-amber-400 shadow-xl backdrop-blur-sm border border-amber-400/30 pointer-events-none">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="text-xs">📹</span>
                <div className="flex gap-1.5 sm:gap-3 flex-wrap">
                  <span className="font-semibold">{frame.cameraParams?.model || "N/A"}</span>
                  <span className="hidden sm:inline">•</span>
                  <span>{frame.cameraParams?.focalLength || "N/A"}</span>
                  <span className="hidden sm:inline">•</span>
                  <span>{frame.cameraParams?.aperture || "N/A"}</span>
                </div>
              </div>
            </div>

            {/* Top right - FoV */}
            <div className="absolute top-2 sm:top-4 right-2 sm:right-4 rounded-lg bg-black/80 px-2 sm:px-3 py-1.5 sm:py-2 text-[10px] sm:text-xs text-green-400 shadow-xl backdrop-blur-sm border border-green-400/30 pointer-events-none">
              <div className="font-semibold">FoV: {frame.cameraParams?.fieldOfView || "N/A"}</div>
            </div>

            {/* Bottom left - DoF */}
            <div className="absolute bottom-2 sm:bottom-4 left-2 sm:left-4 rounded-lg bg-black/80 px-2 sm:px-3 py-1.5 sm:py-2 text-[10px] sm:text-xs text-cyan-400 shadow-xl backdrop-blur-sm border border-cyan-400/30 pointer-events-none">
              <div className="flex flex-col gap-0.5 sm:gap-1">
                <div className="font-semibold">Depth of Field</div>
                <div className="text-white/80">{frame.cameraParams?.depthOfField || "N/A"}</div>
              </div>
            </div>

            {/* Bottom right - Film plane distance */}
            <div className="absolute bottom-2 sm:bottom-4 right-2 sm:right-4 rounded-lg bg-black/80 px-2 sm:px-3 py-1.5 sm:py-2 text-[10px] sm:text-xs text-purple-400 shadow-xl backdrop-blur-sm border border-purple-400/30 pointer-events-none">
              <div className="flex flex-col gap-0.5 sm:gap-1">
                <div className="font-semibold">Film Plane</div>
                <div className="text-white/80">Ground: {frame.cameraParams?.filmPlaneDistance.fromGround || "N/A"}</div>
                <div className="text-white/80">
                  Horizon: {frame.cameraParams?.filmPlaneDistance.fromHorizon || "N/A"}
                </div>
              </div>
            </div>
          </>
        ) : (
          <div
            className="absolute top-2 sm:top-4 left-2 sm:left-4 right-2 sm:right-4 rounded-lg bg-black/90 p-3 sm:p-4 shadow-xl backdrop-blur-sm border border-amber-400/50 pointer-events-auto max-h-[calc(100%-1rem)] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2 sm:mb-3">
              <div className="flex items-center gap-2 text-amber-400">
                <span className="text-base">📹</span>
                <span className="font-semibold text-xs sm:text-sm">Edit Camera Parameters</span>
              </div>
              <Button size="sm" onClick={handleSaveCameraParams} className="text-xs">
                <span className="mr-1">✓</span>
                Save
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">
              <div className="space-y-1">
                <Label className="text-xs text-white/80">Model</Label>
                <Input
                  value={editedCameraParams.model}
                  onChange={(e) => setEditedCameraParams({ ...editedCameraParams, model: e.target.value })}
                  className="h-7 text-xs bg-black/50 border-white/20 text-white"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-white/80">Aperture</Label>
                <Input
                  value={editedCameraParams.aperture}
                  onChange={(e) => setEditedCameraParams({ ...editedCameraParams, aperture: e.target.value })}
                  className="h-7 text-xs bg-black/50 border-white/20 text-white"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-white/80">Focal Length</Label>
                <Input
                  value={editedCameraParams.focalLength}
                  onChange={(e) => setEditedCameraParams({ ...editedCameraParams, focalLength: e.target.value })}
                  className="h-7 text-xs bg-black/50 border-white/20 text-white"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-white/80">Depth of Field</Label>
                <Input
                  value={editedCameraParams.depthOfField}
                  onChange={(e) => setEditedCameraParams({ ...editedCameraParams, depthOfField: e.target.value })}
                  className="h-7 text-xs bg-black/50 border-white/20 text-white"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-white/80">Field of View</Label>
                <Input
                  value={editedCameraParams.fieldOfView}
                  onChange={(e) => setEditedCameraParams({ ...editedCameraParams, fieldOfView: e.target.value })}
                  className="h-7 text-xs bg-black/50 border-white/20 text-white"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-white/80">Ground Height</Label>
                <Input
                  value={editedCameraParams.filmPlaneDistance.fromGround}
                  onChange={(e) =>
                    setEditedCameraParams({
                      ...editedCameraParams,
                      filmPlaneDistance: { ...editedCameraParams.filmPlaneDistance, fromGround: e.target.value },
                    })
                  }
                  className="h-7 text-xs bg-black/50 border-white/20 text-white"
                />
              </div>
            </div>
          </div>
        )}

        {/* Existing annotations */}
        {annotations.map((annotation) => (
          <Popover key={annotation.id}>
            <PopoverTrigger asChild>
              <button
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary p-2 shadow-lg ring-2 ring-background transition-transform hover:scale-110"
                style={{
                  left: `calc(50% + (${annotation.x}% - 50%) * var(--image-width-ratio, 1))`,
                  top: `calc(50% + (${annotation.y}% - 50%) * var(--image-height-ratio, 1))`,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <span className="text-base">💬</span>
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-80" onClick={(e) => e.stopPropagation()}>
              <div className="space-y-3">
                {editingAnnotationId === annotation.id ? (
                  <>
                    <Textarea
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      className="min-h-[60px]"
                      autoFocus
                    />
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={handleCancelEdit}>
                        Cancel
                      </Button>
                      <Button size="sm" onClick={handleSaveEdit}>
                        Save
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm text-foreground">{annotation.text}</p>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 flex-shrink-0"
                          onClick={() => handleStartEdit(annotation)}
                        >
                          <span className="text-sm">✏️</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 flex-shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => onDeleteAnnotation(annotation.id)}
                        >
                          <span className="text-base">🗑️</span>
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </PopoverContent>
          </Popover>
        ))}

        {/* New annotation marker */}
        {newAnnotationPos && (
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{
              left: `calc(50% + (${newAnnotationPos.x}% - 50%) * var(--image-width-ratio, 1))`,
              top: `calc(50% + (${newAnnotationPos.y}% - 50%) * var(--image-height-ratio, 1))`,
            }}
          >
            <div className="rounded-full bg-primary p-2 shadow-lg ring-2 ring-background animate-pulse">
              <span className="text-base">💬</span>
            </div>
          </div>
        )}
      </div>

      {/* New annotation form */}
      {isAddingAnnotation && newAnnotationPos && (
        <div className="mx-auto max-w-md rounded-lg border border-border bg-card p-4 shadow-lg">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Add Annotation</h3>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handleCancelAnnotation}>
              <span className="text-base">✕</span>
            </Button>
          </div>
          <Textarea
            placeholder="Enter your annotation..."
            value={newAnnotationText}
            onChange={(e) => setNewAnnotationText(e.target.value)}
            className="mb-3 min-h-[80px] resize-none"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={handleCancelAnnotation}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveAnnotation} disabled={!newAnnotationText.trim()}>
              Save Annotation
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
