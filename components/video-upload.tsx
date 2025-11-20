"use client"

import type React from "react"

import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import type { Frame, CameraParams } from "@/app/page"

type VideoUploadProps = {
  onVideoProcessed: (frames: Frame[]) => void
  isProcessing: boolean
  setIsProcessing: (processing: boolean) => void
}

const analyzeAnnotationDepthCues = (text: string): { depthModifier: number; category: string } => {
  const lowerText = text.toLowerCase()

  // Distance/height indicators
  if (lowerText.includes("skyscraper") || lowerText.includes("tallest") || lowerText.includes("tower")) {
    console.log("[v0] Annotation added - refining depth based on:", "skyscraper")
    return { depthModifier: 3.5, category: "extreme-height" }
  }
  if (lowerText.includes("aerial") || lowerText.includes("bird") || lowerText.includes("overhead")) {
    console.log("[v0] Annotation added - refining depth based on:", "aerial")
    return { depthModifier: 3.0, category: "aerial" }
  }
  if (lowerText.includes("flying") || lowerText.includes("hover") || lowerText.includes("suspended")) {
    console.log("[v0] Annotation added - refining depth based on:", "flying object")
    return { depthModifier: 2.5, category: "mid-air" }
  }
  if (lowerText.includes("close") || lowerText.includes("macro") || lowerText.includes("detail")) {
    console.log("[v0] Annotation added - refining depth based on:", "close-up")
    return { depthModifier: 0.5, category: "close-up" }
  }
  if (lowerText.includes("distant") || lowerText.includes("far") || lowerText.includes("horizon")) {
    console.log("[v0] Annotation added - refining depth based on:", "distant")
    return { depthModifier: 2.0, category: "distant" }
  }
  if (lowerText.includes("facade") || lowerText.includes("wall") || lowerText.includes("surface")) {
    console.log("[v0] Annotation added - refining depth based on:", "flat surface")
    return { depthModifier: 1.8, category: "facade" }
  }
  if (lowerText.includes("street") || lowerText.includes("ground") || lowerText.includes("floor")) {
    console.log("[v0] Annotation added - refining depth based on:", "ground level")
    return { depthModifier: 2.8, category: "ground" }
  }

  return { depthModifier: 1.0, category: "standard" }
}

export function VideoUpload({ onVideoProcessed, isProcessing, setIsProcessing }: VideoUploadProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [processingStatus, setProcessingStatus] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)

  const calculateFrameDifference = (imageData1: ImageData, imageData2: ImageData): number => {
    const data1 = imageData1.data
    const data2 = imageData2.data
    let totalDiff = 0

    for (let i = 0; i < data1.length; i += 4) {
      const rDiff = Math.abs(data1[i] - data2[i])
      const gDiff = Math.abs(data1[i + 1] - data2[i + 1])
      const bDiff = Math.abs(data1[i + 2] - data2[i + 2])
      totalDiff += (rDiff + gDiff + bDiff) / 3
    }

    return totalDiff / (data1.length / 4)
  }

  const analyzeSceneType = (
    imageData: ImageData,
  ): {
    isAerial: boolean
    isBirdsEye: boolean
    isCloseUp: boolean
    depthRange: number
    horizonLine: number
    sceneDescription: string
  } => {
    const { width, height, data } = imageData

    let topThirdComplexity = 0
    let middleThirdComplexity = 0
    let bottomThirdComplexity = 0
    let horizontalEdges = 0
    let verticalEdges = 0
    let avgBrightness = 0

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width - 1; x++) {
        const i = (y * width + x) * 4
        const iNext = (y * width + (x + 1)) * 4

        avgBrightness += (data[i] + data[i + 1] + data[i + 2]) / 3

        const edgeStrength = Math.abs(data[i] - data[iNext])

        if (y < height / 3) topThirdComplexity += edgeStrength
        else if (y < (2 * height) / 3) middleThirdComplexity += edgeStrength
        else bottomThirdComplexity += edgeStrength
      }
    }

    avgBrightness = avgBrightness / (width * height)

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = (y * width + x) * 4
        const top = data[((y - 1) * width + x) * 4]
        const bottom = data[((y + 1) * width + x) * 4]
        const left = data[(y * width + (x - 1)) * 4]
        const right = data[(y * width + (x + 1)) * 4]

        horizontalEdges += Math.abs(top - bottom)
        verticalEdges += Math.abs(left - right)
      }
    }

    const isBirdsEye = bottomThirdComplexity > topThirdComplexity * 1.5 && horizontalEdges > verticalEdges * 1.2

    const totalComplexity = topThirdComplexity + middleThirdComplexity + bottomThirdComplexity
    const isAerial = isBirdsEye || totalComplexity / (width * height) > 20

    const isCloseUp = middleThirdComplexity > (topThirdComplexity + bottomThirdComplexity) * 1.8

    let depthRange = 1.0
    let sceneDescription = ""

    if (isBirdsEye) {
      depthRange = 3.5
      sceneDescription = `Bird's-eye view from extreme height. Likely aerial shot looking down at ${avgBrightness > 150 ? "bright, sunlit" : "shadowed"} urban or landscape terrain. Depth range: 50-500m with dramatic perspective compression.`
    } else if (isAerial) {
      depthRange = 2.5
      sceneDescription = `Elevated aerial perspective. Camera positioned above subject matter with ${avgBrightness > 150 ? "high key" : "low key"} lighting. Moderate depth range: 20-200m.`
    } else if (isCloseUp) {
      depthRange = 0.6
      sceneDescription = `Close-up or macro shot. Shallow depth of field with focal point in center frame. Subject ${avgBrightness > 150 ? "well-lit" : "moody lighting"}. Depth range: 0.5-3m.`
    } else {
      sceneDescription = `Standard perspective shot. ${avgBrightness > 150 ? "Bright" : "Dim"} ambient lighting. Moderate depth range: 3-20m with conventional framing.`
    }

    const horizonLine = isBirdsEye ? 0.9 : isAerial ? 0.7 : 0.5

    console.log("[v0] Scene analysis:", { isBirdsEye, isAerial, isCloseUp, depthRange, horizonLine, sceneDescription })

    return { isAerial, isBirdsEye, isCloseUp, depthRange, horizonLine, sceneDescription }
  }

  const generateDepthMap = (
    imageData: ImageData,
    sceneAnalysis: ReturnType<typeof analyzeSceneType>,
    sceneDescription: string,
  ): Float32Array => {
    const { width, height, data } = imageData

    let depthMultiplier = sceneAnalysis.depthRange

    const descLower = sceneDescription.toLowerCase()
    if (
      descLower.includes("extreme height") ||
      descLower.includes("bird") ||
      descLower.includes("skyscraper") ||
      descLower.includes("aerial")
    ) {
      depthMultiplier *= 1.8 // More dramatic depth for aerial/tall views
      console.log("[v0] Depth enhanced by scene description: aerial/extreme height detected")
    } else if (descLower.includes("flying") || descLower.includes("hover")) {
      depthMultiplier *= 1.5
      console.log("[v0] Depth enhanced by scene description: flying objects detected")
    } else if (descLower.includes("close") || descLower.includes("macro")) {
      depthMultiplier *= 0.7 // Shallow depth for close-ups
      console.log("[v0] Depth reduced by scene description: close-up detected")
    } else if (descLower.includes("dramatic") || descLower.includes("perspective")) {
      depthMultiplier *= 1.3
      console.log("[v0] Depth enhanced by scene description: dramatic perspective")
    }

    const depthMap = new Float32Array(width * height)

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]

        const brightness = (r * 0.299 + g * 0.587 + b * 0.114) / 255

        const max = Math.max(r, g, b) / 255
        const min = Math.min(r, g, b) / 255
        const saturation = max === 0 ? 0 : (max - min) / max

        const normalizedY = y / height
        let verticalDepth: number

        if (sceneAnalysis.isBirdsEye || sceneAnalysis.isAerial) {
          verticalDepth = Math.pow(1 - normalizedY, 2.5)
        } else {
          verticalDepth = 1 - normalizedY
        }

        let edgeStrength = 0
        if (x > 0 && x < width - 1 && y > 0 && y < height - 1) {
          const left = data[(y * width + (x - 1)) * 4]
          const right = data[(y * width + (x + 1)) * 4]
          const top = data[((y - 1) * width + x) * 4]
          const bottom = data[((y + 1) * width + x) * 4]
          edgeStrength = Math.abs(left - right) + Math.abs(top - bottom)
          edgeStrength = Math.min(edgeStrength / 255, 1)
        }

        const distanceFromHorizon = Math.abs(normalizedY - sceneAnalysis.horizonLine)
        const horizonDepth = 1 - distanceFromHorizon

        let depth: number
        if (sceneAnalysis.isBirdsEye || sceneAnalysis.isAerial) {
          depth =
            verticalDepth * 0.65 +
            brightness * 0.12 +
            horizonDepth * 0.13 +
            (1 - saturation) * 0.05 +
            edgeStrength * 0.05
        } else if (sceneAnalysis.isCloseUp) {
          depth = brightness * 0.5 + edgeStrength * 0.25 + saturation * 0.15 + verticalDepth * 0.1
        } else {
          depth = brightness * 0.4 + saturation * 0.2 + verticalDepth * 0.25 + edgeStrength * 0.15
        }

        depth = depth * depthMultiplier
        depth = Math.max(0, Math.min(1, depth))

        depthMap[y * width + x] = depth
      }
    }

    return depthMap
  }

  const inferCameraParams = (imageData: ImageData, width: number, height: number): CameraParams => {
    const data = imageData.data
    const sceneAnalysis = analyzeSceneType(imageData)

    let totalBrightness = 0
    let avgSaturation = 0

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]

      const brightness = r * 0.299 + g * 0.587 + b * 0.114
      totalBrightness += brightness

      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      avgSaturation += max === 0 ? 0 : (max - min) / max
    }

    const avgBrightness = totalBrightness / (data.length / 4)
    avgSaturation = avgSaturation / (data.length / 4)

    const aspectRatio = width / height

    let model = "35mm"
    if (sceneAnalysis.isBirdsEye) {
      model = "IMAX"
    } else if (Math.abs(aspectRatio - 2.39) < 0.05) {
      model = "35mm Anamorphic"
    } else if (Math.abs(aspectRatio - 1.33) < 0.05) {
      model = "S16mm"
    }

    const aperture = sceneAnalysis.isAerial
      ? "f/8"
      : avgBrightness > 180
        ? "f/2.8"
        : avgBrightness > 120
          ? "f/4"
          : "f/5.6"

    let focalLength = "35mm"
    if (sceneAnalysis.isBirdsEye || sceneAnalysis.isAerial) {
      focalLength = "24mm"
    } else if (sceneAnalysis.isCloseUp) {
      focalLength = "85mm"
    } else if (aspectRatio > 2) {
      focalLength = "50mm"
    }

    const depthOfField = sceneAnalysis.isAerial ? "50-500m" : sceneAnalysis.isCloseUp ? "0.5-2m" : "5-15m"

    const fovMap: Record<string, string> = {
      "24mm": "84°",
      "28mm": "75°",
      "35mm": "63°",
      "50mm": "47°",
      "85mm": "29°",
    }
    const fieldOfView = fovMap[focalLength] || "50°"

    let filmPlaneDistance: { fromGround: string; fromHorizon: string }
    if (sceneAnalysis.isBirdsEye) {
      filmPlaneDistance = {
        fromGround: "100-300m",
        fromHorizon: "-200m",
      }
    } else if (sceneAnalysis.isAerial) {
      filmPlaneDistance = {
        fromGround: "50-150m",
        fromHorizon: "-100m",
      }
    } else {
      filmPlaneDistance = {
        fromGround: "1.5m",
        fromHorizon: "0m",
      }
    }

    console.log("[v0] Inferred camera params:", { model, focalLength, aperture, depthOfField, filmPlaneDistance })

    return {
      model,
      aperture,
      focalLength,
      depthOfField,
      fieldOfView,
      filmPlaneDistance,
    }
  }

  const handleFile = async (file: File) => {
    if (!file.type.startsWith("video/")) {
      alert("Please upload a video file")
      return
    }

    setIsProcessing(true)
    setProcessingStatus("Loading video...")

    const video = document.createElement("video")
    const videoUrl = URL.createObjectURL(file)
    video.src = videoUrl
    video.preload = "auto"
    video.muted = true
    video.crossOrigin = "anonymous"

    const loadVideo = (): Promise<boolean> => {
      return new Promise((resolve) => {
        const timeout = setTimeout(() => {
          console.log("[v0] Video loading timeout")
          resolve(false)
        }, 10000)

        const onLoadedData = () => {
          clearTimeout(timeout)
          video.removeEventListener("loadeddata", onLoadedData)
          video.removeEventListener("error", onError)
          console.log(`[v0] Video loaded: ${video.duration}s, ${video.videoWidth}x${video.videoHeight}`)
          resolve(true)
        }

        const onError = (e: Event) => {
          clearTimeout(timeout)
          video.removeEventListener("loadeddata", onLoadedData)
          video.removeEventListener("error", onError)
          console.log("[v0] Video loading error:", e)
          resolve(false)
        }

        video.addEventListener("loadeddata", onLoadedData)
        video.addEventListener("error", onError)
      })
    }

    const videoLoaded = await loadVideo()

    if (!videoLoaded) {
      setIsProcessing(false)
      setProcessingStatus("")
      alert("Error loading video file. Please try a different video.")
      URL.revokeObjectURL(videoUrl)
      return
    }

    const duration = video.duration
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!

    const extractFrames = async () => {
      const frames: Frame[] = []
      const sampleRate = 0.5
      const totalSamples = Math.floor(duration / sampleRate)

      const sceneChangeThreshold = 30

      canvas.width = video.videoWidth
      canvas.height = video.videoHeight

      let previousImageData: ImageData | null = null
      let frameCount = 0
      let consecutiveFailures = 0

      const seekToTime = (time: number): Promise<boolean> => {
        return new Promise((resolve) => {
          let hasResolved = false
          const timeout = setTimeout(() => {
            if (!hasResolved) {
              hasResolved = true
              resolve(false)
            }
          }, 2000)

          const onSeeked = () => {
            if (!hasResolved) {
              hasResolved = true
              clearTimeout(timeout)
              video.removeEventListener("seeked", onSeeked)
              video.removeEventListener("error", onError)
              resolve(true)
            }
          }

          const onError = () => {
            if (!hasResolved) {
              hasResolved = true
              clearTimeout(timeout)
              video.removeEventListener("seeked", onSeeked)
              video.removeEventListener("error", onError)
              resolve(false)
            }
          }

          video.addEventListener("seeked", onSeeked, { once: true })
          video.addEventListener("error", onError, { once: true })
          video.currentTime = time
        })
      }

      const success = await seekToTime(0)
      if (success) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        previousImageData = ctx.getImageData(0, 0, canvas.width, canvas.height)

        const sceneAnalysis = analyzeSceneType(previousImageData)
        const imageUrl = canvas.toDataURL("image/jpeg", 0.8)
        const depthData = generateDepthMap(previousImageData, sceneAnalysis, sceneAnalysis.sceneDescription)
        const cameraParams = inferCameraParams(previousImageData, canvas.width, canvas.height)

        frames.push({
          id: `frame-${frameCount}`,
          timestamp: 0,
          imageUrl,
          depthData,
          width: canvas.width,
          height: canvas.height,
          cameraParams,
          sceneDescription: sceneAnalysis.sceneDescription,
        })
        frameCount++
        console.log("[v0] Frame 0: Scene-aware depth map generated")
      }

      for (let i = 1; i < totalSamples; i++) {
        if (consecutiveFailures >= 5) {
          console.log("[v0] Too many consecutive seek failures, stopping early")
          break
        }

        const timestamp = i * sampleRate
        setProcessingStatus(`Analyzing frame ${i}/${totalSamples} (${frames.length} cuts detected)...`)

        const success = await seekToTime(timestamp)

        if (!success) {
          consecutiveFailures++
          continue
        }

        consecutiveFailures = 0

        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        const currentImageData = ctx.getImageData(0, 0, canvas.width, canvas.height)

        if (previousImageData) {
          const diff = calculateFrameDifference(previousImageData, currentImageData)

          if (diff > sceneChangeThreshold) {
            const sceneAnalysis = analyzeSceneType(currentImageData)
            const imageUrl = canvas.toDataURL("image/jpeg", 0.8)
            const depthData = generateDepthMap(currentImageData, sceneAnalysis, sceneAnalysis.sceneDescription)
            const cameraParams = inferCameraParams(currentImageData, canvas.width, canvas.height)

            frames.push({
              id: `frame-${frameCount}`,
              timestamp,
              imageUrl,
              depthData,
              width: canvas.width,
              height: canvas.height,
              cameraParams,
              sceneDescription: sceneAnalysis.sceneDescription,
            })
            console.log(`[v0] Frame ${frameCount}: Scene change detected`)
            frameCount++
          }
        }

        previousImageData = currentImageData

        if (i % 10 === 0) {
          await new Promise((resolve) => setTimeout(resolve, 0))
        }
      }

      URL.revokeObjectURL(videoUrl)
      setIsProcessing(false)
      setProcessingStatus("")

      if (frames.length > 0) {
        console.log(`[v0] Extraction complete: ${frames.length} scenes with enhanced depth analysis`)
        onVideoProcessed(frames)
      } else {
        alert("No scene changes detected in video")
      }
    }

    extractFrames()
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)

    const file = e.dataTransfer.files[0]
    if (file) {
      handleFile(file)
    }
  }

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      handleFile(file)
    }
  }

  return (
    <Card className="w-full max-w-2xl">
      <CardContent className="pt-6">
        <div
          className={`relative flex min-h-[400px] flex-col items-center justify-center rounded-lg border-2 border-dashed transition-colors ${
            isDragging ? "border-primary bg-primary/5" : "border-border bg-muted/30"
          }`}
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          {isProcessing ? (
            <div className="flex flex-col items-center gap-4">
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
              <div className="text-center">
                <p className="text-sm font-medium text-foreground">Processing video...</p>
                <p className="text-xs text-muted-foreground">{processingStatus || "Detecting scene changes"}</p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                <span className="text-3xl">🎬</span>
              </div>

              <div className="mt-6 text-center">
                <h3 className="text-lg font-semibold text-foreground">Upload Video</h3>
                <p className="mt-2 text-sm text-muted-foreground">Drag and drop your video file here</p>
              </div>

              <div className="mt-6 flex items-center gap-2">
                <div className="h-px w-16 bg-border" />
                <span className="text-xs text-muted-foreground">or</span>
                <div className="h-px w-16 bg-border" />
              </div>

              <Button className="mt-4" onClick={() => fileInputRef.current?.click()}>
                <span className="mr-2 text-base">📤</span>
                Browse Files
              </Button>

              <input ref={fileInputRef} type="file" accept="video/*" className="hidden" onChange={handleFileInput} />

              <p className="mt-4 text-xs text-muted-foreground">Supported formats: MP4, WebM, MOV</p>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
