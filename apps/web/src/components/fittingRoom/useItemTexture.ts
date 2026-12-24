import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { apiFetchBlob } from '../../api/client'
import { getItemTexturePath } from '../../api/items'

export interface ItemTextureAsset {
  frontPrintTexture: THREE.Texture | null
  fabricTexture: THREE.Texture | null
  baseColor: string | null
}

interface TextureState extends ItemTextureAsset {
  itemId: string
  fallbackColor: string
  preferUpperZone: boolean
}

const EMPTY_ASSET: ItemTextureAsset = {
  frontPrintTexture: null,
  fabricTexture: null,
  baseColor: null,
}

type Rgb = [number, number, number]

function hexToRgb(hex: string): Rgb | null {
  const cleaned = hex.replace('#', '').trim()
  if (cleaned.length !== 6) {
    return null
  }
  const r = parseInt(cleaned.slice(0, 2), 16)
  const g = parseInt(cleaned.slice(2, 4), 16)
  const b = parseInt(cleaned.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return null
  }
  return [r, g, b]
}

function rgbToHex([r, g, b]: Rgb): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`
}

function rgbLuma([r, g, b]: Rgb): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function rgbSaturation([r, g, b]: Rgb): number {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  return max === 0 ? 0 : (max - min) / max
}

function colorDistance(a: Rgb, b: Rgb): number {
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  return Math.sqrt(dr * dr + dg * dg + db * db)
}

function liftPitchBlack([r, g, b]: Rgb): Rgb {
  const luma = rgbLuma([r, g, b])
  if (luma >= 30) {
    return [r, g, b]
  }
  const boost = (30 - luma) * 0.72
  return [
    Math.min(255, Math.round(r + boost)),
    Math.min(255, Math.round(g + boost)),
    Math.min(255, Math.round(b + boost * 1.06)),
  ]
}

function detectCornerBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): { hasSolidBg: boolean; bgRgb: Rgb } {
  const corners: [number, number][] = [
    [1, 1],
    [width - 2, 1],
    [1, height - 2],
    [width - 2, height - 2],
  ]

  const opaqueCorners: Rgb[] = []
  for (const [x, y] of corners) {
    const idx = (y * width + x) * 4
    if (data[idx + 3] > 200) {
      opaqueCorners.push([data[idx], data[idx + 1], data[idx + 2]])
    }
  }

  if (opaqueCorners.length < 3) {
    return { hasSolidBg: false, bgRgb: [255, 255, 255] }
  }

  const avg: Rgb = [
    Math.round(opaqueCorners.reduce((s, c) => s + c[0], 0) / opaqueCorners.length),
    Math.round(opaqueCorners.reduce((s, c) => s + c[1], 0) / opaqueCorners.length),
    Math.round(opaqueCorners.reduce((s, c) => s + c[2], 0) / opaqueCorners.length),
  ]

  const uniform = opaqueCorners.every((c) => colorDistance(c, avg) < 28)
  return { hasSolidBg: uniform, bgRgb: avg }
}

function analyzeGarmentImage(
  image: HTMLImageElement,
  fallbackColor: string,
  preferUpperZone: boolean,
): {
  baseRgb: Rgb
  hasSolidBg: boolean
  bgRgb: Rgb
  bbox: { left: number; top: number; right: number; bottom: number }
} {
  const probeSize = 96
  const canvas = document.createElement('canvas')
  canvas.width = probeSize
  canvas.height = probeSize
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0, probeSize, probeSize)
  const { data } = ctx.getImageData(0, 0, probeSize, probeSize)

  const { hasSolidBg, bgRgb } = detectCornerBackground(data, probeSize, probeSize)
  const fallbackRgb = hexToRgb(fallbackColor) ?? [100, 116, 139]
  const fallbackIsNonWhite =
    rgbLuma(fallbackRgb) < 165 || rgbSaturation(fallbackRgb) > 0.25

  let minX = probeSize
  let minY = probeSize
  let maxX = 0
  let maxY = 0
  let fgCount = 0

  for (let y = 0; y < probeSize; y++) {
    for (let x = 0; x < probeSize; x++) {
      const idx = (y * probeSize + x) * 4
      if (data[idx + 3] < 128) {
        continue
      }
      const px: Rgb = [data[idx], data[idx + 1], data[idx + 2]]
      if (hasSolidBg && colorDistance(px, bgRgb) < 32) {
        continue
      }
      fgCount++
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }

  const bbox =
    fgCount > 40 && maxX > minX + 10 && maxY > minY + 10
      ? {
          left: minX / probeSize,
          top: minY / probeSize,
          right: (maxX + 1) / probeSize,
          bottom: (maxY + 1) / probeSize,
        }
      : { left: 0.08, top: 0.08, right: 0.92, bottom: 0.92 }

  const rs: number[] = []
  const gs: number[] = []
  const bs: number[] = []

  const collectSamples = (topFrac: number, bottomFrac: number) => {
    const sLeft = Math.floor((bbox.left + (bbox.right - bbox.left) * 0.25) * probeSize)
    const sRight = Math.ceil((bbox.left + (bbox.right - bbox.left) * 0.75) * probeSize)
    const sTop = Math.floor((bbox.top + (bbox.bottom - bbox.top) * topFrac) * probeSize)
    const sBottom = Math.ceil((bbox.top + (bbox.bottom - bbox.top) * bottomFrac) * probeSize)

    for (let y = sTop; y < sBottom; y++) {
      for (let x = sLeft; x < sRight; x++) {
        const idx = (y * probeSize + x) * 4
        if (data[idx + 3] < 180) {
          continue
        }
        const px: Rgb = [data[idx], data[idx + 1], data[idx + 2]]
        if (hasSolidBg && colorDistance(px, bgRgb) < 38) {
          continue
        }
        if (fallbackIsNonWhite && rgbLuma(px) > 165 && rgbSaturation(px) < 0.22) {
          continue
        }
        rs.push(px[0])
        gs.push(px[1])
        bs.push(px[2])
      }
    }
  }

  if (preferUpperZone) {
    collectSamples(0.15, 0.52)
  } else {
    collectSamples(0.52, 0.88)
    if (rs.length < 20) {
      collectSamples(0.2, 0.55)
    }
  }

  let baseRgb: Rgb
  if (rs.length >= 20) {
    rs.sort((a, b) => a - b)
    gs.sort((a, b) => a - b)
    bs.sort((a, b) => a - b)
    const mid = Math.floor(rs.length / 2)
    baseRgb = liftPitchBlack([rs[mid], gs[mid], bs[mid]])
  } else {
    baseRgb = liftPitchBlack(fallbackRgb)
  }

  return { baseRgb, hasSolidBg, bgRgb, bbox }
}

function stripBorderBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bgRgb: Rgb,
) {
  const imageData = ctx.getImageData(0, 0, width, height)
  const { data } = imageData
  const visited = new Uint8Array(width * height)
  const queue = new Int32Array(width * height)
  let head = 0
  let tail = 0

  const tryEnqueue = (x: number, y: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) {
      return
    }
    const pos = y * width + x
    if (visited[pos]) {
      return
    }
    const idx = pos * 4
    if (data[idx + 3] < 32) {
      visited[pos] = 1
      queue[tail++] = pos
      return
    }
    const px: Rgb = [data[idx], data[idx + 1], data[idx + 2]]
    if (colorDistance(px, bgRgb) < 40) {
      visited[pos] = 1
      data[idx + 3] = 0
      queue[tail++] = pos
    }
  }

  for (let x = 0; x < width; x++) {
    tryEnqueue(x, 0)
    tryEnqueue(x, height - 1)
  }
  for (let y = 0; y < height; y++) {
    tryEnqueue(0, y)
    tryEnqueue(width - 1, y)
  }

  while (head < tail) {
    const pos = queue[head++]
    const x = pos % width
    const y = (pos - x) / width
    tryEnqueue(x + 1, y)
    tryEnqueue(x - 1, y)
    tryEnqueue(x, y + 1)
    tryEnqueue(x, y - 1)
  }

  ctx.putImageData(imageData, 0, 0)
}

function addSubtleFabricWeave(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
) {
  ctx.save()
  ctx.globalAlpha = 0.032
  ctx.fillStyle = '#ffffff'
  for (let y = 0; y < height; y += 3) {
    ctx.fillRect(0, y, width, 1)
  }
  ctx.fillStyle = '#000000'
  for (let x = 0; x < width; x += 4) {
    ctx.fillRect(x, 0, 1, height)
  }
  ctx.restore()
}

/**
 * Generates a glTF-compatible (flipY=false) 512x512 texture for MakeHuman upper garments:
 * - Corner (0.03, 0.03) stays 100% pure base fabric color (sampled by all back & sleeve triangles).
 * - Central area u=[0.16, 0.84], v=[0.06, 0.94] carries the front torso photo with border bg stripped.
 */
function createFrontPrintTexture(
  image: HTMLImageElement,
  baseHex: string,
  hasSolidBg: boolean,
  bgRgb: Rgb,
  bbox: { left: number; top: number; right: number; bottom: number },
): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = baseHex
  ctx.fillRect(0, 0, size, size)
  addSubtleFabricWeave(ctx, size, size)

  const bw = bbox.right - bbox.left
  const bh = bbox.bottom - bbox.top

  const srcX = Math.round((bbox.left + bw * 0.22) * image.width)
  const srcW = Math.max(16, Math.round(bw * 0.56 * image.width))
  const srcY = Math.round((bbox.top + bh * 0.06) * image.height)
  const srcH = Math.max(16, Math.round(bh * 0.88 * image.height))

  const destX = Math.round(size * 0.16)
  const destY = Math.round(size * 0.06)
  const panelW = Math.round(size * 0.68)
  const panelH = Math.round(size * 0.88)

  const panel = document.createElement('canvas')
  panel.width = panelW
  panel.height = panelH
  const pCtx = panel.getContext('2d')!
  pCtx.drawImage(image, srcX, srcY, srcW, srcH, 0, 0, panelW, panelH)

  if (hasSolidBg) {
    stripBorderBackground(pCtx, panelW, panelH, bgRgb)
  }

  // Soft edge feathering so front chest blends seamlessly into base fabric
  pCtx.globalCompositeOperation = 'destination-in'
  const hGrad = pCtx.createLinearGradient(0, 0, panelW, 0)
  hGrad.addColorStop(0, 'rgba(0,0,0,0)')
  hGrad.addColorStop(0.14, 'rgba(0,0,0,1)')
  hGrad.addColorStop(0.86, 'rgba(0,0,0,1)')
  hGrad.addColorStop(1, 'rgba(0,0,0,0)')
  pCtx.fillStyle = hGrad
  pCtx.fillRect(0, 0, panelW, panelH)

  const vGrad = pCtx.createLinearGradient(0, 0, 0, panelH)
  vGrad.addColorStop(0, 'rgba(0,0,0,0)')
  vGrad.addColorStop(0.08, 'rgba(0,0,0,1)')
  vGrad.addColorStop(0.92, 'rgba(0,0,0,1)')
  vGrad.addColorStop(1, 'rgba(0,0,0,0)')
  pCtx.fillStyle = vGrad
  pCtx.fillRect(0, 0, panelW, panelH)

  ctx.drawImage(panel, destX, destY)

  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = false
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

function createCleanFabricTexture(baseHex: string): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = baseHex
  ctx.fillRect(0, 0, size, size)
  addSubtleFabricWeave(ctx, size, size)

  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = false
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(4, 4)
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

export function useItemTexture(
  itemId: string,
  fallbackColor: string,
  preferUpperZone = false,
): ItemTextureAsset {
  const [state, setState] = useState<TextureState>({
    itemId,
    fallbackColor,
    preferUpperZone,
    ...EMPTY_ASSET,
  })

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | null = null
    let frontTex: THREE.Texture | null = null
    let fabricTex: THREE.Texture | null = null

    apiFetchBlob(getItemTexturePath(itemId), controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) {
          return
        }
        objectUrl = URL.createObjectURL(blob)
        const image = new Image()
        image.crossOrigin = 'anonymous'
        image.onload = () => {
          if (objectUrl) {
            URL.revokeObjectURL(objectUrl)
            objectUrl = null
          }
          if (controller.signal.aborted) {
            return
          }

          const { baseRgb, hasSolidBg, bgRgb, bbox } = analyzeGarmentImage(
            image,
            fallbackColor,
            preferUpperZone,
          )
          const baseColor = rgbToHex(baseRgb)

          frontTex = createFrontPrintTexture(
            image,
            baseColor,
            hasSolidBg,
            bgRgb,
            bbox,
          )
          fabricTex = createCleanFabricTexture(baseColor)

          setState({
            itemId,
            fallbackColor,
            preferUpperZone,
            frontPrintTexture: frontTex,
            fabricTexture: fabricTex,
            baseColor,
          })
        }
        image.onerror = () => {
          if (objectUrl) {
            URL.revokeObjectURL(objectUrl)
            objectUrl = null
          }
          if (!controller.signal.aborted) {
            setState({ itemId, fallbackColor, preferUpperZone, ...EMPTY_ASSET })
          }
        }
        image.src = objectUrl
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ itemId, fallbackColor, preferUpperZone, ...EMPTY_ASSET })
        }
      })

    return () => {
      controller.abort()
      frontTex?.dispose()
      fabricTex?.dispose()
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [itemId, fallbackColor, preferUpperZone])

  return state.itemId === itemId &&
    state.fallbackColor === fallbackColor &&
    state.preferUpperZone === preferUpperZone
    ? {
        frontPrintTexture: state.frontPrintTexture,
        fabricTexture: state.fabricTexture,
        baseColor: state.baseColor,
      }
    : EMPTY_ASSET
}
