"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { VideoUpload } from "@/components/video-upload"
import { FrameTimeline } from "@/components/frame-timeline"
import { AnnotationCanvas } from "@/components/annotation-canvas"
import { ThreeDViewer } from "@/components/three-d-viewer"

export type CameraParams = {
  model: string
  aperture: string
  focalLength: string
  depthOfField: string
  fieldOfView: string
  filmPlaneDistance: {
    fromGround: string
    fromHorizon: string
  }
}

export type Frame = {
  id: string
  timestamp: number
  imageUrl: string
  depthData?: Float32Array
  width?: number
  height?: number
  cameraParams?: CameraParams
  sceneDescription?: string // Add scene description field
}

export type Annotation = {
  id: string
  frameId: string
  x: number
  y: number
  text: string
}

export default function MovieAnnotator() {
  const [frames, setFrames] = useState<Frame[]>([])
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [selectedFrame, setSelectedFrame] = useState<Frame | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [viewMode, setViewMode] = useState<"2d" | "3d">("2d")

  const handleReset = () => {
    if (
      frames.length > 0 &&
      !confirm(
        `Are you sure you want to start over?\n\nThis will delete:\n• ${frames.length} extracted frames\n• ${annotations.length} annotations\n\nThis action cannot be undone.`,
      )
    ) {
      return
    }
    setFrames([])
    setAnnotations([])
    setSelectedFrame(null)
    setViewMode("2d")
  }

  const handleVideoProcessed = (extractedFrames: Frame[]) => {
    setFrames(extractedFrames)
    if (extractedFrames.length > 0) {
      setSelectedFrame(extractedFrames[0])

      if (extractedFrames[0].sceneDescription) {
        const sceneAnnotation = {
          id: `annotation-scene-${Date.now()}`,
          frameId: extractedFrames[0].id,
          x: 5,
          y: 95,
          text: `Scene Analysis: ${extractedFrames[0].sceneDescription}`,
        }
        setAnnotations([sceneAnnotation])
      }
    }
  }

  const handleAddAnnotation = (annotation: Omit<Annotation, "id">) => {
    const newAnnotation = {
      ...annotation,
      id: `annotation-${Date.now()}-${Math.random()}`,
    }
    setAnnotations([...annotations, newAnnotation])

    const selectedFrameData = frames.find((f) => f.id === annotation.frameId)
    if (selectedFrameData?.depthData) {
      console.log("[v0] Annotation added - refining depth based on:", annotation.text)
    }
  }

  const handleEditAnnotation = (annotationId: string, newText: string) => {
    setAnnotations(annotations.map((a) => (a.id === annotationId ? { ...a, text: newText } : a)))
  }

  const handleDeleteAnnotation = (annotationId: string) => {
    setAnnotations(annotations.filter((a) => a.id !== annotationId))
  }

  const handleUpdateCameraParams = (frameId: string, params: CameraParams) => {
    setFrames(frames.map((f) => (f.id === frameId ? { ...f, cameraParams: params } : f)))
    if (selectedFrame?.id === frameId) {
      setSelectedFrame({ ...selectedFrame, cameraParams: params })
    }
  }

  const handleUpdateSceneDescription = (frameId: string, description: string) => {
    const frameToUpdate = frames.find((f) => f.id === frameId)
    if (!frameToUpdate || !frameToUpdate.depthData || !frameToUpdate.width || !frameToUpdate.height) return

    console.log("[v0] Regenerating depth map with updated scene description:", description)

    // Regenerate depth map based on new description
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d")!
    canvas.width = frameToUpdate.width
    canvas.height = frameToUpdate.height

    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      ctx.drawImage(img, 0, 0)
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)

      // Analyze scene type from updated description
      const sceneAnalysis = analyzeSceneFromDescription(description, imageData)

      // Generate new depth map
      const newDepthData = generateDepthMapFromDescription(imageData, sceneAnalysis, description)

      // Update frames
      setFrames(
        frames.map((f) => (f.id === frameId ? { ...f, sceneDescription: description, depthData: newDepthData } : f)),
      )

      if (selectedFrame?.id === frameId) {
        setSelectedFrame({ ...selectedFrame, sceneDescription: description, depthData: newDepthData })
      }
    }
    img.src = frameToUpdate.imageUrl
  }

  const analyzeSceneFromDescription = (description: string, imageData: ImageData) => {
    const descLower = description.toLowerCase()
    const { width, height, data } = imageData

    let avgBrightness = 0
    for (let i = 0; i < data.length; i += 4) {
      avgBrightness += (data[i] + data[i + 1] + data[i + 2]) / 3
    }
    avgBrightness = avgBrightness / (data.length / 4)

    const isBirdsEye = descLower.includes("bird") || descLower.includes("overhead") || descLower.includes("aerial")
    const isAerial = isBirdsEye || descLower.includes("elevated") || descLower.includes("high angle")
    const isCloseUp = descLower.includes("close") || descLower.includes("macro") || descLower.includes("shallow depth")

    let depthRange = 1.0
    if (descLower.includes("extreme height") || descLower.includes("skyscraper")) {
      depthRange = 3.5
    } else if (isBirdsEye) {
      depthRange = 3.0
    } else if (isAerial) {
      depthRange = 2.5
    } else if (isCloseUp) {
      depthRange = 0.6
    }

    const horizonLine = isBirdsEye ? 0.9 : isAerial ? 0.7 : 0.5

    return { isAerial, isBirdsEye, isCloseUp, depthRange, horizonLine, sceneDescription: description }
  }

  const generateDepthMapFromDescription = (
    imageData: ImageData,
    sceneAnalysis: ReturnType<typeof analyzeSceneFromDescription>,
    description: string,
  ): Float32Array => {
    const { width, height, data } = imageData
    const depthMap = new Float32Array(width * height)

    let depthMultiplier = sceneAnalysis.depthRange

    const descLower = description.toLowerCase()
    if (descLower.includes("extreme") || descLower.includes("dramatic")) {
      depthMultiplier *= 1.5
    } else if (descLower.includes("subtle") || descLower.includes("gentle")) {
      depthMultiplier *= 0.7
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]

        const brightness = (r * 0.299 + g * 0.587 + b * 0.114) / 255
        const normalizedY = y / height

        let verticalDepth: number
        if (sceneAnalysis.isBirdsEye || sceneAnalysis.isAerial) {
          verticalDepth = Math.pow(1 - normalizedY, 2)
        } else {
          verticalDepth = 1 - normalizedY
        }

        const distanceFromHorizon = Math.abs(normalizedY - sceneAnalysis.horizonLine)
        const horizonDepth = 1 - distanceFromHorizon

        let depth: number
        if (sceneAnalysis.isBirdsEye || sceneAnalysis.isAerial) {
          depth = verticalDepth * 0.6 + brightness * 0.2 + horizonDepth * 0.2
        } else if (sceneAnalysis.isCloseUp) {
          depth = brightness * 0.6 + verticalDepth * 0.4
        } else {
          depth = brightness * 0.4 + verticalDepth * 0.4 + horizonDepth * 0.2
        }

        depth = depth * depthMultiplier
        depth = Math.max(0, Math.min(1, depth))

        depthMap[y * width + x] = depth
      }
    }

    return depthMap
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background dark">
      <header className="flex-shrink-0 border-b border-border bg-card">
        <div className="container mx-auto px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="flex h-8 w-8 sm:h-10 sm:w-10 flex-shrink-0 items-center justify-center rounded-lg bg-primary">
                <span className="text-base sm:text-xl">🎬</span>
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-xl font-semibold text-foreground truncate">Movie Annotator</h1>
                <p className="text-xs sm:text-sm text-muted-foreground hidden sm:block">
                  Extract key frames and add annotations
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              {frames.length > 0 && (
                <>
                  <Button
                    variant={viewMode === "2d" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setViewMode("2d")}
                    className="h-8 px-2 sm:px-3"
                  >
                    <span className="text-base sm:mr-2">📐</span>
                    <span className="hidden sm:inline">2D</span>
                  </Button>
                  <Button
                    variant={viewMode === "3d" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setViewMode("3d")}
                    className="h-8 px-2 sm:px-3"
                  >
                    <span className="text-base sm:mr-2">📦</span>
                    <span className="hidden sm:inline">3D</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleReset}
                    className="h-8 px-2 sm:px-3 bg-destructive/10 hover:bg-destructive/20 text-destructive border-destructive/30"
                  >
                    <span className="text-base sm:mr-2">📤</span>
                    <span className="hidden sm:inline">New Video</span>
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="container mx-auto px-4 sm:px-6 py-4 sm:py-6 h-full">
          {frames.length === 0 ? (
            <div className="flex items-center justify-center h-full min-h-[400px]">
              <VideoUpload
                onVideoProcessed={handleVideoProcessed}
                isProcessing={isProcessing}
                setIsProcessing={setIsProcessing}
              />
            </div>
          ) : (
            <div className="space-y-4 max-w-7xl mx-auto h-full flex flex-col">
              {/* Canvas Area */}
              <Card className="flex-shrink-0 overflow-hidden">
                <div className="border-b border-border bg-muted/30 px-3 sm:px-4 py-2 sm:py-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="text-sm font-medium text-foreground truncate">
                        Frame {frames.findIndex((f) => f.id === selectedFrame?.id) + 1} of {frames.length}
                      </h2>
                      <p className="text-xs text-muted-foreground truncate">
                        {selectedFrame?.timestamp.toFixed(2)}s {viewMode === "3d" && "• 3D Space Inferred"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {annotations.filter((a) => a.frameId === selectedFrame?.id).length} annotations
                      </span>
                    </div>
                  </div>
                </div>
                <div className="p-3 sm:p-4 lg:p-6">
                  {selectedFrame && viewMode === "2d" && (
                    <AnnotationCanvas
                      frame={selectedFrame}
                      annotations={annotations.filter((a) => a.frameId === selectedFrame.id)}
                      onAddAnnotation={handleAddAnnotation}
                      onEditAnnotation={handleEditAnnotation}
                      onDeleteAnnotation={handleDeleteAnnotation}
                      onUpdateCameraParams={handleUpdateCameraParams}
                      onUpdateSceneDescription={handleUpdateSceneDescription}
                    />
                  )}
                  {selectedFrame && viewMode === "3d" && (
                    <ThreeDViewer
                      frame={selectedFrame}
                      annotations={annotations.filter((a) => a.frameId === selectedFrame.id)}
                      onUpdateCameraParams={handleUpdateCameraParams}
                    />
                  )}
                </div>
              </Card>

              {/* Timeline */}
              <Card className="flex-shrink-0">
                <div className="border-b border-border bg-muted/30 px-3 sm:px-4 py-2">
                  <h2 className="text-sm font-medium text-foreground">Frame Timeline</h2>
                </div>
                <div className="p-2 sm:p-3">
                  <FrameTimeline
                    frames={frames}
                    selectedFrame={selectedFrame}
                    onSelectFrame={setSelectedFrame}
                    annotations={annotations}
                  />
                </div>
              </Card>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
