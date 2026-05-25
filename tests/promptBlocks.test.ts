import assert from 'node:assert/strict'
import test from 'node:test'
import {
  compilePromptBlocksToStoryboard,
  insertImageIntoTextBlock,
  movePromptBlock,
  serializePromptBlocksForVideo,
} from '../src/services/promptBlocks'
import { getSoraMarketingPreflight } from '../src/components/SoraOptimizerPage'
import type { PromptBlock, PromptImageBlock, PromptTextBlock } from '../src/types/openrouter'

const textBlock = (content: string): PromptTextBlock => ({
  id: `text-${content || 'empty'}`,
  type: 'text',
  content,
})

const imageBlock = (
  id: string,
  role: PromptImageBlock['role'] = 'reference',
  metadata: Partial<PromptImageBlock> = {},
): PromptImageBlock => ({
  id,
  type: 'image',
  previewUrl: `blob:${id}`,
  uploadedUrl: `https://assets.example.com/${id}.png`,
  mime: 'image/png',
  size: 1024,
  status: 'uploaded',
  role,
  ...metadata,
})

test('pasting image before text keeps image before abc', () => {
  const text = textBlock('abc')
  const blocks = insertImageIntoTextBlock([text], text.id, 0, imageBlock('ref-1'))

  assert.equal(blocks[0]?.type, 'image')
  assert.equal(blocks[1]?.type, 'text')
  assert.equal((blocks[1] as PromptTextBlock).content, 'abc')
})

test('pasting image after text keeps image after abc', () => {
  const text = textBlock('abc')
  const blocks = insertImageIntoTextBlock([text], text.id, 3, imageBlock('ref-1'))

  assert.equal(blocks[0]?.type, 'text')
  assert.equal((blocks[0] as PromptTextBlock).content, 'abc')
  assert.equal(blocks[1]?.type, 'image')
})

test('mixed blocks preserve prompt order and references', () => {
  const blocks: PromptBlock[] = [
    textBlock('wide shot intro'),
    imageBlock('ref-1', 'reference', {
      replicateElements: 'brushed metal bottle, amber rim light, minimal label',
    }),
    textBlock('macro ending'),
  ]
  const payload = serializePromptBlocksForVideo(blocks, '')

  assert.match(payload.prompt, /wide shot intro/)
  assert.match(payload.prompt, /Reference image 1/)
  assert.match(payload.prompt, /brushed metal bottle/)
  assert.match(payload.prompt, /macro ending/)
  assert.equal(payload.input_references?.[0]?.image_url.url, 'https://assets.example.com/ref-1.png')
  assert.equal(payload.frame_images, undefined)
})

test('storyboard compiler turns mixed prompt blocks into numbered scenes', () => {
  const storyboard = compilePromptBlocksToStoryboard(
    [
      textBlock('Hook: bottle on black marble'),
      imageBlock('ref-1', 'reference', {
        sceneIntent: 'premium opening',
        replicateElements: 'black marble, gold cap, emerald label',
        avoidElements: 'extra props',
      }),
      textBlock('CTA: discover the ritual'),
    ],
    '',
  )

  assert.equal(storyboard.scenes.length, 2)
  assert.match(storyboard.prompt, /Scene 1/)
  assert.match(storyboard.prompt, /Reference image 1/)
  assert.match(storyboard.prompt, /gold cap/)
  assert.match(storyboard.referenceMap[0], /extra props/)
})

test('frame roles map to frame_images while references map to input_references', () => {
  const payload = serializePromptBlocksForVideo(
    [
      imageBlock('first', 'first_frame'),
      textBlock('product reveal'),
      imageBlock('last', 'last_frame'),
      imageBlock('ref', 'reference'),
    ],
    '',
  )

  assert.equal(payload.frame_images?.length, 2)
  assert.equal(payload.frame_images?.[0]?.frame_type, 'first_frame')
  assert.equal(payload.frame_images?.[1]?.frame_type, 'last_frame')
  assert.equal(payload.input_references?.length, 1)
  assert.equal(payload.input_references?.[0]?.image_url.url, 'https://assets.example.com/ref.png')
})

test('video payload sends only one Sora input reference image', () => {
  const payload = serializePromptBlocksForVideo(
    [
      imageBlock('ref-1', 'reference', {
        replicateElements: 'primary bottle shape',
      }),
      imageBlock('ref-2', 'reference', {
        replicateElements: 'secondary lighting mood',
      }),
      imageBlock('first', 'first_frame'),
    ],
    '',
  )

  assert.equal(payload.input_references?.length, 1)
  assert.equal(payload.input_references?.[0]?.image_url.url, 'https://assets.example.com/ref-1.png')
  assert.equal(payload.frame_images?.length, 1)
  assert.match(payload.prompt, /Reference image 2/)
  assert.match(payload.prompt, /secondary lighting mood/)
})

test('provider use lets extra images become frame images or prompt only', () => {
  const payload = serializePromptBlocksForVideo(
    [
      imageBlock('ref-1', 'reference', {
        providerUse: 'input_reference',
        replicateElements: 'primary product angle',
      }),
      imageBlock('frame-start', 'reference', {
        providerUse: 'first_frame',
        replicateElements: 'opening composition',
      }),
      imageBlock('described-only', 'reference', {
        providerUse: 'prompt_only',
        replicateElements: 'secondary texture reference',
      }),
    ],
    '',
  )

  assert.equal(payload.input_references?.length, 1)
  assert.equal(payload.frame_images?.length, 1)
  assert.equal(payload.frame_images?.[0]?.frame_type, 'first_frame')
  assert.match(payload.prompt, /secondary texture reference/)
  assert.doesNotMatch(JSON.stringify(payload), /described-only\.png/)
})

test('moving image blocks changes storyboard order while preserving metadata', () => {
  const first = imageBlock('first', 'reference', {
    sceneIntent: 'opening reference',
    influenceStrength: 'light',
  })
  const second = imageBlock('second', 'reference', {
    replicateElements: 'hero product label',
    influenceStrength: 'strong',
  })
  const blocks = [textBlock('intro'), first, second, textBlock('outro')]
  const reordered = movePromptBlock(blocks, second.id, 'up')
  const storyboard = compilePromptBlocksToStoryboard(reordered, '')

  assert.equal(reordered[1], second)
  assert.equal(reordered[2], first)
  assert.match(storyboard.referenceMap[0], /Reference image 1/)
  assert.match(storyboard.referenceMap[0], /hero product label/)
  assert.match(storyboard.referenceMap[1], /Reference image 2/)
  assert.match(storyboard.referenceMap[1], /opening reference/)
})

test('marketing preflight flags missing CTA and pending image uploads', () => {
  const checks = getSoraMarketingPreflight(
    'cinematic product in a studio, dolly push-in, soft light, slow reveal',
    true,
    '',
    '',
    [
      {
        ...imageBlock('pending'),
        status: 'uploading',
        uploadedUrl: undefined,
      },
    ],
  ).checks

  assert.equal(checks.find((check) => check.label === 'Marketing CTA is defined')?.passed, false)
  assert.equal(checks.find((check) => check.label === 'Brand anchors are documented')?.passed, false)
  assert.equal(checks.find((check) => check.label === 'Image references are production-ready')?.passed, false)
})
