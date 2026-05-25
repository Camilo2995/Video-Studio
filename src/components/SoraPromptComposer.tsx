import { ArrowDown, ArrowUp, ImageIcon, RefreshCw, Trash2 } from 'lucide-react'
import type { ClipboardEvent } from 'react'
import { useRef } from 'react'
import {
  createImageBlock,
  createTextBlock,
  insertImageIntoTextBlock,
  insertPromptBlockAfter,
  movePromptBlock,
  removePromptBlock,
} from '../services/promptBlocks'
import { uploadClient } from '../services/uploadClient'
import type {
  PromptBlock,
  PromptImageBlock,
  PromptImageInfluenceStrength,
  PromptImageProviderUse,
  PromptImageRole,
} from '../types/openrouter'

interface SoraPromptComposerProps {
  blocks: PromptBlock[]
  onBlocksChange: (
    updater: (blocks: PromptBlock[]) => PromptBlock[],
    options?: { clearResult?: boolean },
  ) => void
}

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

const getImageFiles = (clipboardData: DataTransfer) =>
  Array.from(clipboardData.items)
    .filter((item) => item.kind === 'file' && IMAGE_TYPES.includes(item.type))
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file))

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export const SoraPromptComposer = ({
  blocks,
  onBlocksChange,
}: SoraPromptComposerProps) => {
  const filesRef = useRef(new Map<string, File>())

  const uploadImage = async (block: PromptImageBlock, file: File) => {
    filesRef.current.set(block.id, file)

    try {
      const upload = await uploadClient.uploadImage(file)
      onBlocksChange(
        (currentBlocks) =>
          currentBlocks.map((currentBlock) =>
            currentBlock.id === block.id && currentBlock.type === 'image'
              ? {
                  ...currentBlock,
                  key: upload.key,
                  uploadedUrl: upload.url,
                  previewUrl: upload.url,
                  mime: upload.mime,
                  size: upload.size,
                  status: 'uploaded',
                  error: undefined,
                }
              : currentBlock,
          ),
        { clearResult: false },
      )
    } catch (error) {
      onBlocksChange(
        (currentBlocks) =>
          currentBlocks.map((currentBlock) =>
            currentBlock.id === block.id && currentBlock.type === 'image'
              ? {
                  ...currentBlock,
                  status: 'error',
                  error: error instanceof Error ? error.message : 'Upload failed.',
                }
              : currentBlock,
          ),
        { clearResult: false },
      )
    }
  }

  const retryUpload = (block: PromptImageBlock) => {
    const file = filesRef.current.get(block.id)
    if (!file) return

    onBlocksChange(
      (currentBlocks) =>
        currentBlocks.map((currentBlock) =>
          currentBlock.id === block.id && currentBlock.type === 'image'
            ? { ...currentBlock, status: 'uploading', error: undefined }
            : currentBlock,
        ),
      { clearResult: false },
    )
    void uploadImage(block, file)
  }

  const handlePaste = (
    event: ClipboardEvent<HTMLTextAreaElement>,
    blockId: string,
  ) => {
    const files = getImageFiles(event.clipboardData)
    if (!files.length) return

    event.preventDefault()
    const textarea = event.currentTarget
    let previousImageBlockId = ''
    let insertionOffset = textarea.selectionStart ?? textarea.value.length

    files.forEach((file) => {
      const imageBlock = createImageBlock(file, URL.createObjectURL(file))
      const afterImageBlockId = previousImageBlockId
      const offset = insertionOffset
      onBlocksChange((currentBlocks) =>
        afterImageBlockId
          ? insertPromptBlockAfter(currentBlocks, afterImageBlockId, imageBlock)
          : insertImageIntoTextBlock(currentBlocks, blockId, offset, imageBlock),
      )
      previousImageBlockId = imageBlock.id
      insertionOffset = 0
      void uploadImage(imageBlock, file)
    })
  }

  const updateText = (blockId: string, content: string) => {
    onBlocksChange((currentBlocks) =>
      currentBlocks.map((block) =>
        block.id === blockId && block.type === 'text' ? { ...block, content } : block,
      ),
    )
  }

  const updateImageRole = (blockId: string, role: PromptImageRole) => {
    onBlocksChange((currentBlocks) =>
      currentBlocks.map((block) =>
        block.id === blockId && block.type === 'image'
          ? {
              ...block,
              role,
              providerUse:
                role === 'first_frame' || role === 'last_frame'
                  ? role
                  : block.providerUse === 'first_frame' || block.providerUse === 'last_frame'
                    ? 'input_reference'
                    : block.providerUse,
            }
          : block,
      ),
    )
  }

  const updateProviderUse = (blockId: string, providerUse: PromptImageProviderUse) => {
    onBlocksChange((currentBlocks) =>
      currentBlocks.map((block) =>
        block.id === blockId && block.type === 'image'
          ? {
              ...block,
              providerUse,
              role:
                providerUse === 'first_frame' || providerUse === 'last_frame'
                  ? providerUse
                  : block.role,
            }
          : block,
      ),
    )
  }

  const updateImageMetadata = (
    blockId: string,
    metadata: Partial<Pick<
      PromptImageBlock,
      'sceneIntent' | 'replicateElements' | 'avoidElements' | 'influenceStrength'
    >>,
  ) => {
    onBlocksChange((currentBlocks) =>
      currentBlocks.map((block) =>
        block.id === blockId && block.type === 'image' ? { ...block, ...metadata } : block,
      ),
    )
  }

  const getImageSequence = (blockId: string) =>
    blocks.filter((block) => block.type === 'image').findIndex((block) => block.id === blockId)

  const moveImage = (blockId: string, direction: 'up' | 'down') => {
    onBlocksChange((currentBlocks) => movePromptBlock(currentBlocks, blockId, direction))
  }

  return (
    <div className="ordered-composer">
      {blocks.map((block, index) => {
        if (block.type === 'text') {
          return (
            <textarea
              key={block.id}
              className="prompt-input optimizer-prompt ordered-text-block"
              value={block.content}
              placeholder={
                index === 0
                  ? 'Paste images directly before or after text. Example: a premium product reveal, macro close-up, slow orbit, practical reflections...'
                  : 'Continue the prompt after this image...'
              }
              onChange={(event) => updateText(block.id, event.target.value)}
              onPaste={(event) => handlePaste(event, block.id)}
            />
          )
        }

        const imageSequence = getImageSequence(block.id)
        const imageCount = blocks.filter((currentBlock) => currentBlock.type === 'image').length

        return (
          <div className="prompt-image-block" key={block.id}>
            <div className="prompt-image-preview">
              <img src={block.previewUrl} alt="Sora visual reference" />
              <span className={`upload-pill ${block.status}`}>
                {block.status === 'uploaded'
                  ? 'Uploaded'
                  : block.status === 'uploading'
                    ? 'Uploading'
                    : 'Upload failed'}
              </span>
            </div>
            <div className="prompt-image-meta">
              <div className="prompt-image-sequence">
                <span>
                  <ImageIcon size={14} />
                  Image {imageSequence + 1} of {imageCount}
                </span>
              </div>
              <span>
                <ImageIcon size={14} />
                {block.mime || 'image'} · {formatBytes(block.size)}
              </span>
              {block.error ? <small>{block.error}</small> : null}
              <div className="prompt-image-actions">
                <label>
                  <span>Provider send</span>
                  <select
                    value={
                      block.providerUse ??
                      (block.role === 'first_frame' || block.role === 'last_frame'
                        ? block.role
                        : 'input_reference')
                    }
                    onChange={(event) =>
                      updateProviderUse(block.id, event.target.value as PromptImageProviderUse)
                    }
                  >
                    <option value="input_reference">Input reference</option>
                    <option value="first_frame">First frame</option>
                    <option value="last_frame">Last frame</option>
                    <option value="prompt_only">Prompt only</option>
                  </select>
                </label>
                <label>
                  <span>Prompt role</span>
                  <select
                    value={block.role}
                    onChange={(event) =>
                      updateImageRole(block.id, event.target.value as PromptImageRole)
                    }
                  >
                    <option value="reference">Reference</option>
                    <option value="first_frame">Opening anchor</option>
                    <option value="last_frame">Ending anchor</option>
                  </select>
                </label>
                <label>
                  <span>Influence</span>
                  <select
                    value={block.influenceStrength ?? 'strong'}
                    onChange={(event) =>
                      updateImageMetadata(block.id, {
                        influenceStrength: event.target.value as PromptImageInfluenceStrength,
                      })
                    }
                  >
                    <option value="strong">Strong</option>
                    <option value="medium">Medium</option>
                    <option value="light">Light</option>
                  </select>
                </label>
                <button
                  className="icon-button"
                  type="button"
                  title="Move image earlier"
                  disabled={index === 0}
                  onClick={() => moveImage(block.id, 'up')}
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  title="Move image later"
                  disabled={index === blocks.length - 1}
                  onClick={() => moveImage(block.id, 'down')}
                >
                  <ArrowDown size={15} />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  title="Retry upload"
                  disabled={block.status !== 'error' || !filesRef.current.has(block.id)}
                  onClick={() => retryUpload(block)}
                >
                  <RefreshCw size={15} />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  title="Remove image"
                  onClick={() =>
                    onBlocksChange((currentBlocks) =>
                      removePromptBlock(currentBlocks, block.id),
                    )
                  }
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <label className="field compact-field">
                <span>Scene intent</span>
                <input
                  className="solo-input"
                  value={block.sceneIntent ?? ''}
                  placeholder="Example: premium hero reveal, closing CTA frame"
                  onChange={(event) =>
                    updateImageMetadata(block.id, { sceneIntent: event.target.value })
                  }
                />
              </label>
              <label className="field compact-field">
                <span>Replicate from image</span>
                <textarea
                  className="solo-input mini-textarea"
                  value={block.replicateElements ?? ''}
                  placeholder="Product silhouette, material, palette, logo placement, lighting..."
                  onChange={(event) =>
                    updateImageMetadata(block.id, { replicateElements: event.target.value })
                  }
                />
              </label>
              <label className="field compact-field">
                <span>Avoid copying</span>
                <input
                  className="solo-input"
                  value={block.avoidElements ?? ''}
                  placeholder="Background clutter, unwanted props, wrong text, people..."
                  onChange={(event) =>
                    updateImageMetadata(block.id, { avoidElements: event.target.value })
                  }
                />
              </label>
            </div>
          </div>
        )
      })}
      {blocks[blocks.length - 1]?.type === 'image' ? (
        <button
          className="text-button add-text-block"
          type="button"
          onClick={() => onBlocksChange((currentBlocks) => [...currentBlocks, createTextBlock('')])}
        >
          Add text after image
        </button>
      ) : null}
    </div>
  )
}
