import 'dotenv/config'
import express from 'express'
import multer from 'multer'
import path from 'node:path'
import { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import {
  getUploadConfig,
  getUploadMaxBytes,
  uploadImage,
} from './localUploads.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')
const app = express()
const port = Number(process.env.API_PORT ?? process.env.PORT ?? 4174)
const uploadConfig = getUploadConfig()
const uploadRoot = path.resolve(projectRoot, uploadConfig.directory)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: getUploadMaxBytes(),
    files: 1,
  },
})

app.get('/api/health', (_request, response) => {
  response.json({ ok: true })
})

app.post('/api/uploads/image', upload.single('image'), async (request, response) => {
  try {
    const result = await uploadImage(request.file, { projectRoot })
    response.json(result)
  } catch (error) {
    response.status(400).json({
      error: error instanceof Error ? error.message : 'Unable to upload image.',
    })
  }
})

const isBlockedDownloadHost = (hostname) =>
  ['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(hostname) ||
  hostname.startsWith('10.') ||
  hostname.startsWith('192.168.') ||
  /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)

app.get('/api/download-video', async (request, response) => {
  try {
    const sourceUrl = String(request.query.url ?? '')
    const apiKey = String(request.query.apiKey ?? request.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '')
    const parsedUrl = new URL(sourceUrl)

    if (!['http:', 'https:'].includes(parsedUrl.protocol) || isBlockedDownloadHost(parsedUrl.hostname)) {
      response.status(400).json({ error: 'Unsupported video URL.' })
      return
    }

    const upstream = await fetch(parsedUrl, {
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
    })
    if (!upstream.ok || !upstream.body) {
      const errorText = await upstream.text().catch(() => '')
      response.status(upstream.status || 502).json({
        error: errorText || 'Unable to fetch video.',
      })
      return
    }

    response.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'video/mp4')
    response.setHeader('Content-Disposition', 'attachment; filename="sora-video.mp4"')
    const contentLength = upstream.headers.get('content-length')
    if (contentLength) response.setHeader('Content-Length', contentLength)

    Readable.fromWeb(upstream.body).pipe(response)
  } catch (error) {
    response.status(400).json({
      error: error instanceof Error ? error.message : 'Unable to download video.',
    })
  }
})

app.get('/api/video-proxy', async (request, response) => {
  try {
    const sourceUrl = String(request.query.url ?? '')
    const apiKey = String(request.query.apiKey ?? request.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '')
    const parsedUrl = new URL(sourceUrl)

    if (!['http:', 'https:'].includes(parsedUrl.protocol) || isBlockedDownloadHost(parsedUrl.hostname)) {
      response.status(400).json({ error: 'Unsupported video URL.' })
      return
    }

    const upstream = await fetch(parsedUrl, {
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
    })
    if (!upstream.ok || !upstream.body) {
      const errorText = await upstream.text().catch(() => '')
      response.status(upstream.status || 502).json({
        error: errorText || 'Unable to fetch video.',
      })
      return
    }

    response.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'video/mp4')
    const contentLength = upstream.headers.get('content-length')
    if (contentLength) response.setHeader('Content-Length', contentLength)

    Readable.fromWeb(upstream.body).pipe(response)
  } catch (error) {
    response.status(400).json({
      error: error instanceof Error ? error.message : 'Unable to load video.',
    })
  }
})

app.use(uploadConfig.publicPath, express.static(uploadRoot))
app.use(express.static(path.join(projectRoot, 'dist')))
app.get(/.*/, (_request, response) => {
  response.sendFile(path.join(projectRoot, 'dist', 'index.html'))
})

app.listen(port, '127.0.0.1', () => {
  console.log(`Upload API listening on http://127.0.0.1:${port}`)
})
