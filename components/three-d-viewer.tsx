"use client"

import { useMemo, useState } from "react"
import { Canvas, useLoader } from "@react-three/fiber"
import { OrbitControls, PerspectiveCamera, Html, Text } from "@react-three/drei"
import * as THREE from "three"
import type { Frame, Annotation, CameraParams } from "@/app/page"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Slider } from "@/components/ui/slider"

type ThreeDViewerProps = {
  frame: Frame
  annotations: Annotation[]
  onUpdateCameraParams: (frameId: string, params: CameraParams) => void
}

function detectBirdsEyeView(
  cameraParams?: CameraParams,
  sceneDescription?: string,
  annotations?: Annotation[],
): boolean {
  // Check camera model
  if (cameraParams?.model === "IMAX") return true

  // Check scene description
  if (sceneDescription) {
    const desc = sceneDescription.toLowerCase()
    if (
      desc.includes("bird") ||
      desc.includes("aerial") ||
      desc.includes("overhead") ||
      desc.includes("looking down") ||
      desc.includes("from above") ||
      desc.includes("birdseye")
    ) {
      return true
    }
  }

  // Check annotations for bird's-eye keywords
  if (annotations) {
    for (const ann of annotations) {
      const text = ann.text.toLowerCase()
      if (
        text.includes("bird") ||
        text.includes("aerial") ||
        text.includes("overhead") ||
        text.includes("looking down") ||
        text.includes("from above") ||
        text.includes("birdseye") ||
        text.includes("top down")
      ) {
        return true
      }
    }
  }

  // Check film plane distance (high altitude camera)
  if (cameraParams?.filmPlaneDistance.fromGround) {
    const match = cameraParams.filmPlaneDistance.fromGround.match(/(\d+)/)
    if (match && Number.parseInt(match[1]) > 50) {
      return true
    }
  }

  return false
}

function getFrustumDimensionsAtZ(z: number, cameraZ: number, fov: number) {
  const fovRadians = (fov * Math.PI) / 180
  const distanceFromCamera = cameraZ - z
  const height = 2 * Math.tan(fovRadians / 2) * distanceFromCamera
  const width = height * (16 / 9)
  return { width, height }
}

function FilmFrameOverlay({
  frame,
  opacity,
  cameraParams,
  isBirdsEye,
}: {
  frame: Frame
  opacity: number
  cameraParams?: CameraParams
  isBirdsEye: boolean
}) {
  const texture = useLoader(THREE.TextureLoader, frame.imageUrl)
  const cameraZ = 20
  const fov = cameraParams?.fieldOfView ? Number.parseFloat(cameraParams.fieldOfView.replace("°", "")) : 63

  const imagePlaneZ = 0
  let focalPlane = -10

  if (cameraParams?.depthOfField) {
    const match = cameraParams.depthOfField.match(/(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)/)
    if (match) {
      const nearDist = Number.parseFloat(match[1])
      const farDist = Number.parseFloat(match[2])
      const dofNear = imagePlaneZ - nearDist
      const dofFar = imagePlaneZ - farDist
      focalPlane = (dofNear + dofFar) / 2
    }
  }

  const { width, height } = getFrustumDimensionsAtZ(focalPlane, cameraZ, fov)

  return (
    <group>
      <mesh position={[0, 0, focalPlane]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} opacity={opacity} transparent side={THREE.DoubleSide} />
      </mesh>
      <Text
        position={[0, height / 2 + 1.5, focalPlane]}
        fontSize={0.5}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        FILM FRAME OVERLAY
      </Text>
    </group>
  )
}

function CameraFrustum({
  fov = 63,
  cameraParams,
  annotations,
  sceneDescription,
}: {
  fov?: number
  cameraParams?: CameraParams
  annotations?: Annotation[]
  sceneDescription?: string
}) {
  const cameraZ = 20
  const imagePlaneZ = 0

  const fovRadians = (fov * Math.PI) / 180

  let dofNear = -5
  let dofFar = -15
  let focalPlane = -10

  if (cameraParams?.depthOfField) {
    const match = cameraParams.depthOfField.match(/(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)/)
    if (match) {
      const nearDist = Number.parseFloat(match[1])
      const farDist = Number.parseFloat(match[2])
      dofNear = imagePlaneZ - nearDist
      dofFar = imagePlaneZ - farDist
      focalPlane = (dofNear + dofFar) / 2
    }
  }

  const groundZ = dofFar // ground plane coincides with DoF Far for proper depth representation

  const cameraPosition: [number, number, number] = [0, 0, cameraZ]

  const imagePlaneSize = getFrustumDimensionsAtZ(imagePlaneZ, cameraZ, fov)
  const dofNearSize = getFrustumDimensionsAtZ(dofNear, cameraZ, fov)
  const focalPlaneSize = getFrustumDimensionsAtZ(focalPlane, cameraZ, fov)
  const dofFarSize = getFrustumDimensionsAtZ(dofFar, cameraZ, fov)
  const groundSize = getFrustumDimensionsAtZ(groundZ, cameraZ, fov)

  return (
    <>
      <group position={cameraPosition}>
        {/* Camera body */}
        <mesh>
          <boxGeometry args={[1.5, 1, 1]} />
          <meshStandardMaterial color="#fbbf24" />
        </mesh>
        {/* Lens */}
        <mesh position={[0, 0, -0.8]}>
          <cylinderGeometry args={[0.3, 0.3, 0.5]} />
          <meshStandardMaterial color="#f59e0b" />
        </mesh>

        <Text position={[0, 1.5, 0]} fontSize={0.5} color="#fbbf24" anchorX="center" anchorY="middle">
          CAMERA
        </Text>

        {/* Frustum lines to furthest plane */}
        <lineSegments>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={8}
              array={
                new Float32Array([
                  0,
                  0,
                  0,
                  -imagePlaneSize.width / 2,
                  imagePlaneSize.height / 2,
                  -cameraZ,
                  0,
                  0,
                  0,
                  imagePlaneSize.width / 2,
                  imagePlaneSize.height / 2,
                  -cameraZ,
                  0,
                  0,
                  0,
                  -imagePlaneSize.width / 2,
                  -imagePlaneSize.height / 2,
                  -cameraZ,
                  0,
                  0,
                  0,
                  imagePlaneSize.width / 2,
                  -imagePlaneSize.height / 2,
                  -cameraZ,
                ])
              }
              itemSize={3}
            />
          </bufferGeometry>
          <lineBasicMaterial color="#fbbf24" opacity={0.8} transparent linewidth={2} />
        </lineSegments>
      </group>

      <group>
        {/* Image Plane at z=0 */}
        <group position={[0, 0, imagePlaneZ]}>
          <mesh>
            <planeGeometry args={[imagePlaneSize.width, imagePlaneSize.height]} />
            <meshBasicMaterial color="#fbbf24" opacity={0.2} transparent side={THREE.DoubleSide} />
          </mesh>
          <lineSegments>
            <bufferGeometry>
              <bufferAttribute
                attach="attributes-position"
                count={8}
                array={
                  new Float32Array([
                    -imagePlaneSize.width / 2,
                    imagePlaneSize.height / 2,
                    0,
                    imagePlaneSize.width / 2,
                    imagePlaneSize.height / 2,
                    0,
                    imagePlaneSize.width / 2,
                    imagePlaneSize.height / 2,
                    0,
                    imagePlaneSize.width / 2,
                    -imagePlaneSize.height / 2,
                    0,
                    imagePlaneSize.width / 2,
                    -imagePlaneSize.height / 2,
                    0,
                    -imagePlaneSize.width / 2,
                    -imagePlaneSize.height / 2,
                    0,
                    -imagePlaneSize.width / 2,
                    -imagePlaneSize.height / 2,
                    0,
                    -imagePlaneSize.width / 2,
                    imagePlaneSize.height / 2,
                    0,
                  ])
                }
                itemSize={3}
              />
            </bufferGeometry>
            <lineBasicMaterial color="#fbbf24" opacity={0.9} transparent linewidth={2} />
          </lineSegments>
          <Text
            position={[0, imagePlaneSize.height / 2 + 1, 0]}
            fontSize={0.6}
            color="#fbbf24"
            anchorX="center"
            anchorY="middle"
          >
            IMAGE PLANE (z=0)
          </Text>
        </group>

        {/* DoF Near Boundary */}
        <group position={[0, 0, dofNear]}>
          <mesh>
            <planeGeometry args={[dofNearSize.width, dofNearSize.height]} />
            <meshBasicMaterial color="#06b6d4" opacity={0.1} transparent side={THREE.DoubleSide} />
          </mesh>
          <lineSegments>
            <bufferGeometry>
              <bufferAttribute
                attach="attributes-position"
                count={8}
                array={
                  new Float32Array([
                    -dofNearSize.width / 2,
                    dofNearSize.height / 2,
                    0,
                    dofNearSize.width / 2,
                    dofNearSize.height / 2,
                    0,
                    dofNearSize.width / 2,
                    dofNearSize.height / 2,
                    0,
                    dofNearSize.width / 2,
                    -dofNearSize.height / 2,
                    0,
                    dofNearSize.width / 2,
                    -dofNearSize.height / 2,
                    0,
                    -dofNearSize.width / 2,
                    -dofNearSize.height / 2,
                    0,
                    -dofNearSize.width / 2,
                    -dofNearSize.height / 2,
                    0,
                    -dofNearSize.width / 2,
                    dofNearSize.height / 2,
                    0,
                  ])
                }
                itemSize={3}
              />
            </bufferGeometry>
            <lineBasicMaterial color="#06b6d4" opacity={0.7} transparent linewidth={2} />
          </lineSegments>
          <Text
            position={[0, dofNearSize.height / 2 + 1, 0]}
            fontSize={0.6}
            color="#06b6d4"
            anchorX="center"
            anchorY="middle"
          >
            DOF NEAR
          </Text>
        </group>

        {/* Focal Plane - CENTER of DoF range */}
        <group position={[0, 0, focalPlane]}>
          <mesh>
            <planeGeometry args={[focalPlaneSize.width, focalPlaneSize.height]} />
            <meshBasicMaterial color="#22c55e" opacity={0.15} transparent side={THREE.DoubleSide} />
          </mesh>
          <lineSegments>
            <bufferGeometry>
              <bufferAttribute
                attach="attributes-position"
                count={8}
                array={
                  new Float32Array([
                    -focalPlaneSize.width / 2,
                    focalPlaneSize.height / 2,
                    0,
                    focalPlaneSize.width / 2,
                    focalPlaneSize.height / 2,
                    0,
                    focalPlaneSize.width / 2,
                    focalPlaneSize.height / 2,
                    0,
                    focalPlaneSize.width / 2,
                    -focalPlaneSize.height / 2,
                    0,
                    focalPlaneSize.width / 2,
                    -focalPlaneSize.height / 2,
                    0,
                    -focalPlaneSize.width / 2,
                    -focalPlaneSize.height / 2,
                    0,
                    -focalPlaneSize.width / 2,
                    -focalPlaneSize.height / 2,
                    0,
                    -focalPlaneSize.width / 2,
                    focalPlaneSize.height / 2,
                    0,
                  ])
                }
                itemSize={3}
              />
            </bufferGeometry>
            <lineBasicMaterial color="#22c55e" opacity={0.7} transparent linewidth={2} />
          </lineSegments>
          <Text
            position={[0, focalPlaneSize.height / 2 + 1, 0]}
            fontSize={0.6}
            color="#22c55e"
            anchorX="center"
            anchorY="middle"
          >
            FOCAL PLANE (sharpest focus)
          </Text>
        </group>

        {/* DoF Far Boundary */}
        <group position={[0, 0, dofFar]}>
          <mesh>
            <planeGeometry args={[dofFarSize.width, dofFarSize.height]} />
            <meshBasicMaterial color="#d946ef" opacity={0.1} transparent side={THREE.DoubleSide} />
          </mesh>
          <lineSegments>
            <bufferGeometry>
              <bufferAttribute
                attach="attributes-position"
                count={8}
                array={
                  new Float32Array([
                    -dofFarSize.width / 2,
                    dofFarSize.height / 2,
                    0,
                    dofFarSize.width / 2,
                    dofFarSize.height / 2,
                    0,
                    dofFarSize.width / 2,
                    dofFarSize.height / 2,
                    0,
                    dofFarSize.width / 2,
                    -dofFarSize.height / 2,
                    0,
                    dofFarSize.width / 2,
                    -dofFarSize.height / 2,
                    0,
                    -dofFarSize.width / 2,
                    -dofFarSize.height / 2,
                    0,
                    -dofFarSize.width / 2,
                    -dofFarSize.height / 2,
                    0,
                    -dofFarSize.width / 2,
                    dofFarSize.height / 2,
                    0,
                  ])
                }
                itemSize={3}
              />
            </bufferGeometry>
            <lineBasicMaterial color="#d946ef" opacity={0.7} transparent linewidth={2} />
          </lineSegments>
          <Text
            position={[0, dofFarSize.height / 2 + 1, 0]}
            fontSize={0.6}
            color="#d946ef"
            anchorX="center"
            anchorY="middle"
          >
            DOF FAR
          </Text>
        </group>

        {/* Ground Plane = DoF Far */}
        <group position={[0, 0, groundZ]}>
          <mesh>
            <planeGeometry args={[groundSize.width, groundSize.height]} />
            <meshBasicMaterial color="#6b7280" opacity={0.2} transparent side={THREE.DoubleSide} />
          </mesh>
          <lineSegments>
            <bufferGeometry>
              <bufferAttribute
                attach="attributes-position"
                count={8}
                array={
                  new Float32Array([
                    -groundSize.width / 2,
                    groundSize.height / 2,
                    0,
                    groundSize.width / 2,
                    groundSize.height / 2,
                    0,
                    groundSize.width / 2,
                    groundSize.height / 2,
                    0,
                    groundSize.width / 2,
                    -groundSize.height / 2,
                    0,
                    groundSize.width / 2,
                    -groundSize.height / 2,
                    0,
                    -groundSize.width / 2,
                    -groundSize.height / 2,
                    0,
                    -groundSize.width / 2,
                    -groundSize.height / 2,
                    0,
                    -groundSize.width / 2,
                    groundSize.height / 2,
                    0,
                  ])
                }
                itemSize={3}
              />
            </bufferGeometry>
            <lineBasicMaterial color="#6b7280" opacity={0.4} transparent />
          </lineSegments>
          <Text
            position={[0, groundSize.height / 2 + 1, 0]}
            fontSize={0.6}
            color="#6b7280"
            anchorX="center"
            anchorY="middle"
          >
            GROUND PLANE
          </Text>
        </group>
      </group>
    </>
  )
}

function AnnotationMarkers({
  annotations,
  frame,
  cameraParams,
  isBirdsEye,
}: {
  annotations: Annotation[]
  frame: Frame
  cameraParams?: CameraParams
  isBirdsEye: boolean
}) {
  const cameraZ = 20
  const imagePlaneZ = 0
  const fov = cameraParams?.fieldOfView ? Number.parseFloat(cameraParams.fieldOfView.replace("°", "")) : 63
  const { width: imageWidth, height: imageHeight } = getFrustumDimensionsAtZ(imagePlaneZ, cameraZ, fov)

  let dofNear = -5
  let dofFar = -15
  if (cameraParams?.depthOfField) {
    const match = cameraParams.depthOfField.match(/(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)/)
    if (match) {
      const nearDist = Number.parseFloat(match[1])
      const farDist = Number.parseFloat(match[2])
      dofNear = imagePlaneZ - nearDist
      dofFar = imagePlaneZ - farDist
    }
  }

  return (
    <>
      {annotations.map((annotation) => {
        const x = (annotation.x / 100 - 0.5) * imageWidth
        const y = -(annotation.y / 100 - 0.5) * imageHeight

        let depth = 0
        if (frame.depthData && frame.width && frame.height) {
          const pixelX = Math.floor((annotation.x / 100) * frame.width)
          const pixelY = Math.floor((annotation.y / 100) * frame.height)
          const depthIndex = pixelY * frame.width + pixelX
          const normalizedDepth = frame.depthData[depthIndex]

          depth = dofNear + normalizedDepth * (dofFar - dofNear)
        }

        return (
          <group key={annotation.id} position={[x, y, depth]}>
            <mesh>
              <sphereGeometry args={[0.3, 16, 16]} />
              <meshStandardMaterial color="#3b82f6" emissive="#3b82f6" emissiveIntensity={0.8} />
            </mesh>
            <Html
              position={[0, 0.6, 0]}
              distanceFactor={10}
              style={{
                pointerEvents: "none",
                userSelect: "none",
              }}
            >
              <div className="rounded-lg bg-black/90 px-3 py-2 text-xs text-white backdrop-blur-sm max-w-[200px]">
                <div className="flex items-start gap-2">
                  <span className="text-base">💬</span>
                  <p className="leading-tight">{annotation.text}</p>
                </div>
              </div>
            </Html>
            <lineSegments>
              <bufferGeometry>
                <bufferAttribute
                  attach="attributes-position"
                  count={2}
                  array={new Float32Array([0, 0, 0, 0, 0, -depth])}
                  itemSize={3}
                />
              </bufferGeometry>
              <lineBasicMaterial color="#3b82f6" opacity={0.5} transparent linewidth={2} />
            </lineSegments>
          </group>
        )
      })}
    </>
  )
}

function VoxelGridReconstruction({
  frame,
  cameraParams,
  isBirdsEye,
}: {
  frame: Frame
  cameraParams?: CameraParams
  isBirdsEye: boolean
}) {
  const cameraZ = 20
  const imagePlaneZ = 0
  const fov = cameraParams?.fieldOfView ? Number.parseFloat(cameraParams.fieldOfView.replace("°", "")) : 63

  let focalPlane = -10
  let dofNear = -5
  let dofFar = -15

  if (cameraParams?.depthOfField) {
    const match = cameraParams.depthOfField.match(/(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)/)
    if (match) {
      const nearDist = Number.parseFloat(match[1])
      const farDist = Number.parseFloat(match[2])
      dofNear = imagePlaneZ - nearDist
      dofFar = imagePlaneZ - farDist
      focalPlane = (dofNear + dofFar) / 2
    }
  }

  const { width: gridWidth, height: gridHeight } = getFrustumDimensionsAtZ(focalPlane, cameraZ, fov)

  const { voxels } = useMemo(() => {
    if (!frame.depthData || !frame.width || !frame.height) {
      return { voxels: [] }
    }

    const voxelArray: Array<{
      position: [number, number, number]
      color: [number, number, number]
      scale: [number, number, number]
      opacity: number
    }> = []

    const voxelGridX = 20
    const voxelGridY = 15
    const depthSteps = 8

    const stepX = frame.width / voxelGridX
    const stepY = frame.height / voxelGridY

    const tempCanvas = document.createElement("canvas")
    const tempCtx = tempCanvas.getContext("2d")
    if (!tempCtx) return { voxels: [] }

    tempCanvas.width = frame.width
    tempCanvas.height = frame.height

    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      tempCtx.drawImage(img, 0, 0, tempCanvas.width, tempCanvas.height)
    }
    img.src = frame.imageUrl

    // Try immediate draw if already cached
    try {
      tempCtx.drawImage(img, 0, 0, tempCanvas.width, tempCanvas.height)
    } catch (e) {
      // Image not yet loaded
    }

    const imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height)
    const pixels = imageData.data

    const depthRange = Math.abs(dofFar - imagePlaneZ)

    for (let vy = 0; vy < voxelGridY; vy++) {
      for (let vx = 0; vx < voxelGridX; vx++) {
        const pixelX = Math.floor(vx * stepX + stepX / 2)
        const pixelY = Math.floor(vy * stepY + stepY / 2)
        const depthIndex = pixelY * frame.width + pixelX

        const i = (pixelY * frame.width + pixelX) * 4
        const r = pixels[i] / 255
        const g = pixels[i + 1] / 255
        const b = pixels[i + 2] / 255

        const normalizedDepth = frame.depthData[depthIndex]

        if (normalizedDepth < 0.05) continue // Skip nearly transparent areas

        const baseDepth = dofNear + normalizedDepth * (dofFar - dofNear)
        const depthDistFromImage = Math.abs(baseDepth - imagePlaneZ)

        // Create voxel column from image plane towards focal plane based on actual depth
        for (let d = 0; d < depthSteps; d++) {
          const stepProgress = d / depthSteps
          const zPos = imagePlaneZ + (baseDepth - imagePlaneZ) * stepProgress

          const distanceFade = Math.max(0, 1 - stepProgress * 0.5)
          const depthFade = Math.min(1, normalizedDepth * 2)
          const voxelOpacity = distanceFade * depthFade * 0.8

          if (voxelOpacity > 0.05) {
            const xPos = (vx / voxelGridX - 0.5) * gridWidth
            const yPos = -(vy / voxelGridY - 0.5) * gridHeight

            voxelArray.push({
              position: [xPos, yPos, zPos],
              color: [r * 0.9, g * 0.9, b * 0.9],
              scale: [
                (stepX / frame.width) * gridWidth * 0.9,
                (stepY / frame.height) * gridHeight * 0.9,
                (Math.abs(baseDepth - imagePlaneZ) / depthSteps) * 0.9,
              ],
              opacity: voxelOpacity,
            })
          }
        }
      }
    }

    return { voxels: voxelArray }
  }, [
    frame.imageUrl,
    frame.id,
    frame.depthData,
    frame.width,
    frame.height,
    gridWidth,
    gridHeight,
    dofNear,
    dofFar,
    imagePlaneZ,
  ])

  if (voxels.length === 0) {
    return null
  }

  return (
    <group>
      {voxels.map((voxel, idx) => (
        <mesh key={idx} position={voxel.position} scale={voxel.scale}>
          <boxGeometry args={[1, 1, 1]} />
          <meshPhongMaterial
            color={new THREE.Color(voxel.color[0], voxel.color[1], voxel.color[2])}
            emissive={new THREE.Color(voxel.color[0] * 0.2, voxel.color[1] * 0.2, voxel.color[2] * 0.2)}
            opacity={voxel.opacity}
            transparent
          />
        </mesh>
      ))}
      <Text
        position={[0, gridHeight / 2 + 2, (dofNear + dofFar) / 2]}
        fontSize={0.5}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        VOLUMETRIC DEPTH RECONSTRUCTION
      </Text>
    </group>
  )
}

export function ThreeDViewer({ frame, annotations, onUpdateCameraParams }: ThreeDViewerProps) {
  const [isEditingCamera, setIsEditingCamera] = useState(false)
  const [showFilmFrame, setShowFilmFrame] = useState(false)
  const [filmFrameOpacity, setFilmFrameOpacity] = useState(0.7)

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

  const handleSaveCameraParams = () => {
    onUpdateCameraParams(frame.id, editedCameraParams)
    setIsEditingCamera(false)
  }

  const fovValue = frame.cameraParams?.fieldOfView
    ? Number.parseFloat(frame.cameraParams.fieldOfView.replace("°", ""))
    : 63

  const isBirdsEye = detectBirdsEyeView(frame.cameraParams, frame.sceneDescription, annotations)

  return (
    <div className="space-y-4">
      <Card className="bg-muted/30">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              📹 Camera Parameters (3D View)
            </CardTitle>
            {!isEditingCamera ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEditedCameraParams(frame.cameraParams || editedCameraParams)
                  setIsEditingCamera(true)
                }}
              >
                Edit
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setIsEditingCamera(false)}>
                  Cancel
                </Button>
                <Button size="sm" onClick={handleSaveCameraParams}>
                  Save
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-3 gap-3 text-xs">
          {!isEditingCamera ? (
            <>
              <div>
                <span className="text-muted-foreground">Model:</span>
                <span className="ml-2 font-medium">{frame.cameraParams?.model || "N/A"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Aperture:</span>
                <span className="ml-2 font-medium">{frame.cameraParams?.aperture || "N/A"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Focal Length:</span>
                <span className="ml-2 font-medium">{frame.cameraParams?.focalLength || "N/A"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">DoF:</span>
                <span className="ml-2 font-medium">{frame.cameraParams?.depthOfField || "N/A"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">FoV:</span>
                <span className="ml-2 font-medium">{frame.cameraParams?.fieldOfView || "N/A"}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Ground (Y):</span>
                <span className="ml-2 font-medium">{frame.cameraParams?.filmPlaneDistance.fromGround || "N/A"}</span>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <Label className="text-xs">Model</Label>
                <Input
                  value={editedCameraParams.model}
                  onChange={(e) => setEditedCameraParams({ ...editedCameraParams, model: e.target.value })}
                  className="h-7 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Aperture</Label>
                <Input
                  value={editedCameraParams.aperture}
                  onChange={(e) => setEditedCameraParams({ ...editedCameraParams, aperture: e.target.value })}
                  className="h-7 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Focal Length</Label>
                <Input
                  value={editedCameraParams.focalLength}
                  onChange={(e) => setEditedCameraParams({ ...editedCameraParams, focalLength: e.target.value })}
                  className="h-7 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">DoF</Label>
                <Input
                  value={editedCameraParams.depthOfField}
                  onChange={(e) => setEditedCameraParams({ ...editedCameraParams, depthOfField: e.target.value })}
                  className="h-7 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">FoV</Label>
                <Input
                  value={editedCameraParams.fieldOfView}
                  onChange={(e) => setEditedCameraParams({ ...editedCameraParams, fieldOfView: e.target.value })}
                  className="h-7 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Ground (Y)</Label>
                <Input
                  value={editedCameraParams.filmPlaneDistance.fromGround}
                  onChange={(e) =>
                    setEditedCameraParams({
                      ...editedCameraParams,
                      filmPlaneDistance: { ...editedCameraParams.filmPlaneDistance, fromGround: e.target.value },
                    })
                  }
                  className="h-7 text-xs"
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="relative mx-auto h-[400px] sm:h-[500px] lg:h-[600px] w-full overflow-hidden rounded-lg border border-border bg-black">
        <Canvas>
          <PerspectiveCamera makeDefault position={[0, 8, 25]} fov={50} />
          <ambientLight intensity={0.5} />
          <pointLight position={[10, 10, 20]} intensity={1} />
          <pointLight position={[-10, -10, 10]} intensity={0.5} />
          <pointLight position={[0, 0, 25]} intensity={0.6} />

          <group rotation={isBirdsEye ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
            <CameraFrustum
              fov={fovValue}
              cameraParams={frame.cameraParams}
              annotations={annotations}
              sceneDescription={frame.sceneDescription}
            />
            <VoxelGridReconstruction frame={frame} cameraParams={frame.cameraParams} isBirdsEye={isBirdsEye} />
            {showFilmFrame && (
              <FilmFrameOverlay
                frame={frame}
                opacity={filmFrameOpacity}
                cameraParams={frame.cameraParams}
                isBirdsEye={isBirdsEye}
              />
            )}
            <AnnotationMarkers
              annotations={annotations}
              frame={frame}
              cameraParams={frame.cameraParams}
              isBirdsEye={isBirdsEye}
            />
          </group>

          <OrbitControls enableDamping dampingFactor={0.05} rotateSpeed={0.5} target={[0, 0, -2]} />
          <gridHelper args={[40, 40, "#444444", "#222222"]} position={[0, -5, 0]} />
        </Canvas>

        <div className="absolute bottom-2 sm:bottom-4 left-2 sm:left-4 rounded-lg bg-black/70 px-2 sm:px-3 py-1.5 sm:py-2 text-white backdrop-blur-sm border border-white/20 max-w-[calc(100%-1rem)] sm:max-w-none">
          <div className="font-medium text-xs sm:text-sm">
            3D Space Reconstruction{isBirdsEye && " (Bird's-Eye View)"}
          </div>
          <div className="mt-1 text-white/70 text-[10px] sm:text-xs">Drag to rotate • Scroll to zoom</div>
          <div className="mt-1 space-y-0.5 text-[10px] sm:text-xs">
            <div className="text-amber-400">■ Image Plane (z=0)</div>
            <div className="text-green-400">■ Focal Plane (film frame)</div>
            <div className="text-cyan-400">■ DoF Near Boundary</div>
            <div className="text-fuchsia-400">■ DoF Far Boundary</div>
            <div className="text-gray-400">■ Ground Plane {isBirdsEye && "(= DoF Far for bird's-eye)"}</div>
          </div>
          <div className="mt-1 text-blue-400 text-[10px] sm:text-xs">
            {annotations.length} annotation{annotations.length !== 1 ? "s" : ""} in depth
          </div>
        </div>

        <div className="absolute top-2 sm:top-4 right-2 sm:right-4 rounded-lg bg-black/80 px-2 sm:px-3 py-2 text-white backdrop-blur-sm border border-white/20 max-w-[160px] sm:max-w-[200px]">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label className="text-[10px] sm:text-xs font-medium">Film Frame</Label>
              <Button
                size="sm"
                variant={showFilmFrame ? "default" : "outline"}
                onClick={() => setShowFilmFrame(!showFilmFrame)}
                className="h-6 px-2 text-[10px]"
              >
                {showFilmFrame ? "✓ Shown" : "Show"}
              </Button>
            </div>
            <div className="space-y-1 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-[10px] sm:text-xs text-white/70">Opacity</span>
                <span className="text-[10px] sm:text-xs font-medium text-amber-400">
                  {Math.round(filmFrameOpacity * 100)}%
                </span>
              </div>
              <Slider
                value={[filmFrameOpacity]}
                onValueChange={(values) => setFilmFrameOpacity(values[0])}
                min={0.15}
                max={0.7}
                step={0.01}
                className="w-full h-1"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
