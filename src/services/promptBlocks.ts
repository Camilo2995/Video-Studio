import type { PromptBlock, PromptImageBlock, PromptTextBlock } from '../types/openrouter'

export interface VideoPromptPayload {
  prompt: string
  input_references?: Array<{
    type: 'image_url'
    image_url: {
      url: string
    }
  }>
  frame_images?: Array<{
    type: 'image_url'
    image_url: {
      url: string
    }
    frame_type: 'first_frame' | 'last_frame'
  }>
}

export const MAX_INPUT_REFERENCE_IMAGES = 1

export type OptimizerContentPart =
  | {
      type: 'text'
      text: string
    }
  | {
      type: 'image_url'
      image_url: {
        url: string
      }
    }

export interface StoryboardScene {
  id: string
  label: string
  text: string
  imageLabels: string[]
  referenceNotes: string[]
}

export interface StoryboardCompilation {
  scenes: StoryboardScene[]
  prompt: string
  referenceMap: string[]
}

const makeBlockId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `block-${Date.now()}-${Math.random().toString(16).slice(2)}`

export const createTextBlock = (content = ''): PromptTextBlock => ({
  id: makeBlockId(),
  type: 'text',
  content,
})

export const createImageBlock = (
  file: Pick<File, 'type' | 'size'>,
  previewUrl: string,
): PromptImageBlock => ({
  id: makeBlockId(),
  type: 'image',
  previewUrl,
  mime: file.type,
  size: file.size,
  status: 'uploading',
  role: 'reference',
  influenceStrength: 'strong',
})

export const blocksFromText = (prompt: string): PromptBlock[] => [
  createTextBlock(prompt),
]

export const ensurePromptBlocks = (
  sourcePrompt: string,
  blocks: PromptBlock[] | undefined,
): PromptBlock[] => {
  if (blocks?.length) return blocks
  return blocksFromText(sourcePrompt)
}

export const blocksToText = (blocks: PromptBlock[]) =>
  blocks
    .filter((block): block is PromptTextBlock => block.type === 'text')
    .map((block) => block.content)
    .join('\n\n')
    .trim()

export const getImageBlocks = (blocks: PromptBlock[]) =>
  blocks.filter((block): block is PromptImageBlock => block.type === 'image')

const toProviderImageUrl = (url: string) => {
  if (!url || /^https?:\/\//i.test(url)) return url
  if (typeof window === 'undefined') return url
  return new URL(url, window.location.origin).href
}

export const hasImageUploadBlockers = (blocks: PromptBlock[]) =>
  getImageBlocks(blocks).some(
    (block) => block.status !== 'uploaded' || !block.uploadedUrl,
  )

export const insertImageIntoTextBlock = (
  blocks: PromptBlock[],
  textBlockId: string,
  offset: number,
  imageBlock: PromptImageBlock,
): PromptBlock[] => {
  const index = blocks.findIndex((block) => block.id === textBlockId)

  if (index === -1 || blocks[index]?.type !== 'text') {
    return [...blocks, imageBlock, createTextBlock('')]
  }

  const textBlock = blocks[index] as PromptTextBlock
  const safeOffset = Math.max(0, Math.min(offset, textBlock.content.length))
  const before = textBlock.content.slice(0, safeOffset)
  const after = textBlock.content.slice(safeOffset)
  const nextBlocks = [
    ...blocks.slice(0, index),
    ...(before ? [{ ...textBlock, content: before }] : []),
    imageBlock,
    ...(after ? [{ ...textBlock, id: makeBlockId(), content: after }] : []),
    ...blocks.slice(index + 1),
  ]

  return nextBlocks.length ? nextBlocks : [imageBlock, createTextBlock('')]
}

export const removePromptBlock = (blocks: PromptBlock[], blockId: string) => {
  const nextBlocks = blocks.filter((block) => block.id !== blockId)
  return nextBlocks.length ? nextBlocks : [createTextBlock('')]
}

export const movePromptBlock = (
  blocks: PromptBlock[],
  blockId: string,
  direction: 'up' | 'down',
) => {
  const index = blocks.findIndex((block) => block.id === blockId)
  const targetIndex = direction === 'up' ? index - 1 : index + 1

  if (index < 0 || targetIndex < 0 || targetIndex >= blocks.length) return blocks

  const nextBlocks = [...blocks]
  const block = nextBlocks[index]
  const targetBlock = nextBlocks[targetIndex]
  if (!block || !targetBlock) return blocks

  nextBlocks[index] = targetBlock
  nextBlocks[targetIndex] = block
  return nextBlocks
}

export const mergePromptTextIntoBlocks = (blocks: PromptBlock[], prompt: string) => {
  let wroteText = false
  const nextBlocks = blocks.map((block) => {
    if (block.type !== 'text') return block
    if (wroteText) return { ...block, content: '' }
    wroteText = true
    return { ...block, content: prompt }
  })

  return wroteText ? nextBlocks : [createTextBlock(prompt), ...blocks]
}

export const insertPromptBlockAfter = (
  blocks: PromptBlock[],
  afterBlockId: string,
  nextBlock: PromptBlock,
) => {
  const index = blocks.findIndex((block) => block.id === afterBlockId)
  if (index === -1) return [...blocks, nextBlock]
  return [...blocks.slice(0, index + 1), nextBlock, ...blocks.slice(index + 1)]
}

export const getOrderedImageLabel = (imageIndex: number, role: PromptImageBlock['role']) => {
  if (role === 'first_frame') return `Frame image ${imageIndex} (first frame)`
  if (role === 'last_frame') return `Frame image ${imageIndex} (last frame)`
  return `Reference image ${imageIndex}`
}

const getImageProviderUse = (block: PromptImageBlock) => {
  if (block.providerUse) return block.providerUse
  if (block.role === 'first_frame') return 'first_frame'
  if (block.role === 'last_frame') return 'last_frame'
  return 'input_reference'
}

const getImageRoleInstruction = (block: PromptImageBlock) => {
  if (block.role === 'first_frame') {
    return 'Use as the opening frame anchor; preserve composition as much as the model allows.'
  }

  if (block.role === 'last_frame') {
    return 'Use as the intended ending frame anchor; guide the sequence toward this composition.'
  }

  if (getImageProviderUse(block) === 'prompt_only') {
    return 'Use the written description only; this image is not attached to the provider payload.'
  }

  return 'Use as strong design inspiration at this exact point, not an exact scene guarantee.'
}

export const getImageReferenceNote = (imageIndex: number, block: PromptImageBlock) => {
  const label = getOrderedImageLabel(imageIndex, block.role)
  const influence = block.influenceStrength ?? 'strong'
  const replicate =
    block.replicateElements?.trim() ||
    'product silhouette, materials, palette, logo placement, typography style, set design, lighting, camera angle, and mood'
  const avoid = block.avoidElements?.trim()
  const intent = block.sceneIntent?.trim()
  const details = [
    `${label}: ${influence} visual anchor.`,
    getImageRoleInstruction(block),
    intent ? `Scene intent: ${intent}.` : '',
    `Replicate: ${replicate}.`,
    avoid ? `Avoid: ${avoid}.` : '',
  ].filter(Boolean)

  return `[${details.join(' ')}]`
}

export const compilePromptBlocksToStoryboard = (
  blocks: PromptBlock[] | undefined,
  fallbackPrompt: string,
): StoryboardCompilation => {
  const safeBlocks = blocks?.length ? blocks : blocksFromText(fallbackPrompt)
  const scenes: StoryboardScene[] = []
  const referenceMap: string[] = []
  let currentText: string[] = []
  let currentImages: string[] = []
  let currentNotes: string[] = []
  let imageIndex = 0

  const flushScene = () => {
    const text = currentText.join('\n').trim()
    if (!text && !currentImages.length) return

    const sceneNumber = scenes.length + 1
    scenes.push({
      id: `scene-${sceneNumber}`,
      label: `Scene ${sceneNumber}`,
      text,
      imageLabels: currentImages,
      referenceNotes: currentNotes,
    })

    currentText = []
    currentImages = []
    currentNotes = []
  }

  safeBlocks.forEach((block) => {
    if (block.type === 'text') {
      const content = block.content.trim()
      if (content) currentText.push(content)
      return
    }

    imageIndex += 1
    const label = getOrderedImageLabel(imageIndex, block.role)
    const note = getImageReferenceNote(imageIndex, block)
    currentImages.push(label)
    currentNotes.push(note)
    referenceMap.push(`${label} -> ${note}`)
    flushScene()
  })

  flushScene()

  if (!scenes.length && fallbackPrompt.trim()) {
    scenes.push({
      id: 'scene-1',
      label: 'Scene 1',
      text: fallbackPrompt.trim(),
      imageLabels: [],
      referenceNotes: [],
    })
  }

  const prompt = scenes
    .map((scene) => {
      const parts = [
        `${scene.label}: ${scene.text || 'Use the adjacent visual reference as the scene anchor.'}`,
        ...scene.referenceNotes,
      ]
      return parts.join('\n')
    })
    .join('\n\n')
    .trim()

  return { scenes, prompt, referenceMap }
}

export const serializePromptBlocksForVideo = (
  blocks: PromptBlock[] | undefined,
  fallbackPrompt: string,
): VideoPromptPayload => {
  if (!blocks?.length) return { prompt: fallbackPrompt.trim() }

  const storyboard = compilePromptBlocksToStoryboard(blocks, fallbackPrompt)
  const promptSegments: string[] = [storyboard.prompt].filter(Boolean)
  const input_references: NonNullable<VideoPromptPayload['input_references']> = []
  const frame_images: NonNullable<VideoPromptPayload['frame_images']> = []
  let imageIndex = 0

  blocks.forEach((block) => {
    if (block.type === 'text') {
      return
    }

    if (!block.uploadedUrl || block.status !== 'uploaded') return

    imageIndex += 1
    const imagePayload = {
      type: 'image_url' as const,
      image_url: {
        url: toProviderImageUrl(block.uploadedUrl),
      },
    }

    const providerUse = getImageProviderUse(block)

    if (providerUse === 'first_frame' || providerUse === 'last_frame') {
      frame_images.push({
        ...imagePayload,
        frame_type: providerUse,
      })
      return
    }

    if (providerUse === 'input_reference' && input_references.length < MAX_INPUT_REFERENCE_IMAGES) {
      input_references.push(imagePayload)
    }
  })

  return {
    prompt: (promptSegments.join('\n\n').trim() || fallbackPrompt.trim()),
    ...(input_references.length ? { input_references } : {}),
    ...(frame_images.length ? { frame_images } : {}),
  }
}

export const buildOptimizerContentParts = (
  blocks: PromptBlock[] | undefined,
  fallbackPrompt: string,
  context: Record<string, unknown>,
): OptimizerContentPart[] => {
  if (!blocks?.length) {
    return [
      {
        type: 'text',
        text: JSON.stringify({
          ...context,
          prompt: fallbackPrompt,
        }),
      },
    ]
  }

  const parts: OptimizerContentPart[] = []
  let imageIndex = 0
  const manifest = blocks.map((block) => {
    if (block.type === 'text') {
      return {
        type: 'text',
        chars: block.content.length,
        preview: block.content.slice(0, 120),
      }
    }

    imageIndex += 1
    return {
      type: 'image',
      label: getOrderedImageLabel(imageIndex, block.role),
      role: block.role,
      uploaded: block.status === 'uploaded' && Boolean(block.uploadedUrl),
    }
  })

  parts.push({
    type: 'text',
    text: JSON.stringify({
      ...context,
      prompt: blocksToText(blocks) || fallbackPrompt,
      compiledStoryboard: compilePromptBlocksToStoryboard(blocks, fallbackPrompt),
      orderedManifest: manifest,
      instruction:
        'Respect the orderedManifest and compiledStoryboard. Images are direct design inspiration at their exact prompt position, not exact scene guarantees unless marked first_frame or last_frame.',
    }),
  })

  imageIndex = 0
  blocks.forEach((block) => {
    if (block.type === 'text') {
      if (block.content.trim()) {
        parts.push({
          type: 'text',
          text: block.content,
        })
      }
      return
    }

    if (!block.uploadedUrl || block.status !== 'uploaded') return

    imageIndex += 1
    parts.push({
      type: 'text',
      text: getOrderedImageLabel(imageIndex, block.role),
    })
    parts.push({
      type: 'image_url',
      image_url: {
        url: toProviderImageUrl(block.uploadedUrl),
      },
    })
  })

  return parts
}
