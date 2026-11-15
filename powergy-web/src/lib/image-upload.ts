import type { SupabaseClient } from '@supabase/supabase-js'

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
] as const

export const MAX_SOURCE_IMAGE_BYTES = 25 * 1024 * 1024
export const STORAGE_UPLOAD_LIMIT_BYTES = 10 * 1024 * 1024
export const DEFAULT_IMAGE_MAX_DIMENSION = 1280
export const ALREADY_LIGHT_IMAGE_BYTES = 220 * 1024
const ADAPTIVE_TARGET_BYTES = 320 * 1024

export interface OptimizedImageResult {
  blob: Blob
  contentType: string
  extension: string
  originalBytes: number
  optimizedBytes: number
  wasOptimized: boolean
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${Math.round(kb)} KB`
  return `${(kb / 1024).toFixed(1)} MB`
}

function inferMimeTypeFromName(name: string): string {
  const clean = name.split('?')[0]?.split('#')[0]?.trim().toLowerCase() ?? ''
  if (clean.endsWith('.webp')) return 'image/webp'
  if (clean.endsWith('.png')) return 'image/png'
  if (clean.endsWith('.avif')) return 'image/avif'
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg'
  return ''
}

export function isSupportedImageFile(file: File): boolean {
  const mime =
    file.type.split(';')[0]?.trim().toLowerCase() || inferMimeTypeFromName(file.name)
  return (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime)
}

function extensionForMimeType(mimeType: string): string {
  const clean = mimeType.split(';')[0]?.trim().toLowerCase() ?? ''
  if (clean === 'image/webp') return 'webp'
  if (clean === 'image/png') return 'png'
  if (clean === 'image/avif') return 'avif'
  return 'jpg'
}

interface DecodedSurface {
  width: number
  height: number
  targetWidth: number
  targetHeight: number
  renderToCanvas: (background?: string) => HTMLCanvasElement
  cleanup: () => void
}

async function decodeSurface(
  blob: Blob,
  maxDimension: number
): Promise<DecodedSurface> {
  let width = 0
  let height = 0
  let source: CanvasImageSource
  let cleanup: () => void

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob).catch(() => {
      throw new Error(
        'No pudimos procesar la imagen. Usa un archivo JPG, PNG, WebP o AVIF válido.'
      )
    })
    width = bitmap.width
    height = bitmap.height
    source = bitmap
    cleanup = () => bitmap.close()
  } else {
    const objectUrl = URL.createObjectURL(blob)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = () =>
          reject(
            new Error(
              'No pudimos procesar la imagen. Usa un archivo JPG, PNG, WebP o AVIF válido.'
            )
          )
        el.src = objectUrl
      })
      width = img.naturalWidth
      height = img.naturalHeight
      source = img
      cleanup = () => URL.revokeObjectURL(objectUrl)
    } catch (error) {
      URL.revokeObjectURL(objectUrl)
      throw error
    }
  }

  if (!width || !height) {
    cleanup()
    throw new Error('La imagen no tiene dimensiones válidas.')
  }

  const scale = Math.min(1, maxDimension / Math.max(width, height))
  const targetWidth = Math.max(1, Math.round(width * scale))
  const targetHeight = Math.max(1, Math.round(height * scale))

  return {
    width,
    height,
    targetWidth,
    targetHeight,
    cleanup,
    renderToCanvas: (background?: string) => {
      const canvas = document.createElement('canvas')
      canvas.width = targetWidth
      canvas.height = targetHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error('No pudimos inicializar el lienzo de compresión.')
      }
      if (background) {
        ctx.fillStyle = background
        ctx.fillRect(0, 0, targetWidth, targetHeight)
      }
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(source, 0, 0, targetWidth, targetHeight)
      return canvas
    },
  }
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality)
  })
}

export async function optimizeImageBlob(
  input: Blob,
  maxDimension = DEFAULT_IMAGE_MAX_DIMENSION
): Promise<OptimizedImageResult> {
  const rawMime = input.type.split(';')[0]?.trim().toLowerCase() ?? ''
  const sourceMime =
    rawMime || (input instanceof File ? inferMimeTypeFromName(input.name) : '')

  const surface = await decodeSurface(input, maxDimension)
  try {
    const maxSide = Math.max(surface.width, surface.height)
    const alreadyLight =
      ((sourceMime === 'image/webp' || sourceMime === 'image/jpeg') &&
        input.size <= ALREADY_LIGHT_IMAGE_BYTES) ||
      (sourceMime === 'image/png' && input.size <= 80 * 1024)

    if (alreadyLight && maxSide <= maxDimension) {
      return {
        blob: input,
        contentType: sourceMime,
        extension: extensionForMimeType(sourceMime),
        originalBytes: input.size,
        optimizedBytes: input.size,
        wasOptimized: false,
      }
    }

    const transparentCanvas = surface.renderToCanvas()
    let bestBlob = await encodeCanvas(transparentCanvas, 'image/webp', 0.82)
    let targetMime = 'image/webp'

    if (!bestBlob || bestBlob.type !== 'image/webp') {
      const whiteCanvas = surface.renderToCanvas('#FFFFFF')
      bestBlob = await encodeCanvas(whiteCanvas, 'image/jpeg', 0.82)
      targetMime = 'image/jpeg'
    }

    if (bestBlob && bestBlob.size > ADAPTIVE_TARGET_BYTES) {
      const secondCanvas =
        targetMime === 'image/webp'
          ? transparentCanvas
          : surface.renderToCanvas('#FFFFFF')
      const lighterBlob = await encodeCanvas(secondCanvas, targetMime, 0.72)
      if (
        lighterBlob &&
        lighterBlob.type === targetMime &&
        lighterBlob.size < bestBlob.size
      ) {
        bestBlob = lighterBlob
      }
    }

    if (!bestBlob) {
      return {
        blob: input,
        contentType: sourceMime || 'image/jpeg',
        extension: extensionForMimeType(sourceMime || 'image/jpeg'),
        originalBytes: input.size,
        optimizedBytes: input.size,
        wasOptimized: false,
      }
    }

    if (
      (sourceMime === 'image/webp' || sourceMime === 'image/jpeg') &&
      maxSide <= maxDimension &&
      bestBlob.size >= input.size
    ) {
      return {
        blob: input,
        contentType: sourceMime,
        extension: extensionForMimeType(sourceMime),
        originalBytes: input.size,
        optimizedBytes: input.size,
        wasOptimized: false,
      }
    }

    return {
      blob: bestBlob,
      contentType: targetMime,
      extension: extensionForMimeType(targetMime),
      originalBytes: input.size,
      optimizedBytes: bestBlob.size,
      wasOptimized:
        bestBlob.size < input.size ||
        sourceMime !== targetMime ||
        surface.targetWidth !== surface.width ||
        surface.targetHeight !== surface.height,
    }
  } finally {
    surface.cleanup()
  }
}

export async function uploadOptimizedImageToStorage(
  supabase: SupabaseClient,
  bucket: string,
  folder: string,
  result: OptimizedImageResult
): Promise<string> {
  if (result.optimizedBytes > STORAGE_UPLOAD_LIMIT_BYTES) {
    throw new Error('Incluso tras optimizar, la imagen supera el límite de 10 MB.')
  }
  const cleanFolder = folder.replace(/^\/+|\/+$/g, '')
  const fileName = `${crypto.randomUUID()}.${result.extension}`
  const path = cleanFolder ? `${cleanFolder}/${fileName}` : fileName

  const { error } = await supabase.storage.from(bucket).upload(path, result.blob, {
    cacheControl: '31536000',
    contentType: result.contentType,
    upsert: false,
  })
  if (error) throw error

  const { data } = supabase.storage.from(bucket).getPublicUrl(path)
  return data.publicUrl
}
