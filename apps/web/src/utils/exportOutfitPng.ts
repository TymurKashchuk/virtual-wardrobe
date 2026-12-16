import { apiFetchBlob } from '../api/client'
import { fetchPublicBlob } from '../api/sharedOutfits'
import { CLOTHING_STYLE_LABELS, type ClothingStyle } from '../api/types'

export interface ExportOutfitPngItem {
  name: string
  categoryNameUk: string
  primaryColorHex: string | null
  thumbSrc: string
}

export interface ExportOutfitPngParams {
  name: string
  style: ClothingStyle | null
  authorDisplayName?: string | null
  items: ExportOutfitPngItem[]
  isPublic?: boolean
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, radius)
  ctx.closePath()
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text
  }

  let truncated = text
  while (truncated.length > 1 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1)
  }
  return `${truncated}…`
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Failed to decode item image'))
    }
    img.src = objectUrl
  })
}

async function fetchItemImage(
  thumbSrc: string,
  isPublic: boolean,
): Promise<HTMLImageElement | null> {
  try {
    const blob = isPublic
      ? await fetchPublicBlob(thumbSrc)
      : await apiFetchBlob(thumbSrc)
    return await loadImageFromBlob(blob)
  } catch {
    return null
  }
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9а-яіїєґ_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned || 'outfit'
}

export async function exportOutfitPng(params: ExportOutfitPngParams): Promise<void> {
  const { name, style, authorDisplayName, items, isPublic = false } = params

  const images = await Promise.all(
    items.map((item) => fetchItemImage(item.thumbSrc, isPublic)),
  )

  const columns = items.length <= 2 ? Math.max(1, items.length) : 3
  const rows = Math.max(1, Math.ceil(items.length / columns))

  const paddingX = 64
  const paddingTop = 56
  const headerHeight = 136
  const footerHeight = 76
  const gridGap = 24
  const cardWidth = columns === 1 ? 420 : columns === 2 ? 380 : 288
  const imageHeight = Math.round(cardWidth * 1.15)
  const cardTextHeight = 76
  const cardHeight = imageHeight + cardTextHeight

  const contentWidth = columns * cardWidth + (columns - 1) * gridGap
  const canvasWidth = Math.max(760, contentWidth + paddingX * 2)
  const gridStartX = (canvasWidth - contentWidth) / 2
  const gridHeight = rows * cardHeight + (rows - 1) * gridGap
  const canvasHeight = paddingTop + headerHeight + gridHeight + footerHeight

  const canvas = document.createElement('canvas')
  canvas.width = canvasWidth
  canvas.height = canvasHeight

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D context is not available.')
  }

  // Background
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(0, 0, canvasWidth, canvasHeight)

  // Header brand badge
  ctx.fillStyle = '#64748b'
  ctx.font = '600 18px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
  ctx.fillText('VIRTUAL WARDROBE', paddingX, paddingTop + 14)

  // Outfit title
  ctx.fillStyle = '#0f172a'
  ctx.font = '700 38px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
  const titleText = truncateText(ctx, name, canvasWidth - paddingX * 2)
  ctx.fillText(titleText, paddingX, paddingTop + 66)

  // Subtitle / style pill / author
  let metaX = paddingX
  const metaY = paddingTop + 92

  if (style !== null) {
    const styleLabel = CLOTHING_STYLE_LABELS[style]
    ctx.font = '600 17px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
    const textWidth = ctx.measureText(styleLabel).width
    const pillWidth = textWidth + 28
    const pillHeight = 32

    ctx.fillStyle = '#e2e8f0'
    drawRoundedRect(ctx, metaX, metaY, pillWidth, pillHeight, 16)
    ctx.fill()

    ctx.fillStyle = '#334155'
    ctx.fillText(styleLabel, metaX + 14, metaY + 22)
    metaX += pillWidth + 14
  }

  if (authorDisplayName) {
    ctx.fillStyle = '#475569'
    ctx.font = '500 18px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
    ctx.fillText(`Автор: ${authorDisplayName}`, metaX, metaY + 22)
  }

  // Items grid
  const gridTop = paddingTop + headerHeight
  items.forEach((item, index) => {
    const col = index % columns
    const row = Math.floor(index / columns)
    const x = gridStartX + col * (cardWidth + gridGap)
    const y = gridTop + row * (cardHeight + gridGap)

    // Card surface
    ctx.save()
    ctx.shadowColor = 'rgba(15, 23, 42, 0.06)'
    ctx.shadowBlur = 16
    ctx.shadowOffsetY = 6
    ctx.fillStyle = '#ffffff'
    drawRoundedRect(ctx, x, y, cardWidth, cardHeight, 20)
    ctx.fill()
    ctx.restore()

    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 1.5
    drawRoundedRect(ctx, x, y, cardWidth, cardHeight, 20)
    ctx.stroke()

    // Image area (clipped top rounded corners)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x, y, cardWidth, imageHeight, [20, 20, 0, 0])
    ctx.clip()

    ctx.fillStyle = '#f1f5f9'
    ctx.fillRect(x, y, cardWidth, imageHeight)

    const img = images[index]
    if (img) {
      const imgAspect = img.width / img.height
      const boxAspect = cardWidth / imageHeight
      let drawWidth = cardWidth
      let drawHeight = imageHeight
      let offsetX = x
      let offsetY = y

      if (imgAspect > boxAspect) {
        drawWidth = imageHeight * imgAspect
        offsetX = x - (drawWidth - cardWidth) / 2
      } else {
        drawHeight = cardWidth / imgAspect
        offsetY = y - (drawHeight - imageHeight) / 2
      }

      ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight)
    } else {
      ctx.fillStyle = '#94a3b8'
      ctx.font = '500 16px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('Фото недоступне', x + cardWidth / 2, y + imageHeight / 2)
      ctx.textAlign = 'left'
    }
    ctx.restore()

    // Text block inside card
    const textPaddingX = 16
    const titleY = y + imageHeight + 30
    ctx.fillStyle = '#0f172a'
    ctx.font = '600 18px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
    const itemTitle = truncateText(ctx, item.name, cardWidth - textPaddingX * 2)
    ctx.fillText(itemTitle, x + textPaddingX, titleY)

    const subY = y + imageHeight + 56
    let categoryX = x + textPaddingX
    if (item.primaryColorHex) {
      ctx.beginPath()
      ctx.arc(categoryX + 7, subY - 5, 7, 0, Math.PI * 2)
      ctx.fillStyle = item.primaryColorHex
      ctx.fill()
      ctx.strokeStyle = '#cbd5e1'
      ctx.lineWidth = 1
      ctx.stroke()
      categoryX += 22
    }

    ctx.fillStyle = '#64748b'
    ctx.font = '500 15px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
    const categoryLabel = truncateText(
      ctx,
      item.categoryNameUk,
      cardWidth - (categoryX - x) - textPaddingX,
    )
    ctx.fillText(categoryLabel, categoryX, subY)
  })

  // Footer
  ctx.fillStyle = '#94a3b8'
  ctx.font = '500 15px system-ui, -apple-system, Segoe UI, Roboto, sans-serif'
  ctx.fillText(
    `Речей в образі: ${items.length}`,
    paddingX,
    canvasHeight - 28,
  )

  const pngBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob)
      } else {
        reject(new Error('Failed to render PNG image.'))
      }
    }, 'image/png')
  })

  const downloadUrl = URL.createObjectURL(pngBlob)
  try {
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = `${sanitizeFileName(name)}.png`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  } finally {
    URL.revokeObjectURL(downloadUrl)
  }
}
