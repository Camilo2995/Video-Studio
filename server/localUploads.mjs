import { createHash, randomUUID } from 'node:crypto'
import { Blob } from 'node:buffer'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const ALLOWED_IMAGE_TYPES = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
])

export const DEFAULT_UPLOAD_MAX_BYTES = 10 * 1024 * 1024

export const getUploadMaxBytes = (env = process.env) => {
  const rawValue = Number(env.UPLOAD_MAX_BYTES)
  return Number.isFinite(rawValue) && rawValue > 0 ? rawValue : DEFAULT_UPLOAD_MAX_BYTES
}

export const getImageExtension = (mime) => ALLOWED_IMAGE_TYPES.get(mime)

export const makeObjectKey = (mime, date = new Date(), id = randomUUID()) => {
  const extension = getImageExtension(mime)
  if (!extension) throw new Error(`Unsupported image type: ${mime}`)

  const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
  return `sora/${month}/${id}.${extension}`
}

export const createLocalUrl = (publicPath, key) =>
  `${publicPath.replace(/\/+$/, '')}/${key
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`

export const validateImageFile = (file, maxBytes = DEFAULT_UPLOAD_MAX_BYTES) => {
  if (!file) return 'Image file is required.'
  if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
    return 'Unsupported image type. Use PNG, JPEG, WebP, or GIF.'
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return 'Image file is empty.'
  }
  if (file.size > maxBytes) {
    return `Image is too large. Maximum size is ${Math.round(maxBytes / 1024 / 1024)} MB.`
  }
  return ''
}

export const getUploadConfig = (env = process.env) => ({
  directory: env.LOCAL_UPLOAD_DIR ?? 'uploads',
  publicPath: env.LOCAL_UPLOAD_PUBLIC_PATH ?? '/uploads',
})

export const getCloudinaryConfig = (env = process.env) => ({
  cloudName: env.CLOUDINARY_CLOUD_NAME ?? '',
  apiKey: env.CLOUDINARY_API_KEY ?? '',
  apiSecret: env.CLOUDINARY_API_SECRET ?? '',
  uploadPreset: env.CLOUDINARY_UPLOAD_PRESET ?? '',
  folder: env.CLOUDINARY_FOLDER ?? 'sora',
})

export const shouldUseCloudinary = (env = process.env) => {
  const config = getCloudinaryConfig(env)
  return Boolean(
    config.cloudName &&
      ((config.apiKey && config.apiSecret) || config.uploadPreset),
  )
}

export const resolveUploadPath = (uploadRoot, key) => {
  const resolvedRoot = path.resolve(uploadRoot)
  const resolvedPath = path.resolve(resolvedRoot, key)

  if (!resolvedPath.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw new Error('Invalid upload path.')
  }

  return resolvedPath
}

export const uploadImageLocally = async (file, options = {}) => {
  const env = options.env ?? process.env
  const projectRoot = options.projectRoot ?? process.cwd()
  const maxBytes = getUploadMaxBytes(env)
  const validationError = validateImageFile(file, maxBytes)
  if (validationError) throw new Error(validationError)

  const config = getUploadConfig(env)
  const uploadRoot = path.resolve(projectRoot, config.directory)
  const key = makeObjectKey(file.mimetype)
  const uploadPath = resolveUploadPath(uploadRoot, key)

  await mkdir(path.dirname(uploadPath), { recursive: true })
  await writeFile(uploadPath, file.buffer)

  return {
    key,
    url: createLocalUrl(config.publicPath, key),
    mime: file.mimetype,
    size: file.size,
  }
}

const signCloudinaryParams = (params, apiSecret) => {
  const signaturePayload = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('&')

  return createHash('sha1').update(`${signaturePayload}${apiSecret}`).digest('hex')
}

const getCloudinaryFolder = (folder, date = new Date()) => {
  const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
  return `${folder.replace(/^\/+|\/+$/g, '')}/${month}`
}

export const uploadImageToCloudinary = async (file, options = {}) => {
  const env = options.env ?? process.env
  const fetcher = options.fetch ?? fetch
  const maxBytes = getUploadMaxBytes(env)
  const validationError = validateImageFile(file, maxBytes)
  if (validationError) throw new Error(validationError)

  const config = getCloudinaryConfig(env)
  if (!config.cloudName) throw new Error('CLOUDINARY_CLOUD_NAME is required.')
  if (!config.uploadPreset && (!config.apiKey || !config.apiSecret)) {
    throw new Error('Set CLOUDINARY_UPLOAD_PRESET or both CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.')
  }

  const folder = getCloudinaryFolder(config.folder)
  const formData = new FormData()
  formData.set('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname ?? 'image')

  if (config.uploadPreset) {
    formData.set('upload_preset', config.uploadPreset)
    if (config.folder) formData.set('folder', folder)
  } else {
    const timestamp = Math.round(Date.now() / 1000)
    const params = {
      folder,
      timestamp,
    }

    formData.set('api_key', config.apiKey)
    formData.set('folder', folder)
    formData.set('timestamp', String(timestamp))
    formData.set('signature', signCloudinaryParams(params, config.apiSecret))
  }

  const response = await fetcher(
    `https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`,
    {
      method: 'POST',
      body: formData,
    },
  )

  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(payload?.error?.message ?? `${response.status} ${response.statusText}`.trim())
  }

  return {
    key: String(payload.public_id ?? ''),
    url: String(payload.secure_url ?? payload.url ?? ''),
    mime: String(payload.resource_type === 'image' ? file.mimetype : file.mimetype),
    size: Number(payload.bytes ?? file.size),
  }
}

export const uploadImage = async (file, options = {}) => {
  const env = options.env ?? process.env

  if (shouldUseCloudinary(env)) {
    return uploadImageToCloudinary(file, options)
  }

  return uploadImageLocally(file, options)
}
