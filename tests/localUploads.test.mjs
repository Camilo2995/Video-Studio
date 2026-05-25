import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  createLocalUrl,
  getCloudinaryConfig,
  makeObjectKey,
  resolveUploadPath,
  shouldUseCloudinary,
  uploadImageToCloudinary,
  uploadImageLocally,
  validateImageFile,
} from '../server/localUploads.mjs'

test('rejects unsupported image MIME', () => {
  const error = validateImageFile({
    mimetype: 'text/plain',
    size: 20,
  })

  assert.match(error, /Unsupported image type/)
})

test('rejects oversized images', () => {
  const error = validateImageFile(
    {
      mimetype: 'image/png',
      size: 11,
    },
    10,
  )

  assert.match(error, /too large/)
})

test('returns predictable local URL shape', () => {
  const key = makeObjectKey('image/jpeg', new Date('2026-04-22T00:00:00Z'), 'abc-123')
  const url = createLocalUrl('/uploads/', key)

  assert.equal(key, 'sora/2026-04/abc-123.jpg')
  assert.equal(url, '/uploads/sora/2026-04/abc-123.jpg')
})

test('keeps upload paths inside the local upload directory', () => {
  assert.throws(
    () => resolveUploadPath('/tmp/uploads', '../escape.png'),
    /Invalid upload path/,
  )
})

test('writes uploaded images to local disk', async () => {
  const projectRoot = await mkdtemp(path.join(os.tmpdir(), 'video-upload-test-'))

  try {
    const result = await uploadImageLocally(
      {
        mimetype: 'image/png',
        size: 4,
        buffer: Buffer.from('test'),
      },
      {
        projectRoot,
        env: {
          LOCAL_UPLOAD_DIR: 'local-files',
          LOCAL_UPLOAD_PUBLIC_PATH: '/media',
        },
      },
    )

    assert.match(result.key, /^sora\/\d{4}-\d{2}\/.+\.png$/)
    assert.match(result.url, /^\/media\/sora\/\d{4}-\d{2}\/.+\.png$/)
    assert.equal(result.mime, 'image/png')
    assert.equal(result.size, 4)

    const saved = await readFile(path.join(projectRoot, 'local-files', result.key))
    assert.equal(saved.toString(), 'test')
  } finally {
    await rm(projectRoot, { recursive: true, force: true })
  }
})

test('detects Cloudinary upload configuration', () => {
  assert.equal(shouldUseCloudinary({ CLOUDINARY_CLOUD_NAME: 'demo' }), false)
  assert.equal(
    shouldUseCloudinary({
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_UPLOAD_PRESET: 'unsigned',
    }),
    true,
  )
  assert.equal(
    shouldUseCloudinary({
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: 'key',
      CLOUDINARY_API_SECRET: 'secret',
    }),
    true,
  )
  assert.equal(getCloudinaryConfig({ CLOUDINARY_FOLDER: 'video-refs' }).folder, 'video-refs')
})

test('uploads images to Cloudinary and returns public HTTPS URL', async () => {
  const result = await uploadImageToCloudinary(
    {
      mimetype: 'image/png',
      size: 4,
      buffer: Buffer.from('test'),
      originalname: 'sample.png',
    },
    {
      env: {
        CLOUDINARY_CLOUD_NAME: 'demo',
        CLOUDINARY_UPLOAD_PRESET: 'unsigned',
        CLOUDINARY_FOLDER: 'sora',
      },
      fetch: async (url, init) => {
        assert.equal(url, 'https://api.cloudinary.com/v1_1/demo/image/upload')
        assert.equal(init.method, 'POST')
        assert.equal(init.body.get('upload_preset'), 'unsigned')
        assert.match(String(init.body.get('folder')), /^sora\/\d{4}-\d{2}$/)

        return {
          ok: true,
          json: async () => ({
            public_id: 'sora/2026-05/sample',
            secure_url: 'https://res.cloudinary.com/demo/image/upload/sora/2026-05/sample.png',
            bytes: 4,
            resource_type: 'image',
          }),
        }
      },
    },
  )

  assert.equal(result.key, 'sora/2026-05/sample')
  assert.equal(
    result.url,
    'https://res.cloudinary.com/demo/image/upload/sora/2026-05/sample.png',
  )
  assert.equal(result.mime, 'image/png')
  assert.equal(result.size, 4)
})
