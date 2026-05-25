import { useEffect, useMemo, useRef, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { GenerationControls } from './components/GenerationControls'
import { HistoryRail } from './components/HistoryRail'
import { JobStatus } from './components/JobStatus'
import { ModelSelector } from './components/ModelSelector'
import { PromptComposer } from './components/PromptComposer'
import { ProviderPanel } from './components/ProviderPanel'
import { SoraOptimizerPage } from './components/SoraOptimizerPage'
import { VideoPreview } from './components/VideoPreview'
import { WorkspaceShell } from './components/WorkspaceShell'
import { useGenerationHistory } from './hooks/useGenerationHistory'
import { useOpenRouterSettings } from './hooks/useOpenRouterSettings'
import { useVideoGeneration } from './hooks/useVideoGeneration'
import { useVideoModels } from './hooks/useVideoModels'
import { openrouterClient } from './services/openrouterClient'
import { mergePromptTextIntoBlocks } from './services/promptBlocks'
import { storage } from './services/storage'
import type {
  AspectRatio,
  LastSettings,
  PromptBlock,
  Resolution,
  SoraOptimizationState,
  VideoGenerationRequest,
} from './types/openrouter'

type AppRoute = 'workspace' | 'sora-optimizer'

const DEFAULT_SETTINGS: LastSettings = {
  model: '',
  duration: 8,
  resolution: '720p',
  aspect_ratio: '16:9',
  generate_audio: false,
  seed: '',
}

const getInitialSettings = () => storage.getLastSettings() ?? DEFAULT_SETTINGS

const getRouteFromLocation = (): AppRoute =>
  window.location.pathname === '/sora-optimizer' ? 'sora-optimizer' : 'workspace'

const toGenerationRequest = (
  prompt: string,
  settings: LastSettings,
  promptBlocks?: PromptBlock[],
): VideoGenerationRequest => {
  const request: VideoGenerationRequest = {
    model: settings.model.trim(),
    prompt: prompt.trim(),
    ...(promptBlocks?.length ? { promptBlocks } : {}),
    duration: settings.duration,
    resolution: settings.resolution,
    aspect_ratio: settings.aspect_ratio,
    generate_audio: settings.generate_audio,
  }

  if (settings.seed.trim()) {
    request.seed = Number(settings.seed)
  }

  return request
}

function App() {
  const { apiKey, hasApiKey, setApiKey } = useOpenRouterSettings()
  const { models, loading: loadingModels, error: modelError, reload } = useVideoModels(apiKey)
  const { history, upsertHistoryItem, clearHistory } = useGenerationHistory()
  const [route, setRoute] = useState<AppRoute>(getRouteFromLocation)
  const [settings, setSettings] = useState<LastSettings>(getInitialSettings)
  const [prompt, setPrompt] = useState('')
  const [promptBlocks, setPromptBlocks] = useState<PromptBlock[] | undefined>()
  const [improvedPrompt, setImprovedPrompt] = useState('')
  const [improving, setImproving] = useState(false)
  const [promptError, setPromptError] = useState('')
  const restoredJobRef = useRef(false)

  const { activeJob, error, isSubmitting, generate, openHistoryItem } =
    useVideoGeneration(apiKey, upsertHistoryItem)

  const selectedModel = useMemo(
    () => models.find((model) => model.id === settings.model),
    [models, settings.model],
  )

  useEffect(() => {
    const handlePopState = () => setRoute(getRouteFromLocation())
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    if (!settings.model && models[0]?.id) {
      setSettings((currentSettings) => ({ ...currentSettings, model: models[0].id }))
    }
  }, [models, settings.model])

  useEffect(() => {
    if (!selectedModel) return

    setSettings((currentSettings) => {
      const supportedDurations = selectedModel.supported_durations
      const supportedResolutions = selectedModel.supported_resolutions
      const supportedAspectRatios = selectedModel.supported_aspect_ratios
      const nextSettings = { ...currentSettings }

      if (supportedDurations?.length && !supportedDurations.includes(currentSettings.duration)) {
        nextSettings.duration = supportedDurations[0]
      }

      if (
        supportedResolutions?.length &&
        !supportedResolutions.includes(currentSettings.resolution)
      ) {
        nextSettings.resolution = supportedResolutions[0]
      }

      if (
        supportedAspectRatios?.length &&
        !supportedAspectRatios.includes(currentSettings.aspect_ratio)
      ) {
        nextSettings.aspect_ratio = supportedAspectRatios[0]
      }

      return nextSettings.duration === currentSettings.duration &&
        nextSettings.resolution === currentSettings.resolution &&
        nextSettings.aspect_ratio === currentSettings.aspect_ratio
        ? currentSettings
        : nextSettings
    })
  }, [selectedModel])

  useEffect(() => {
    storage.setLastSettings(settings)
  }, [settings])

  useEffect(() => {
    if (restoredJobRef.current || activeJob || !history.length) return

    const latestRecoverableItem = history.find((item) => item.job?.id && item.settings)
    if (!latestRecoverableItem) return

    restoredJobRef.current = true
    openHistoryItem(latestRecoverableItem)
    setPrompt(latestRecoverableItem.prompt)
    setPromptBlocks(latestRecoverableItem.settings.promptBlocks)
    setSettings({
      model: latestRecoverableItem.settings.model,
      duration: latestRecoverableItem.settings.duration,
      resolution: latestRecoverableItem.settings.resolution,
      aspect_ratio: latestRecoverableItem.settings.aspect_ratio,
      generate_audio: latestRecoverableItem.settings.generate_audio,
      seed: latestRecoverableItem.settings.seed ? String(latestRecoverableItem.settings.seed) : '',
    })
  }, [activeJob, history, openHistoryItem])

  const generationRequest = useMemo(
    () => toGenerationRequest(prompt, settings, promptBlocks),
    [prompt, promptBlocks, settings],
  )

  const canGenerate =
    hasApiKey && Boolean(generationRequest.model) && Boolean(generationRequest.prompt)

  const updateSettings = <Key extends keyof LastSettings>(
    key: Key,
    value: LastSettings[Key],
  ) => {
    setSettings((currentSettings) => ({ ...currentSettings, [key]: value }))
  }

  const handleGenerate = () => {
    void generate(generationRequest)
  }

  const navigate = (nextRoute: AppRoute) => {
    const nextPath = nextRoute === 'sora-optimizer' ? '/sora-optimizer' : '/'

    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath)
    }

    setRoute(nextRoute)
  }

  const applySoraOptimization = (draft: SoraOptimizationState) => {
    const nextPrompt = draft.optimizedPrompt || draft.sourcePrompt
    setPrompt(nextPrompt)
    setPromptBlocks(
      draft.promptBlocks?.length
        ? mergePromptTextIntoBlocks(draft.promptBlocks, nextPrompt)
        : undefined,
    )
    setImprovedPrompt('')
    setPromptError('')
    setSettings({
      model: draft.targetModel,
      duration: draft.duration,
      resolution: draft.resolution,
      aspect_ratio: draft.aspectRatio,
      generate_audio: draft.generateAudio,
      seed: '',
    })
    navigate('workspace')
  }

  const handleImprovePrompt = async () => {
    if (!apiKey.trim() || !prompt.trim()) return

    setImproving(true)
    setPromptError('')

    try {
      const nextPrompt = await openrouterClient.improvePrompt(apiKey, prompt)
      setImprovedPrompt(nextPrompt)
    } catch (improveError) {
      setPromptError(
        improveError instanceof Error
          ? improveError.message
          : 'Unable to improve prompt.',
      )
    } finally {
      setImproving(false)
    }
  }

  if (route === 'sora-optimizer') {
    return (
      <SoraOptimizerPage
        apiKey={apiKey}
        hasApiKey={hasApiKey}
        models={models}
        loadingModels={loadingModels}
        modelError={modelError}
        onApiKeyChange={setApiKey}
        onReloadModels={reload}
        onBackToWorkspace={() => navigate('workspace')}
        onApplyToWorkspace={applySoraOptimization}
        activeJob={activeJob}
        generationError={error}
        isSubmitting={isSubmitting}
        onGenerateVideo={generate}
      />
    )
  }

  return (
    <WorkspaceShell
      canGenerate={canGenerate}
      isSubmitting={isSubmitting}
      onGenerate={handleGenerate}
      navActions={
        <button className="ghost-button" type="button" onClick={() => navigate('sora-optimizer')}>
          <SlidersHorizontal size={16} />
          Sora optimizer
        </button>
      }
      sidebar={
        <>
          <ProviderPanel
            apiKey={apiKey}
            hasApiKey={hasApiKey}
            loadingModels={loadingModels}
            modelError={modelError}
            onApiKeyChange={setApiKey}
            onReloadModels={reload}
          />
          <ModelSelector
            models={models}
            selectedModel={settings.model}
            loading={loadingModels}
            onModelChange={(model) => updateSettings('model', model)}
            onReload={reload}
          />
          <HistoryRail
            history={history}
            onOpenItem={(item) => {
              setPrompt(item.prompt)
              setPromptBlocks(item.settings.promptBlocks)
              setSettings({
                model: item.settings.model,
                duration: item.settings.duration,
                resolution: item.settings.resolution,
                aspect_ratio: item.settings.aspect_ratio,
                generate_audio: item.settings.generate_audio,
                seed: item.settings.seed ? String(item.settings.seed) : '',
              })
              openHistoryItem(item)
            }}
            onClearHistory={clearHistory}
          />
        </>
      }
      main={
        <>
          <PromptComposer
            prompt={prompt}
            improvedPrompt={improvedPrompt}
            improving={improving}
            canImprove={hasApiKey && Boolean(prompt.trim())}
            onPromptChange={(nextPrompt) => {
              setPrompt(nextPrompt)
              setPromptBlocks(undefined)
              setPromptError('')
            }}
            onUseImproved={() => {
              setPrompt(improvedPrompt)
              setPromptBlocks(undefined)
              setImprovedPrompt('')
            }}
            onImprovePrompt={handleImprovePrompt}
          />
          {promptError ? <div className="inline-state error">{promptError}</div> : null}
          <VideoPreview job={activeJob} apiKey={apiKey} />
        </>
      }
      controls={
        <>
          <GenerationControls
            duration={settings.duration}
            resolution={settings.resolution}
            aspectRatio={settings.aspect_ratio}
            generateAudio={settings.generate_audio}
            seed={settings.seed}
            supportedDurations={selectedModel?.supported_durations}
            supportedResolutions={selectedModel?.supported_resolutions}
            supportedAspectRatios={selectedModel?.supported_aspect_ratios}
            onDurationChange={(duration) => updateSettings('duration', duration)}
            onResolutionChange={(resolution: Resolution) =>
              updateSettings('resolution', resolution)
            }
            onAspectRatioChange={(aspectRatio: AspectRatio) =>
              updateSettings('aspect_ratio', aspectRatio)
            }
            onGenerateAudioChange={(generateAudio) =>
              updateSettings('generate_audio', generateAudio)
            }
            onSeedChange={(seed) => updateSettings('seed', seed)}
          />
          <JobStatus job={activeJob} error={error} isSubmitting={isSubmitting} />
        </>
      }
    />
  )
}

export default App
