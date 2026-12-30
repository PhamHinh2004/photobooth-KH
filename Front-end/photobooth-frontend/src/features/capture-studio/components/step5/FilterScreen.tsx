import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '@/shared/i18n'
import type { Frame, FilterPreset, PhotoEditorDraft, PhotoSticker } from '@/shared/types/capture.types'
import { removeBackground } from '@imgly/background-removal'
import PhotoComposer from '../PhotoComposer'
import { preloadSkinRetouch } from './skinRetouch'
import filtersData from '@/shared/data/filters.json'

const FILTER_PRESETS = filtersData as FilterPreset[]
type FontCategory = 'Sans serif' | 'Serif' | 'Handwriting' | 'Display'
type FontCategoryFilter = 'all' | FontCategory

const GOOGLE_FONTS: { name: string; category: FontCategory }[] = [
  { name: 'Be Vietnam Pro', category: 'Sans serif' },
  { name: 'Roboto', category: 'Sans serif' },
  { name: 'Montserrat', category: 'Sans serif' },
  { name: 'Poppins', category: 'Sans serif' },
  { name: 'Nunito', category: 'Sans serif' },
  { name: 'Quicksand', category: 'Sans serif' },
  { name: 'Lato', category: 'Sans serif' },
  { name: 'Inter', category: 'Sans serif' },
  { name: 'DM Sans', category: 'Sans serif' },
  { name: 'Outfit', category: 'Sans serif' },
  { name: 'Josefin Sans', category: 'Sans serif' },
  { name: 'Playfair Display', category: 'Serif' },
  { name: 'Lora', category: 'Serif' },
  { name: 'Merriweather', category: 'Serif' },
  { name: 'Cormorant Garamond', category: 'Serif' },
  { name: 'Bodoni Moda', category: 'Serif' },
  { name: 'DM Serif Display', category: 'Serif' },
  { name: 'Dancing Script', category: 'Handwriting' },
  { name: 'Pacifico', category: 'Handwriting' },
  { name: 'Caveat', category: 'Handwriting' },
  { name: 'Great Vibes', category: 'Handwriting' },
  { name: 'Sacramento', category: 'Handwriting' },
  { name: 'Satisfy', category: 'Handwriting' },
  { name: 'Lobster', category: 'Display' },
  { name: 'Bungee', category: 'Display' },
  { name: 'Righteous', category: 'Display' },
  { name: 'Bebas Neue', category: 'Display' },
  { name: 'Abril Fatface', category: 'Display' },
  { name: 'Fredoka', category: 'Display' },
  { name: 'Lilita One', category: 'Display' },
]
const FONT_CATEGORIES: FontCategoryFilter[] = ['all', 'Sans serif', 'Serif', 'Handwriting', 'Display']
const FONT_SAMPLE = 'Aa Bb 123'
const googleFontLoads = new Map<string, Promise<void>>()

function loadGoogleFont(fontFamily: string): Promise<void> {
  const cached = googleFontLoads.get(fontFamily)
  if (cached) return cached

  const load = new Promise<void>((resolve, reject) => {
    const link = document.createElement('link')
    const family = encodeURIComponent(fontFamily).replace(/%20/g, '+')
    link.rel = 'stylesheet'
    link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`
    link.onload = () => {
      void document.fonts.load(`700 24px "${fontFamily}"`, FONT_SAMPLE).then(() => resolve(), reject)
    }
    link.onerror = () => reject(new Error(i18n.t('studioFull.step5.fontLoadError', { fontFamily })))
    document.head.appendChild(link)
  })
  googleFontLoads.set(fontFamily, load)
  void load.catch(() => googleFontLoads.delete(fontFamily))
  return load
}

interface IconifyIconData {
  body: string
  width?: number
  height?: number
}

interface IconifyCollectionData {
  width?: number
  height?: number
  icons?: Record<string, IconifyIconData>
}

const iconImageCache = new Map<string, string>()
const missingIconCache = new Set<string>()

function createIconDataUrl(icon: IconifyIconData, width = 32, height = 32) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${icon.width ?? width}" height="${icon.height ?? height}" viewBox="0 0 ${icon.width ?? width} ${icon.height ?? height}">${icon.body}</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/* ─── 4 Curated Icon Styles requested by User + Custom Creator ─── */
export type IconStyleTab = 'retro-groovy' | 'isometric' | 'hand-drawn' | '3d-depth' | 'custom'

interface StyleDefinition {
  id: IconStyleTab
  labelKey: string
  icon: string
  badgeKey: string
  descriptionKey: string
  searchKeywords: string
  defaultIcons: string[]
}

const ICON_STYLES: StyleDefinition[] = [
  {
    id: 'retro-groovy',
    labelKey: 'studioFull.step5.stickers.styles.retro-groovy.label',
    icon: '🪩',
    badgeKey: 'studioFull.step5.stickers.styles.retro-groovy.badge',
    descriptionKey: 'studioFull.step5.stickers.styles.retro-groovy.desc',
    searchKeywords: 'flower,daisy,peace,disco,rainbow,retro,sunflower,cherries,mushroom',
    defaultIcons: [
      'fluent-emoji:sunflower',
      'fluent-emoji:blossom',
      'fluent-emoji:cherry-blossom',
      'fluent-emoji:rainbow',
      'fluent-emoji:sparkles',
      'fluent-emoji:mirror-ball',
      'fluent-emoji:victory-hand',
      'fluent-emoji:love-you-gesture',
      'fluent-emoji:roller-skate',
      'fluent-emoji:musical-note',
      'fluent-emoji:radio',
      'fluent-emoji:headphone',
      'fluent-emoji:cherries',
      'fluent-emoji:mushroom',
      'fluent-emoji:smiling-face-with-sunglasses',
      'fluent-emoji:partying-face',
      'fluent-emoji:heart-on-fire',
      'fluent-emoji:sparkling-heart',
      'fluent-emoji:kiss-mark',
      'fluent-emoji:lipstick',
      'fluent-emoji:magic-wand',
      'fluent-emoji:guitar',
      'fluent-emoji:video-game',
      'fluent-emoji:fire',
      'fluent-emoji:hibiscus',
      'fluent-emoji:crown',
      'fluent-emoji:ring',
      'fluent-emoji:lollipop',
      'fluent-emoji:butterfly',
      'fluent-emoji:glowing-star',
    ],
  },
  {
    id: 'isometric',
    labelKey: 'studioFull.step5.stickers.styles.isometric.label',
    icon: '📐',
    badgeKey: 'studioFull.step5.stickers.styles.isometric.badge',
    descriptionKey: 'studioFull.step5.stickers.styles.isometric.desc',
    searchKeywords: 'cube,box,computer,isometric,house,arcade,gaming,building',
    defaultIcons: [
      'fluent-emoji:brick',
      'fluent-emoji:puzzle-piece',
      'fluent-emoji:package',
      'fluent-emoji:desktop-computer',
      'fluent-emoji:laptop',
      'fluent-emoji:joystick',
      'fluent-emoji:video-game',
      'fluent-emoji:keyboard',
      'fluent-emoji:printer',
      'fluent-emoji:toolbox',
      'fluent-emoji:gear',
      'fluent-emoji:house-with-garden',
      'fluent-emoji:office-building',
      'fluent-emoji:bank',
      'fluent-emoji:japanese-castle',
      'fluent-emoji:stadium',
      'fluent-emoji:ferris-wheel',
      'fluent-emoji:roller-coaster',
      'fluent-emoji:rocket',
      'fluent-emoji:automobile',
      'fluent-emoji:delivery-truck',
      'fluent-emoji:locomotive',
      'fluent-emoji:tent',
      'fluent-emoji:shopping-cart',
      'fluent-emoji:compass',
      'fluent-emoji:flying-saucer',
      'fluent-emoji:convenience-store',
      'fluent-emoji:factory',
      'fluent-emoji:carousel-horse',
      'fluent-emoji:books',
    ],
  },
  {
    id: 'hand-drawn',
    labelKey: 'studioFull.step5.stickers.styles.hand-drawn.label',
    icon: '✏️',
    badgeKey: 'studioFull.step5.stickers.styles.hand-drawn.badge',
    descriptionKey: 'studioFull.step5.stickers.styles.hand-drawn.desc',
    searchKeywords: 'crayon,drawing,pencil,doodle,sketch,sticker,note',
    defaultIcons: [
      'streamline-freehand-color:color-crayon',
      'streamline-freehand-color:color-brush-1',
      'streamline-freehand-color:color-palette',
      'streamline-freehand-color:design-process-draw-pen',
      'streamline-freehand-color:color-spray',
      'streamline-freehand-color:design-tool-brush-ruler',
      'openmoji:pushpin',
      'openmoji:heart-decoration',
      'openmoji:bookmark',
      'openmoji:spiral-notepad',
      'openmoji:label',
      'openmoji:speech-balloon',
      'openmoji:sparkles',
      'openmoji:smiling-face-with-smiling-eyes',
      'openmoji:cat-face',
      'openmoji:dog-face',
      'openmoji:rabbit-face',
      'openmoji:cherry-blossom',
      'openmoji:tulip',
      'openmoji:sunflower',
      'openmoji:star',
      'openmoji:heart-suit',
      'openmoji:camera',
      'openmoji:artist-palette',
      'openmoji:sparkling-heart',
      'openmoji:party-popper',
      'openmoji:wrapped-gift',
      'openmoji:balloon',
      'openmoji:shooting-star',
      'openmoji:rainbow',
    ],
  },
  {
    id: '3d-depth',
    labelKey: 'studioFull.step5.stickers.styles.3d-depth.label',
    icon: '✨',
    badgeKey: 'studioFull.step5.stickers.styles.3d-depth.badge',
    descriptionKey: 'studioFull.step5.stickers.styles.3d-depth.desc',
    searchKeywords: '3d,glossy,heart,star,gift,camera,fire,crown,diamond',
    defaultIcons: [
      'fluent-emoji:red-heart',
      'fluent-emoji:sparkles',
      'fluent-emoji:fire',
      'fluent-emoji:smiling-face-with-heart-eyes',
      'fluent-emoji:star',
      'fluent-emoji:crown',
      'fluent-emoji:gem-stone',
      'fluent-emoji:party-popper',
      'fluent-emoji:wrapped-gift',
      'fluent-emoji:balloon',
      'fluent-emoji:camera-with-flash',
      'fluent-emoji:lollipop',
      'fluent-emoji:cupcake',
      'fluent-emoji:butterfly',
      'fluent-emoji:magic-wand',
      'fluent-emoji:teddy-bear',
      'fluent-emoji:blossom',
      'fluent-emoji:rose',
      'fluent-emoji:crystal-ball',
      'fluent-emoji:ghost',
      'fluent-emoji:ring',
      'fluent-emoji:clapping-hands',
      'fluent-emoji:eyes',
      'fluent-emoji:cat-with-tears-of-joy',
      'fluent-emoji:love-letter',
      'fluent-emoji:hibiscus',
      'fluent-emoji:doughnut',
      'fluent-emoji:candy',
      'fluent-emoji:shortcake',
      'fluent-emoji:hundred-points',
    ],
  },
]

interface FilterScreenProps {
  photos: string[]
  frame: Frame
  precomposed?: boolean
  enableBackgroundRemoval?: boolean
  enableSkinRetouch?: boolean
  initialDraft?: PhotoEditorDraft
  onDraftChange?: (draft: PhotoEditorDraft, urls: string[]) => void
  onBack?: () => void
  onNext: (processedCanvas: HTMLCanvasElement, originalCanvas: HTMLCanvasElement, filter: FilterPreset) => void
}

type BackgroundRemovalWorkerResponse =
  | { type: 'progress'; key: string; current: number; total: number }
  | { type: 'success'; image: Blob }
  | { type: 'error'; message: string }

export default function FilterScreen({
  photos,
  frame,
  precomposed = false,
  enableBackgroundRemoval = false,
  enableSkinRetouch = false,
  initialDraft,
  onDraftChange,
  onBack,
  onNext,
}: FilterScreenProps) {
  const { t } = useTranslation()
  const getFilterName = (filter: FilterPreset) =>
    t(`studioFull.step5.filters.items.${filter.id}`, { defaultValue: filter.name })
  const [selectedFilter, setSelectedFilter] = useState<FilterPreset>(initialDraft?.selectedFilter ?? FILTER_PRESETS[0])
  const [skinRetouchStrength, setSkinRetouchStrength] = useState(initialDraft?.skinRetouchStrength ?? 0)
  const [skinRetouchFaceCount, setSkinRetouchFaceCount] = useState<number | null>(null)
  const [canvases, setCanvases] = useState<{ processed: HTMLCanvasElement | null, original: HTMLCanvasElement | null }>({ processed: null, original: null })
  const [backgroundRemovedPhotos, setBackgroundRemovedPhotos] = useState<(string | null)[]>(() => initialDraft?.backgroundRemovedPhotos ?? photos.map(() => null))
  const [slotBackgrounds, setSlotBackgrounds] = useState<string[]>(() => initialDraft?.slotBackgrounds ?? photos.map(() => '#ffffff'))
  const [slotBackgroundImages, setSlotBackgroundImages] = useState<(string | null)[]>(() => initialDraft?.slotBackgroundImages ?? photos.map(() => null))
  const [backgroundColor, setBackgroundColor] = useState(initialDraft?.backgroundColor ?? '#ffffff')
  const [processingSlots, setProcessingSlots] = useState<boolean[]>(() => photos.map(() => false))
  const [backgroundErrors, setBackgroundErrors] = useState<(string | null)[]>(() => photos.map(() => null))
  const [isRemovingAll, setIsRemovingAll] = useState(false)
  const [removeAllProgress, setRemoveAllProgress] = useState<{ current: number; total: number; percent: number } | null>(null)
  const temporaryBackgroundUrlsRef = useRef<string[]>([])
  const backgroundRemovalLockRef = useRef(false)
  const backgroundRemovalWorkerRef = useRef<Worker | null>(null)
  const [stickers, setStickers] = useState<PhotoSticker[]>(() => initialDraft?.stickers ?? [])
  const [textSticker, setTextSticker] = useState(initialDraft?.textSticker ?? '')
  const [textColor, setTextColor] = useState(initialDraft?.textColor ?? '#d946ef')
  const [selectedFont, setSelectedFont] = useState(initialDraft?.selectedFont ?? 'Dancing Script')
  const [fontQuery, setFontQuery] = useState('')
  const [fontCategory, setFontCategory] = useState<FontCategoryFilter>('all')
  const [fontWeight, setFontWeight] = useState(initialDraft?.fontWeight ?? 700)
  const [fontLoading, setFontLoading] = useState(false)
  const [fontError, setFontError] = useState<string | null>(null)

  /* ─── Active Tab for Icon Styles ─── */
  const [activeTab, setActiveTab] = useState<IconStyleTab>('retro-groovy')
  const [iconQuery, setIconQuery] = useState('')
  const [iconResults, setIconResults] = useState<string[]>([])
  const [iconLoading, setIconLoading] = useState(false)
  const [iconImageUrls, setIconImageUrls] = useState<Record<string, string>>({})
  const [iconAssetFailure, setIconAssetFailure] = useState<{ key: string, message: string } | null>(null)
  const [iconRetryCount, setIconRetryCount] = useState(0)

  /* ─── Selected Sticker State ─── */
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(initialDraft?.selectedStickerId ?? null)

  /* ─── Custom Icon Creator ─── */
  const [customBusy, setCustomBusy] = useState(false)
  const [customProgress, setCustomProgress] = useState(0)
  const [customPreview, setCustomPreview] = useState<string | null>(initialDraft?.customPreview ?? null)
  const [customOutlineColor, setCustomOutlineColor] = useState(initialDraft?.customOutlineColor ?? '#ffffff')
  const [customOutlineWidth, setCustomOutlineWidth] = useState(initialDraft?.customOutlineWidth ?? 3)
  const customCanvasRef = useRef<HTMLCanvasElement>(null)
  const [isDraggingFile, setIsDraggingFile] = useState(false)

  /* ─── Context Menu ─── */
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, stickerId: string } | null>(null)
  const previewStageRef = useRef<HTMLDivElement>(null)
  const previewViewportRef = useRef<HTMLDivElement>(null)
  const previewResizeRef = useRef<{ pointerId: number, centerX: number, centerY: number, startDistance: number, startZoom: number } | null>(null)
  const [previewFitScale, setPreviewFitScale] = useState(1)
  const [previewZoom, setPreviewZoom] = useState(1)
  const [previewViewportSize, setPreviewViewportSize] = useState({ width: 0, height: 0 })
  const previewAspectRatio = frame.layout_config.canvas_width > 0 && frame.layout_config.canvas_height > 0
    ? frame.layout_config.canvas_width / frame.layout_config.canvas_height
    : 418 / 537

  const handleSkinRetouchResult = useCallback((faceCount: number) => {
    setSkinRetouchFaceCount(faceCount)
  }, [])

  useEffect(() => () => {
    if (!onDraftChange) {
      temporaryBackgroundUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    }
    backgroundRemovalWorkerRef.current?.terminate()
  }, [onDraftChange])

  useEffect(() => {
    const viewport = previewViewportRef.current
    if (!viewport) return

    const updatePreviewDimensions = () => {
      const width = viewport.clientWidth
      const height = viewport.clientHeight
      const baseWidth = Math.min(Math.max(0, width - 44), 384)
      const baseHeight = baseWidth / previewAspectRatio
      if (baseWidth <= 0 || baseHeight <= 0 || height <= 0) return
      setPreviewViewportSize({ width, height })
      setPreviewFitScale(Math.min(1, height / baseHeight))
    }

    updatePreviewDimensions()
    const observer = new ResizeObserver(updatePreviewDimensions)
    observer.observe(viewport)
    setPreviewZoom(1)

    return () => observer.disconnect()
  }, [frame.id, previewAspectRatio])

  useEffect(() => {
    void loadGoogleFont('Dancing Script').catch((error: unknown) => {
      console.error('Không thể tải font Google Fonts:', error)
    })
  }, [])

  useEffect(() => {
    if (!enableSkinRetouch || precomposed) return
    void preloadSkinRetouch().catch((error: unknown) => {
      console.error('Không thể khởi động làm đẹp da trên thiết bị:', error)
    })
  }, [enableSkinRetouch, precomposed])

  useEffect(() => {
    if (!onDraftChange) return
    onDraftChange({
      selectedFilter,
      ...(enableSkinRetouch ? { skinRetouchStrength } : {}),
      backgroundRemovedPhotos,
      slotBackgrounds,
      slotBackgroundImages,
      backgroundColor,
      stickers,
      textSticker,
      textColor,
      selectedFont,
      fontWeight,
      customPreview,
      customOutlineColor,
      customOutlineWidth,
      selectedStickerId,
    }, [
      ...temporaryBackgroundUrlsRef.current,
      ...(customPreview ? [customPreview] : []),
      ...stickers.map((sticker) => sticker.src),
    ])
  }, [
    backgroundColor,
    backgroundRemovedPhotos,
    enableSkinRetouch,
    customOutlineColor,
    customOutlineWidth,
    customPreview,
    fontWeight,
    onDraftChange,
    selectedFilter,
    selectedFont,
    selectedStickerId,
    skinRetouchStrength,
    slotBackgroundImages,
    slotBackgrounds,
    stickers,
    textColor,
    textSticker,
  ])

  function removeBackgroundInWorker(
    image: Blob,
    onProgress?: (key: string, current: number, total: number) => void
  ): Promise<Blob> {
    const worker = backgroundRemovalWorkerRef.current ?? new Worker(
      new URL('./backgroundRemoval.worker.ts', import.meta.url),
      { type: 'module' }
    )
    backgroundRemovalWorkerRef.current = worker

    return new Promise((resolve, reject) => {
      const cleanup = () => {
        worker.removeEventListener('message', handleMessage)
        worker.removeEventListener('error', handleError)
      }
      const handleMessage = (event: MessageEvent<BackgroundRemovalWorkerResponse>) => {
        const response = event.data
        if (response.type === 'progress') {
          onProgress?.(response.key, response.current, response.total)
          return
        }

        cleanup()
        if (response.type === 'success') {
          resolve(response.image)
        } else {
          reject(new Error(response.message))
        }
      }
      const handleError = (event: ErrorEvent) => {
        cleanup()
        worker.terminate()
        backgroundRemovalWorkerRef.current = null
        reject(new Error(event.message || t('studioFull.step5.bgWorkerError')))
      }

      worker.addEventListener('message', handleMessage)
      worker.addEventListener('error', handleError)
      try {
        worker.postMessage({ type: 'remove-background', image, lang: i18n.language })
      } catch (error) {
        cleanup()
        reject(error)
      }
    })
  }

  async function processPhotoBackground(
    index: number,
    onProgress?: (key: string, current: number, total: number) => void
  ) {
    setProcessingSlots((current) => current.map((_, slotIndex) => slotIndex === index))
    setBackgroundErrors((current) => current.map((error, slotIndex) => slotIndex === index ? null : error))

    try {
      const response = await fetch(photos[index])
      if (!response.ok) {
        throw new Error(t('studioFull.step5.bgFetchError', { index: index + 1 }))
      }

      const sourceBlob = await response.blob()
      const cutoutBlob = await removeBackgroundInWorker(sourceBlob, onProgress)
      const cutoutUrl = URL.createObjectURL(cutoutBlob)
      temporaryBackgroundUrlsRef.current.push(cutoutUrl)
      setBackgroundRemovedPhotos((current) => current.map((photo, slotIndex) => slotIndex === index ? cutoutUrl : photo))
      return true
    } catch (error) {
      console.error(`Lỗi tách nền ảnh ${index + 1}:`, error)
      const message = error instanceof Error ? error.message : t('studioFull.step5.bgRemoveError')
      setBackgroundErrors((current) => current.map((item, slotIndex) => slotIndex === index ? message : item))
      return false
    } finally {
      setProcessingSlots((current) => current.map((isProcessing, slotIndex) => slotIndex === index ? false : isProcessing))
    }
  }

  function handleBackgroundImageChange(index: number, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setBackgroundErrors((current) => current.map((error, slotIndex) =>
        slotIndex === index ? t('studioFull.step5.bgInvalidFileError') : error
      ))
      return
    }

    const imageUrl = URL.createObjectURL(file)
    temporaryBackgroundUrlsRef.current.push(imageUrl)
    setSlotBackgroundImages((current) => current.map((image, slotIndex) =>
      slotIndex === index ? imageUrl : image
    ))
    setBackgroundErrors((current) => current.map((error, slotIndex) => slotIndex === index ? null : error))
  }

  async function handleRemoveBackground(index: number) {
    if (backgroundRemovalLockRef.current) return
    backgroundRemovalLockRef.current = true
    try {
      await processPhotoBackground(index)
    } finally {
      backgroundRemovalLockRef.current = false
    }
  }

  async function handleRemoveAllBackgrounds() {
    if (backgroundRemovalLockRef.current) return
    const pendingIndexes = photos
      .map((_, index) => index)
      .filter((index) => !backgroundRemovedPhotos[index])
    if (pendingIndexes.length === 0) return

    backgroundRemovalLockRef.current = true
    setIsRemovingAll(true)
    setRemoveAllProgress({ current: 1, total: pendingIndexes.length, percent: 0 })
    try {
      let completed = 0
      for (const index of pendingIndexes) {
        await processPhotoBackground(index, (key, current, total) => {
          const fraction = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0
          const imageProgress = key.startsWith('fetch:')
            ? fraction * 0.25
            : 0.25 + fraction * 0.75
          const percent = Math.round(((completed + imageProgress) / pendingIndexes.length) * 100)
          setRemoveAllProgress((progress) => progress
            ? { ...progress, percent: Math.max(progress.percent, percent) }
            : progress)
        })
        completed += 1
        setRemoveAllProgress({
          current: Math.min(completed + 1, pendingIndexes.length),
          total: pendingIndexes.length,
          percent: Math.round((completed / pendingIndexes.length) * 100),
        })
      }
    } finally {
      setIsRemovingAll(false)
      setRemoveAllProgress(null)
      backgroundRemovalLockRef.current = false
    }
  }

  // ────────── Icon Search via Iconify API ──────────
  const searchIcons = useCallback(async (query: string) => {
    if (!query.trim()) {
      setIconResults([])
      return
    }
    setIconLoading(true)
    try {
      const response = await fetch(`https://api.iconify.design/search?query=${encodeURIComponent(query)}&limit=36`)
      if (!response.ok) throw new Error(`Icon search failed: ${response.status}`)
      const json = await response.json() as { icons?: string[] }
      setIconResults(json.icons ?? [])
    } catch (error) {
      console.error('Không thể tìm icon:', error)
      setIconResults([])
    } finally {
      setIconLoading(false)
    }
  }, [])

  // ────────── Sticker Operations ──────────
  function addSticker(
    src: string,
    label: string,
    outlineColor = '#ffffff',
    outlineWidth = 0,
    type?: PhotoSticker['type'],
    size = 0.15,
  ) {
    const newId = `${label}-${Date.now()}`
    const newSticker: PhotoSticker = {
      id: newId,
      src,
      label,
      x: 0.5,
      y: 0.5,
      size,
      rotation: 0,
      outlineColor,
      outlineWidth,
      type,
    }
    setStickers((current) => [...current, newSticker])
    setSelectedStickerId(newId)
  }

  async function addTextSticker() {
    const text = textSticker.trim()
    if (!text) return
    setFontLoading(true)
    setFontError(null)
    try {
      await loadGoogleFont(selectedFont)
      const stickerId = `text-${Date.now()}`
      setStickers((current) => [...current, {
        id: stickerId,
        src: '',
        label: text,
        x: 0.5,
        y: 0.5,
        size: 0.42,
        rotation: 0,
        outlineColor: '#ffffff',
        outlineWidth: 0,
        type: 'text',
        fontFamily: selectedFont,
        fontWeight,
        textColor,
      }])
      setSelectedStickerId(stickerId)
    } catch (error) {
      console.error('Không thể tải font Google Fonts:', error)
      setFontError(error instanceof Error ? error.message : t('studioFull.step5.fontLoadGenericError'))
    } finally {
      setFontLoading(false)
    }
  }

  async function selectFont(fontFamily: string) {
    setFontLoading(true)
    setFontError(null)
    try {
      await loadGoogleFont(fontFamily)
      setSelectedFont(fontFamily)
    } catch (error) {
      console.error('Không thể tải font Google Fonts:', error)
      setFontError(error instanceof Error ? error.message : t('studioFull.step5.fontLoadGenericError'))
    } finally {
      setFontLoading(false)
    }
  }

  const visibleFonts = GOOGLE_FONTS.filter((font) =>
    (fontCategory === 'all' || font.category === fontCategory)
    && font.name.toLocaleLowerCase().includes(fontQuery.trim().toLocaleLowerCase())
  )

  function removeSticker(id: string) {
    setStickers((current) => current.filter((s) => s.id !== id))
    setSelectedStickerId((curr) => (curr === id ? null : curr))
  }

  function duplicateSticker(id: string) {
    setStickers((current) => {
      const original = current.find((s) => s.id === id)
      if (!original) return current
      const newId = `${original.label}-${Date.now()}`
      const duplicated: PhotoSticker = {
        ...original,
        id: newId,
        x: Math.min(0.85, original.x + 0.05),
        y: Math.min(0.85, original.y + 0.05),
      }
      setSelectedStickerId(newId)
      return [...current, duplicated]
    })
  }

  function rotateSticker(id: string, newRotation: number) {
    // Normalizes to 0..360
    const normalized = ((Math.round(newRotation) % 360) + 360) % 360
    setStickers((current) =>
      current.map((s) => (s.id === id ? { ...s, rotation: normalized } : s))
    )
  }

  function rotate180Circle(id: string) {
    setStickers((current) =>
      current.map((s) => (s.id === id ? { ...s, rotation: (s.rotation + 180) % 360 } : s))
    )
  }

  function resizeSticker(id: string, newSize: number) {
    const clamped = Math.max(0.06, Math.min(0.45, Number(newSize.toFixed(2))))
    setStickers((current) =>
      current.map((s) => (s.id === id ? { ...s, size: clamped } : s))
    )
  }

  function moveSticker(id: string, x: number, y: number) {
    setStickers((current) => current.map((sticker) => sticker.id === id ? { ...sticker, x, y } : sticker))
  }

  // ────────── Custom Icon Creator Handlers ──────────
  async function handleFile(file: File) {
    setCustomBusy(true)
    setCustomProgress(0)
    try {
      const blob = await removeBackground(file)
      const url = URL.createObjectURL(blob)
      setCustomPreview(url)
    } catch (err) {
      console.error('Lỗi xóa nền:', err)
    } finally {
      setCustomBusy(false)
    }
  }

  async function handleCustomUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    await handleFile(file)
    event.target.value = ''
  }

  function handleDrop(e: React.DragEvent<HTMLLabelElement>) {
    e.preventDefault()
    setIsDraggingFile(false)
    const file = e.dataTransfer.files?.[0]
    if (file && file.type.startsWith('image/') && !customBusy) {
      void handleFile(file)
    }
  }

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>
    if (customBusy) {
      setCustomProgress(0)
      interval = setInterval(() => {
        setCustomProgress((prev) => {
          if (prev < 30) return prev + 1
          if (prev < 60) return prev + 0.5
          if (prev < 95) return prev + 0.2
          return prev
        })
      }, 50)
    } else {
      setCustomProgress(100)
    }
    return () => clearInterval(interval)
  }, [customBusy])

  useEffect(() => {
    if (!customPreview || !customCanvasRef.current) return
    const canvas = customCanvasRef.current
    const ctx = canvas.getContext('2d')!
    const img = new Image()
    img.onload = () => {
      const size = 200
      canvas.width = size
      canvas.height = size
      ctx.clearRect(0, 0, size, size)

      if (customOutlineWidth > 0) {
        const steps = Math.max(8, customOutlineWidth * 4)
        for (let i = 0; i < steps; i++) {
          const angle = (2 * Math.PI * i) / steps
          ctx.drawImage(
            img,
            10 + Math.cos(angle) * customOutlineWidth,
            10 + Math.sin(angle) * customOutlineWidth,
            size - 20,
            size - 20
          )
        }
        ctx.globalCompositeOperation = 'source-in'
        ctx.fillStyle = customOutlineColor
        ctx.fillRect(0, 0, size, size)
        ctx.globalCompositeOperation = 'source-over'
      }
      ctx.drawImage(img, 10, 10, size - 20, size - 20)
    }
    img.src = customPreview
  }, [customPreview, customOutlineColor, customOutlineWidth])

  function handleAddCustomIcon() {
    if (!customCanvasRef.current) return
    const dataUrl = customCanvasRef.current.toDataURL('image/png')
    addSticker(dataUrl, t('studioFull.step5.customIconLabel'), customOutlineColor, customOutlineWidth)
    setCustomPreview(null)
  }

  // ────────── Context Menu ──────────
  function handleContextMenu(stickerId: string, x: number, y: number) {
    setSelectedStickerId(stickerId)
    setContextMenu({ x, y, stickerId })
  }

  // Active style info
  const activeStyle = ICON_STYLES.find((s) => s.id === activeTab)
  const displayedIcons = useMemo(
    () => iconQuery.trim() ? iconResults : (activeStyle?.defaultIcons ?? []),
    [activeStyle, iconQuery, iconResults],
  )
  const iconRequestKey = displayedIcons.join('|')
  const iconsToLoad = displayedIcons.filter((icon) => !iconImageCache.has(icon) && !missingIconCache.has(icon))
  const iconAssetError = iconAssetFailure?.key === iconRequestKey ? iconAssetFailure.message : null
  const iconAssetsLoading = iconsToLoad.length > 0 && !iconAssetError
  const availableIcons = displayedIcons.filter((icon) => Boolean(iconImageUrls[icon] ?? iconImageCache.get(icon)))

  const selectedSticker = stickers.find((s) => s.id === selectedStickerId)
  const previewBaseWidth = Math.min(Math.max(0, previewViewportSize.width - 44), 384)
  const previewFrameHeightAtFit = previewBaseWidth / previewAspectRatio * previewFitScale
  const previewFitTop = Math.max(0, (previewViewportSize.height - previewFrameHeightAtFit) / 2)
  const previewMaxZoom = previewBaseWidth > 0 && previewFitScale > 0
    ? Math.max(1, Math.min(3, (previewViewportSize.width - 44) / (previewBaseWidth * previewFitScale)))
    : 3
  const previewStageHeight = Math.max(
    previewViewportSize.height,
    previewFitTop + previewFrameHeightAtFit * previewZoom + 12,
  )
  const previewRenderedWidth = previewBaseWidth * previewFitScale * previewZoom
  const previewRenderedHeight = previewFrameHeightAtFit * previewZoom
  const previewFrameLeft = (previewViewportSize.width - previewRenderedWidth) / 2

  useEffect(() => {
    const iconsToLoad = displayedIcons.filter((icon) => !iconImageCache.has(icon) && !missingIconCache.has(icon))
    if (iconsToLoad.length === 0) return

    let active = true
    const groups = new Map<string, string[]>()
    for (const icon of iconsToLoad) {
      const [prefix, name] = icon.split(':')
      if (!prefix || !name) {
        missingIconCache.add(icon)
        continue
      }
      groups.set(prefix, [...(groups.get(prefix) ?? []), name])
    }

    const loadCollections = async () => {
      try {
        const loadedIcons: Record<string, string> = {}
        await Promise.all([...groups.entries()].map(async ([prefix, names]) => {
          const response = await fetch(
            `https://api.iconify.design/${encodeURIComponent(prefix)}.json?icons=${encodeURIComponent(names.join(','))}`,
          )
          if (!response.ok) throw new Error(`Icon collection ${prefix} failed: ${response.status}`)
          const collection = await response.json() as IconifyCollectionData

          for (const name of names) {
            const fullName = `${prefix}:${name}`
            const icon = collection.icons?.[name]
            if (!icon) {
              missingIconCache.add(fullName)
              continue
            }
            const dataUrl = createIconDataUrl(icon, collection.width, collection.height)
            iconImageCache.set(fullName, dataUrl)
            loadedIcons[fullName] = dataUrl
          }
        }))

        for (const icon of iconsToLoad) {
          const cachedUrl = iconImageCache.get(icon)
          if (cachedUrl) loadedIcons[icon] = cachedUrl
        }
        if (active) setIconImageUrls((current) => ({ ...current, ...loadedIcons }))
      } catch (error) {
        console.error('Không thể tải kho icon:', error)
        if (active) {
          setIconAssetFailure({
            key: iconRequestKey,
            message: t('studioFull.step5.iconAssetsError'),
          })
        }
      }
    }

    void loadCollections()
    return () => {
      active = false
    }
  }, [displayedIcons, iconRequestKey, iconRetryCount])

  function handlePreviewPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const resize = previewResizeRef.current
    if (resize?.pointerId === event.pointerId) {
      const distance = Math.hypot(event.clientX - resize.centerX, event.clientY - resize.centerY)
      updatePreviewZoom(resize.startZoom * distance / resize.startDistance)
    }
  }

  function handlePreviewPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    if (previewResizeRef.current?.pointerId !== event.pointerId) return
    previewResizeRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function handlePreviewResizePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    const stage = previewStageRef.current
    if (!stage) return

    const rect = stage.getBoundingClientRect()
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + previewFitTop
    previewResizeRef.current = {
      pointerId: event.pointerId,
      centerX,
      centerY,
      startDistance: Math.max(1, Math.hypot(event.clientX - centerX, event.clientY - centerY)),
      startZoom: previewZoom,
    }
    event.currentTarget.focus()
    stage.setPointerCapture(event.pointerId)
    event.preventDefault()
    event.stopPropagation()
  }

  function handlePreviewResizeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    let nextZoom = previewZoom
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') nextZoom += 0.1
    else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') nextZoom -= 0.1
    else if (event.key === 'Home') nextZoom = 1
    else if (event.key === 'End') nextZoom = 3
    else return

    event.preventDefault()
    updatePreviewZoom(nextZoom)
  }

  function updatePreviewZoom(nextZoom: number) {
    const zoom = Math.max(0.5, Math.min(previewMaxZoom, nextZoom))
    setPreviewZoom(zoom)
  }

  return (
    <div className="solo-capture-font w-full max-w-6xl mx-auto animate-fadeIn pb-24 text-slate-900">
      {/* ── 1. Hero Card matching Step 1, 2, 4 ── */}
      <div className="bg-white/80 backdrop-blur-md rounded-[32px] p-6 sm:p-8 border border-white/80 shadow-sm relative overflow-hidden mb-8">
        {/* Soft baby blue aura on the right */}
        <div className="absolute -right-10 -bottom-10 w-72 h-72 rounded-full bg-[#89CFF0]/25 blur-3xl pointer-events-none" />

        <div className="flex items-center justify-between gap-4 mb-2">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#c026d3]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#89CFF0]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#C0C0C0]" />
          </div>
        </div>

        <h1
          className="solo-capture-step-title mt-2 mb-2 text-3xl font-extrabold tracking-tight md:text-4xl"
          style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
        >
          <span
            className="bg-gradient-to-r from-[#d946ef] via-[#9333ea] to-[#2563eb] bg-clip-text text-transparent"
            style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
          >
            {t('studioFull.step5.title')}
          </span>
        </h1>
        <p className="text-gray-500 text-xs md:text-sm max-w-2xl leading-relaxed">
          {t('studioFull.step5.description')}
        </p>
      </div>

      {/* ── 2. Main Work Area: 2 Columns ── */}
      <div className="flex flex-col lg:flex-row w-full gap-6 lg:items-start justify-center">
        
        {/* ── Left Column: Preview Canvas in Glass Card ── */}
        <div className="w-full lg:w-5/12 bg-white/80 backdrop-blur-md rounded-[32px] p-5 sm:p-6 border border-white/80 shadow-sm relative flex flex-col items-center justify-between lg:sticky lg:top-24 min-h-[520px]">
          {/* Card Header badge */}
          <div className="w-full flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-fuchsia-50 border border-fuchsia-200/60 text-[#c026d3] text-xs font-bold uppercase tracking-wider">
             {t('studioFull.step5.printPreviewBadge')}
            </span>
            <span className="text-[11px] text-gray-400 font-medium">
              {t('studioFull.step5.frameLabel', { name: frame.name })}
            </span>
          </div>

          {/* Photo frame container */}
          <div className="w-full flex-1 flex flex-col items-center py-2 relative">
            <div
              ref={previewStageRef}
              className="relative h-[min(55dvh,520px)] min-h-[240px] w-full flex-none overflow-x-clip rounded-2xl bg-slate-50/60"
              style={{ height: previewViewportSize.height ? `${previewStageHeight}px` : undefined }}
              onPointerMove={handlePreviewPointerMove}
              onPointerUp={handlePreviewPointerEnd}
              onPointerCancel={handlePreviewPointerEnd}
              role="group"
              aria-label={t('studioFull.step5.previewAria')}
            >
              <div
                ref={previewViewportRef}
                className="pointer-events-none absolute inset-x-0 top-0 h-[min(55dvh,520px)] min-h-[240px]"
              />
              <div
                className="absolute left-1/2 max-w-sm"
                style={{
                  width: previewBaseWidth ? `${previewBaseWidth}px` : undefined,
                  top: `${previewFitTop}px`,
                  transform: `translateX(-50%) scale(${previewFitScale * previewZoom})`,
                  transformOrigin: 'top center',
                }}
              >
                <PhotoComposer
                  photos={photos}
                  frame={frame}
                  precomposed={precomposed}
                  backgroundRemovedPhotos={enableBackgroundRemoval ? backgroundRemovedPhotos : undefined}
                  slotBackgrounds={enableBackgroundRemoval ? slotBackgrounds : undefined}
                  slotBackgroundImages={enableBackgroundRemoval ? slotBackgroundImages : undefined}
                  filterPreset={selectedFilter}
                  skinRetouchStrength={enableSkinRetouch && !precomposed ? skinRetouchStrength : 0}
                  onSkinRetouchResult={enableSkinRetouch && !precomposed ? handleSkinRetouchResult : undefined}
                  stickers={stickers}
                  selectedStickerId={selectedStickerId}
                  onSelectSticker={setSelectedStickerId}
                  onStickerMove={moveSticker}
                  onStickerResize={resizeSticker}
                  onStickerRotate={rotateSticker}
                  onStickerDuplicate={duplicateSticker}
                  onStickerDelete={removeSticker}
                  onStickerContextMenu={handleContextMenu}
                  onComplete={(processed, original) => setCanvases({ processed, original })}
                />
              </div>
              {canvases.processed && (
                <>
                  {[
                    { key: 'topLeft', label: t('studioFull.step5.corners.topLeft'), x: previewFrameLeft, y: previewFitTop, cursor: 'cursor-nwse-resize' },
                    { key: 'topRight', label: t('studioFull.step5.corners.topRight'), x: previewFrameLeft + previewRenderedWidth, y: previewFitTop, cursor: 'cursor-nesw-resize' },
                    { key: 'bottomLeft', label: t('studioFull.step5.corners.bottomLeft'), x: previewFrameLeft, y: previewFitTop + previewRenderedHeight, cursor: 'cursor-nesw-resize' },
                    { key: 'bottomRight', label: t('studioFull.step5.corners.bottomRight'), x: previewFrameLeft + previewRenderedWidth, y: previewFitTop + previewRenderedHeight, cursor: 'cursor-nwse-resize' },
                  ].map((handle) => (
                    <div
                      key={handle.key}
                      role="slider"
                      tabIndex={0}
                      aria-label={t('studioFull.step5.resizeFrameAria', { corner: handle.label })}
                      aria-valuemin={50}
                      aria-valuemax={Math.round(previewMaxZoom * 100)}
                      aria-valuenow={Math.round(previewZoom * 100)}
                      className={`absolute z-30 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full bg-transparent ${handle.cursor}`}
                      style={{ left: `${handle.x}px`, top: `${handle.y}px` }}
                      onPointerDown={handlePreviewResizePointerDown}
                      onKeyDown={handlePreviewResizeKeyDown}
                    >
                      <span className="h-2.5 w-2.5 rounded-[3px] border border-white bg-fuchsia-600 shadow-sm ring-1 ring-fuchsia-600/30" />
                    </div>
                  ))}
                </>
              )}
            </div>

            {/* Context Menu (Right Click) */}
            {contextMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onPointerDown={() => setContextMenu(null)}
                  onClick={() => setContextMenu(null)}
                  onContextMenu={(e) => { e.preventDefault(); setContextMenu(null) }}
                />
                <div
                  className="fixed z-50 bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200 py-1.5 min-w-[190px] animate-fadeIn text-slate-800"
                  style={{
                    left: Math.min(window.innerWidth - 200, Math.max(10, contextMenu.x)),
                    top: Math.min(window.innerHeight - 240, Math.max(10, contextMenu.y)),
                  }}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-fuchsia-50 hover:text-fuchsia-700 flex items-center gap-2.5 transition-colors"
                    onClick={() => {
                      rotate180Circle(contextMenu.stickerId)
                      setContextMenu(null)
                    }}
                  >
                    <span className="text-base">🔄</span> {t('studioFull.step5.contextMenu.rotate180')}
                  </button>
                  <button
                    type="button"
                    className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-fuchsia-50 hover:text-fuchsia-700 flex items-center gap-2.5 transition-colors"
                    onClick={() => {
                      const s = stickers.find((item) => item.id === contextMenu.stickerId)
                      if (s) resizeSticker(contextMenu.stickerId, s.size + 0.03)
                      setContextMenu(null)
                    }}
                  >
                    <span className="text-base">➕</span> {t('studioFull.step5.contextMenu.zoomIn')}
                  </button>
                  <button
                    type="button"
                    className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-fuchsia-50 hover:text-fuchsia-700 flex items-center gap-2.5 transition-colors"
                    onClick={() => {
                      const s = stickers.find((item) => item.id === contextMenu.stickerId)
                      if (s) resizeSticker(contextMenu.stickerId, s.size - 0.03)
                      setContextMenu(null)
                    }}
                  >
                    <span className="text-base">➖</span> {t('studioFull.step5.contextMenu.zoomOut')}
                  </button>
                  <button
                    type="button"
                    className="w-full text-left px-4 py-2 text-xs font-bold text-blue-600 hover:bg-blue-50 flex items-center gap-2.5 transition-colors border-t border-slate-100"
                    onClick={() => {
                      duplicateSticker(contextMenu.stickerId)
                      setContextMenu(null)
                    }}
                  >
                    <span className="text-base">📋</span> {t('studioFull.step5.contextMenu.duplicate')}
                  </button>
                  <button
                    type="button"
                    className="w-full text-left px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors border-t border-slate-100"
                    onClick={() => {
                      removeSticker(contextMenu.stickerId)
                      setContextMenu(null)
                    }}
                  >
                    <span className="text-base">🗑️</span> {t('studioFull.step5.contextMenu.delete')}
                  </button>
                </div>
              </>
            )}

            <div className="mt-3 flex w-full items-center justify-between gap-3">
              <span className="text-[11px] text-gray-500">
                {t('studioFull.step5.resizeHint')}
              </span>
              <button
                type="button"
                className="h-10 flex-none rounded-lg px-2 text-xs font-semibold text-fuchsia-700 transition-colors hover:bg-fuchsia-50"
                onClick={() => updatePreviewZoom(1)}
              >
                {t('studioFull.step5.fitFrame')}
              </button>
            </div>
          </div>

          {/* Helper caption */}
          <p className="text-[11px] text-gray-400 text-center mt-3 select-none">
            {t('studioFull.step5.previewHelper')}
          </p>
        </div>

        {/* ── Right Column: Studio Controls in Glass Card ── */}
        <div className="w-full lg:w-7/12 bg-white/80 backdrop-blur-md rounded-[32px] p-6 sm:p-7 border border-white/80 shadow-sm flex flex-col gap-6">

          {/* ── Feature 1: Filters ── */}
          <details className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-white/70">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-r from-[#d946ef] to-[#9333ea] text-sm font-bold text-white shadow-xs">1</span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">{t('studioFull.step5.filters.sectionTitle')}</span>
                  <span className="block truncate text-xs text-slate-500">{t('studioFull.step5.filters.sectionDesc')}</span>
                </span>
              </span>
              <span className="flex flex-none items-center gap-2">
                <span className="hidden rounded-full border border-fuchsia-200/60 bg-fuchsia-50 px-2.5 py-1 text-xs font-semibold text-fuchsia-700 sm:inline">
                  {getFilterName(selectedFilter)}
                </span>
                <svg className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </summary>
            <div className="border-t border-slate-100 px-4 py-4">
              <div className="mb-3 inline-flex rounded-full border border-fuchsia-200/60 bg-fuchsia-50 px-2.5 py-1 text-xs font-semibold text-fuchsia-700 sm:hidden">
                {t('studioFull.step5.filters.selectedLabel', { name: getFilterName(selectedFilter) })}
              </div>
              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-200">
                {FILTER_PRESETS.map((filter) => {
                  const isSelected = selectedFilter.id === filter.id
                  return (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setSelectedFilter(filter)}
                      aria-pressed={isSelected}
                      className="group flex min-w-[76px] cursor-pointer flex-col items-center gap-2 transition-all"
                    >
                      <div
                        className={`h-14 w-14 rounded-2xl bg-[url('https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?q=80&w=100&auto=format&fit=crop')] bg-cover bg-center transition-all ${
                          isSelected
                            ? 'ring-3 ring-fuchsia-500 scale-105 shadow-md shadow-fuchsia-500/20'
                            : 'border-2 border-slate-200 group-hover:border-slate-400 group-hover:scale-102'
                        }`}
                        style={{ filter: filter.cssFilter }}
                      />
                      <span className={`whitespace-nowrap text-[11px] font-bold transition-colors ${isSelected ? 'text-fuchsia-700' : 'text-slate-500 group-hover:text-slate-800'}`}>
                        {getFilterName(filter)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </details>

          {enableSkinRetouch && !precomposed && (
            <details className="group overflow-hidden rounded-2xl border border-rose-100 bg-gradient-to-br from-white via-rose-50/60 to-pink-50/70 shadow-sm">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-pink-500 text-sm font-bold text-white shadow-sm">2</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-900">Làm sáng &amp; mịn da</span>
                    <span className="block truncate text-xs text-slate-500">Chỉnh nhẹ vùng da mặt, giảm khuyết điểm nhỏ</span>
                  </span>
                </span>
                <span className="flex flex-none items-center gap-2">
                  <span className="rounded-full border border-rose-100 bg-white/80 px-2.5 py-1 text-xs font-semibold text-rose-700">
                    {skinRetouchStrength === 0 ? 'Tắt' : `${skinRetouchStrength}%`}
                  </span>
                  <svg className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </summary>
              <div className="space-y-3 border-t border-rose-100/80 p-4">
                <label htmlFor="solo-skin-retouch-strength" className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-700">
                  <span>Cường độ làm đẹp da</span>
                  <span>{skinRetouchStrength === 0 ? 'Tắt' : `${skinRetouchStrength}%`}</span>
                </label>
                <input
                  id="solo-skin-retouch-strength"
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={skinRetouchStrength}
                  onChange={(event) => {
                    setSkinRetouchStrength(Number(event.target.value))
                    setSkinRetouchFaceCount(null)
                  }}
                  className="w-full cursor-pointer accent-rose-500"
                />
                <p className="text-xs leading-relaxed text-slate-500">
                  Giảm đốm mụn, tàn nhang và làm mịn vùng da mặt; kéo thanh để chỉnh cường độ. Xử lý trên thiết bị, không tải ảnh lên dịch vụ AI.
                </p>
                {skinRetouchStrength > 0 && skinRetouchFaceCount !== null && (
                  <p role="status" className="text-xs font-medium text-slate-600">
                    {skinRetouchFaceCount > 0
                      ? `Đã nhận diện ${skinRetouchFaceCount} khuôn mặt trong ảnh.`
                      : 'Không nhận diện được khuôn mặt; ảnh sẽ giữ nguyên vùng da.'}
                  </p>
                )}
              </div>
            </details>
          )}

          <details className="group overflow-hidden rounded-2xl border border-sky-100 bg-gradient-to-br from-white via-sky-50/60 to-cyan-50/70 shadow-sm">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-cyan-500 text-sm font-bold text-white shadow-sm">3</span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">{t('studioFull.step5.bgRemoval.sectionTitle')}</span>
                  <span className="block truncate text-xs text-slate-500">{t('studioFull.step5.bgRemoval.sectionDesc')}</span>
                </span>
              </span>
              <span className="flex flex-none items-center gap-2">
                <span className={`hidden rounded-full border px-2.5 py-1 text-[10px] font-semibold sm:inline ${
                  enableBackgroundRemoval && !precomposed
                    ? 'border-sky-100 bg-white/80 text-sky-700'
                    : 'border-slate-200 bg-white/80 text-slate-500'
                }`}>
                  {enableBackgroundRemoval && !precomposed ? t('studioFull.step5.bgRemoval.availableBadge') : t('studioFull.step5.bgRemoval.unavailableBadge')}
                </span>
                <svg className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </summary>
            {enableBackgroundRemoval && !precomposed ? (
              <div className="space-y-4 border-t border-sky-100/80 p-4">
                  <p className="text-xs leading-relaxed text-slate-500">
                    {t('studioFull.step5.bgRemoval.guide')}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-100 bg-white/80 p-3">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                      {t('studioFull.step5.bgRemoval.applyColorLabel')}
                      <input
                        type="color"
                        value={backgroundColor}
                        onChange={(event) => setBackgroundColor(event.target.value)}
                        aria-label={t('studioFull.step5.bgRemoval.applyColorAllAria')}
                        className="h-8 w-9 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setSlotBackgrounds(photos.map(() => backgroundColor))}
                      className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-bold text-sky-700 transition hover:bg-sky-100"
                    >
                      {t('studioFull.step5.bgRemoval.applyColorAllBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRemoveAllBackgrounds()}
                      disabled={isRemovingAll || processingSlots.some(Boolean) || backgroundRemovedPhotos.every(Boolean)}
                      className="ml-auto rounded-lg bg-gradient-to-r from-sky-600 to-cyan-600 px-3 py-2 text-[11px] font-bold text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isRemovingAll
                        ? t('studioFull.step5.bgRemoval.removingAll', { percent: removeAllProgress?.percent ?? 0 })
                        : t('studioFull.step5.bgRemoval.removeAllBtn')}
                    </button>
                    {isRemovingAll && removeAllProgress && (
                      <div className="w-full space-y-1.5" role="status" aria-live="polite">
                        <div className="flex items-center justify-between text-[10px] font-semibold text-sky-700">
                          <span>{t('studioFull.step5.bgRemoval.processingProgress', { current: removeAllProgress.current, total: removeAllProgress.total })}</span>
                          <span>{removeAllProgress.percent}%</span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={t('studioFull.step5.bgRemoval.progressAria')}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={removeAllProgress.percent}
                          className="h-2 overflow-hidden rounded-full bg-sky-100"
                        >
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-600 to-cyan-500 transition-[width] duration-300"
                            style={{ width: `${removeAllProgress.percent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {photos.map((_, index) => (
                      <div key={index} className="min-w-0 rounded-xl border border-slate-200 bg-white/80 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800">{t('studioFull.step5.bgRemoval.slotTitle', { index: index + 1 })}</p>
                            <p className="mt-0.5 truncate text-[10px] text-slate-500">
                              {processingSlots[index]
                                ? t('studioFull.step5.bgRemoval.slotProcessing')
                                : backgroundRemovedPhotos[index] ? t('studioFull.step5.bgRemoval.slotRemoved') : t('studioFull.step5.bgRemoval.slotOriginal')}
                            </p>
                          </div>
                          {slotBackgroundImages[index] && (
                            <img
                              src={slotBackgroundImages[index] ?? ''}
                              alt={t('studioFull.step5.bgRemoval.slotBgAlt', { index: index + 1 })}
                              className="h-10 w-14 shrink-0 rounded-md border border-slate-200 object-cover"
                            />
                          )}
                        </div>
                        {backgroundErrors[index] && (
                          <p role="alert" className="mt-1 text-[10px] font-medium text-red-600">{backgroundErrors[index]}</p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                            {t('studioFull.step5.bgRemoval.colorLabel')}
                            <input
                              type="color"
                              value={slotBackgrounds[index] ?? '#ffffff'}
                              onChange={(event) => setSlotBackgrounds((current) =>
                                current.map((color, slotIndex) => slotIndex === index ? event.target.value : color)
                              )}
                              aria-label={t('studioFull.step5.bgRemoval.slotColorAria', { index: index + 1 })}
                              className="h-8 w-9 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                            />
                          </label>
                          {backgroundRemovedPhotos[index] ? (
                            <>
                              <label className="cursor-pointer rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2 text-[10px] font-bold text-sky-700 transition hover:bg-sky-100">
                                {slotBackgroundImages[index] ? t('studioFull.step5.bgRemoval.changeBgImage') : t('studioFull.step5.bgRemoval.addBgImage')}
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(event) => handleBackgroundImageChange(index, event)}
                                  className="sr-only"
                                  aria-label={t('studioFull.step5.bgRemoval.chooseBgImageAria', { index: index + 1 })}
                                />
                              </label>
                              {slotBackgroundImages[index] && (
                                <button
                                  type="button"
                                  onClick={() => setSlotBackgroundImages((current) =>
                                    current.map((image, slotIndex) => slotIndex === index ? null : image)
                                  )}
                                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-[10px] font-bold text-slate-600 transition hover:bg-slate-50"
                                >
                                  {t('studioFull.step5.bgRemoval.removeBgImage')}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setBackgroundRemovedPhotos((current) =>
                                  current.map((photo, slotIndex) => slotIndex === index ? null : photo)
                                )}
                                disabled={isRemovingAll || processingSlots.some(Boolean)}
                                className="rounded-lg border border-slate-200 px-2.5 py-2 text-[10px] font-bold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
                              >
                                {t('studioFull.step5.bgRemoval.originalBtn')}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleRemoveBackground(index)}
                              disabled={isRemovingAll || processingSlots.some(Boolean)}
                              className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2 text-[10px] font-bold text-sky-700 transition hover:bg-sky-100 disabled:opacity-50"
                            >
                              {processingSlots[index] ? t('studioFull.step5.bgRemoval.processingBtn') : t('studioFull.step5.bgRemoval.removeBtn')}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
              </div>
            ) : (
              <p className="border-t border-sky-100/80 px-4 py-3 text-xs leading-relaxed text-slate-500">
                {t('studioFull.step5.bgRemoval.notSupported')}
              </p>
            )}
          </details>

          {/* ── Feature 3: Sticker & Icon Studio ── */}
          <details className="group overflow-hidden rounded-2xl border border-pink-100 bg-gradient-to-br from-white via-pink-50/40 to-fuchsia-50/60 shadow-sm">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-r from-[#ec4899] to-[#f43f5e] text-sm font-bold text-white shadow-xs">4</span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">{t('studioFull.step5.stickers.sectionTitle')}</span>
                  <span className="block truncate text-xs text-slate-500">{t('studioFull.step5.stickers.sectionDesc')}</span>
                </span>
              </span>
              <span className="flex flex-none items-center gap-2">
                {stickers.length > 0 && (
                  <span className="rounded-full border border-fuchsia-200 bg-fuchsia-50 px-2.5 py-1 text-[10px] font-semibold text-fuchsia-700">
                    {t('studioFull.step5.stickers.countBadge', { count: stickers.length })}
                  </span>
                )}
                <svg className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </summary>
            <div className="space-y-4 border-t border-pink-100/80 p-4">

            {/* ── 4 Style Tabs + Custom Tab ── */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 mb-3 bg-slate-100/80 p-1.5 rounded-2xl border border-slate-200/80">
              {ICON_STYLES.map((style) => {
                const isActive = activeTab === style.id
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(style.id)
                      setIconQuery('')
                    }}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-white text-fuchsia-700 shadow-sm shadow-slate-200 scale-102'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    <span>{style.icon}</span>
                    <span className="truncate">{t(style.labelKey)}</span>
                  </button>
                )
              })}

              {/* Tab 5: Tạo icon riêng */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('custom')
                  setIconQuery('')
                }}
                className={`col-span-2 sm:col-span-1 py-2 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'custom'
                    ? 'bg-gradient-to-r from-fuchsia-500 to-pink-500 text-white shadow-sm shadow-fuchsia-500/25 scale-102'
                    : 'text-fuchsia-700 bg-fuchsia-50 hover:bg-fuchsia-100'
                }`}
              >
                <span>✂️</span>
                <span>{t('studioFull.step5.stickers.customTab')}</span>
              </button>
            </div>

            {/* ── Style Description Banner ── */}
            {activeStyle && activeTab !== 'custom' && (
              <div className="flex items-center justify-between bg-gradient-to-r from-slate-50 to-fuchsia-50/50 px-3 py-2 rounded-xl border border-slate-200/70 mb-3">
                <p className="text-[11px] text-slate-600 font-medium">
                  <span className="font-bold text-fuchsia-700">{t(activeStyle.labelKey)}:</span> {t(activeStyle.descriptionKey)}
                </p>
                <span className="text-[10px] font-bold text-slate-400 bg-white px-2 py-0.5 rounded-md border border-slate-200 ml-2 whitespace-nowrap">
                  {t(activeStyle.badgeKey)}
                </span>
              </div>
            )}

            {/* ── Search Bar for Icon Styles ── */}
            {activeTab !== 'custom' && (
              <div className="flex gap-2 mb-3">
                <div className="relative flex-1">
                  <input
                    value={iconQuery}
                    onChange={(e) => setIconQuery(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') void searchIcons(iconQuery) }}
                    className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-fuchsia-400/50"
                    placeholder={t('studioFull.step5.stickers.searchPlaceholder', { style: activeStyle ? t(activeStyle.labelKey) : '' })}
                  />
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">🔍</span>
                </div>
                <button
                  type="button"
                  onClick={() => void searchIcons(iconQuery)}
                  className="rounded-xl bg-gradient-to-r from-[#d946ef] to-[#9333ea] px-4 py-2 text-xs font-bold text-white hover:opacity-95 shadow-sm transition-opacity cursor-pointer"
                >
                  {t('studioFull.step5.stickers.searchBtn')}
                </button>
                {iconQuery && (
                  <button
                    type="button"
                    onClick={() => { setIconQuery(''); setIconResults([]) }}
                    className="rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-2 text-xs font-bold text-slate-600 transition-colors cursor-pointer"
                  >
                    {t('studioFull.step5.stickers.resetBtn')}
                  </button>
                )}
              </div>
            )}

            {/* ── Icon Grid (30+ Icons per style) ── */}
            {activeTab !== 'custom' && (
              <div
                className="min-h-0 w-full overflow-y-scroll overscroll-y-contain rounded-xl border border-slate-200/80 bg-slate-50/50 p-2 pr-3"
                style={{
                  height: 'min(18rem, 55vh)',
                  WebkitOverflowScrolling: 'touch',
                  overscrollBehaviorY: 'contain',
                }}
                role="region"
                aria-label={t('studioFull.step5.stickers.scrollListAria')}
                tabIndex={0}
              >
                <div className="grid grid-cols-4 content-start gap-2.5 sm:grid-cols-6">
                  {(iconLoading || iconAssetsLoading) && (
                    <div className="col-span-full flex flex-col items-center justify-center gap-2 py-8">
                      <div className="h-6 w-6 animate-spin rounded-full border-2 border-fuchsia-500 border-t-transparent" />
                      <span className="text-xs text-slate-400">
                        {iconLoading ? t('studioFull.step5.stickers.searching') : t('studioFull.step5.stickers.loadingPack')}
                      </span>
                    </div>
                  )}

                  {!iconLoading && availableIcons.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => addSticker(iconImageUrls[icon] ?? iconImageCache.get(icon) ?? '', icon)}
                      className="group flex aspect-square cursor-pointer flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white p-2 transition-all hover:scale-105 hover:border-fuchsia-400 hover:shadow-md active:scale-95"
                      title={icon}
                    >
                      <img
                        src={iconImageUrls[icon] ?? iconImageCache.get(icon)}
                        alt=""
                        className="h-8 w-8 object-contain transition-transform group-hover:scale-110"
                        loading="lazy"
                      />
                    </button>
                  ))}

                  {iconAssetError && (
                    <div className="col-span-full flex items-center justify-center gap-2 py-4 text-center text-xs text-red-600">
                      <span role="alert">{iconAssetError}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setIconAssetFailure(null)
                          setIconRetryCount((count) => count + 1)
                        }}
                        className="font-bold text-fuchsia-700 underline underline-offset-2"
                      >
                        {t('studioFull.step5.stickers.retryBtn')}
                      </button>
                    </div>
                  )}

                  {!iconLoading && !iconAssetsLoading && availableIcons.length === 0 && !iconAssetError && (
                    <div className="col-span-full py-6 text-center text-xs text-slate-400">
                      {t('studioFull.step5.stickers.emptySearch')}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── Tab: Custom Icon Creator ── */}
            {activeTab === 'custom' && (
              <div className="space-y-3">
                {!customPreview ? (
                  <label 
                    onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }}
                    onDragLeave={() => setIsDraggingFile(false)}
                    onDrop={handleDrop}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-all ${
                      isDraggingFile 
                        ? 'border-fuchsia-600 bg-fuchsia-100/50 scale-102 ring-4 ring-fuchsia-500/20' 
                        : 'border-fuchsia-300 bg-gradient-to-br from-fuchsia-50 to-pink-50 hover:border-fuchsia-500'
                    }`}
                  >
                    {customBusy ? (
                      <>
                        <div className="w-12 h-12 relative mb-4">
                          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                            <path
                              className="text-fuchsia-200"
                              strokeWidth="3"
                              stroke="currentColor"
                              fill="none"
                              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                            />
                            <path
                              className="text-fuchsia-500 transition-all duration-300"
                              strokeWidth="3"
                              strokeDasharray={`${customProgress}, 100`}
                              stroke="currentColor"
                              fill="none"
                              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                            />
                          </svg>
                          <div className="absolute inset-0 flex items-center justify-center">
                            <span className="text-[10px] font-bold text-fuchsia-700">{Math.floor(customProgress)}%</span>
                          </div>
                        </div>
                        <span className="text-sm font-bold text-fuchsia-700">{t('studioFull.step5.stickers.custom.removingBg')}</span>
                        <span className="text-xs text-fuchsia-500 mt-1">{t('studioFull.step5.stickers.custom.processingDetails')}</span>
                      </>
                    ) : (
                      <>
                        <span className="text-3xl mb-2">📤</span>
                        <span className="text-sm font-bold text-fuchsia-700">{t('studioFull.step5.stickers.custom.uploadTitle')}</span>
                        <span className="text-xs text-slate-500 mt-1">{t('studioFull.step5.stickers.custom.uploadDesc')}</span>
                      </>
                    )}
                    <input type="file" accept="image/*" className="hidden" onChange={handleCustomUpload} disabled={customBusy} />
                  </label>
                ) : (
                  <div className="bg-gradient-to-br from-slate-50 to-fuchsia-50 rounded-2xl p-4 border border-fuchsia-200">
                    <h4 className="text-sm font-bold text-fuchsia-700 mb-3 flex items-center gap-2">
                      {t('studioFull.step5.stickers.custom.outlineHeader')}
                    </h4>

                    {/* Preview canvas */}
                    <div className="flex justify-center mb-4">
                      <div className="relative bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#fff_0%_50%)] bg-[length:14px_14px] rounded-xl p-2 border border-slate-200">
                        <canvas ref={customCanvasRef} className="w-[150px] h-[150px] object-contain" />
                      </div>
                    </div>

                    {/* Outline color */}
                    <div className="flex items-center gap-3 mb-3">
                      <label className="text-xs font-bold text-slate-700 whitespace-nowrap">{t('studioFull.step5.stickers.custom.outlineColor')}</label>
                      <div className="flex gap-1.5 flex-wrap flex-1">
                        {['#ffffff', '#000000', '#ff4d6d', '#ff6b35', '#ffd166', '#06d6a0', '#118ab2', '#8338ec', '#ff69b4', '#00f5d4'].map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setCustomOutlineColor(color)}
                            className={`w-6 h-6 rounded-full border-2 transition-all hover:scale-110 cursor-pointer ${
                              customOutlineColor === color ? 'border-fuchsia-500 scale-110 shadow-sm' : 'border-slate-200'
                            }`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                        <input
                          type="color"
                          value={customOutlineColor}
                          onChange={(e) => setCustomOutlineColor(e.target.value)}
                          className="w-6 h-6 rounded-full border border-slate-200 cursor-pointer"
                          title={t('studioFull.step5.stickers.custom.customColorTitle')}
                        />
                      </div>
                    </div>

                    {/* Outline width slider */}
                    <div className="flex items-center gap-3 mb-4">
                      <label className="text-xs font-bold text-slate-700 whitespace-nowrap">{t('studioFull.step5.stickers.custom.outlineWidth')}</label>
                      <input
                        type="range"
                        min={0}
                        max={12}
                        step={1}
                        value={customOutlineWidth}
                        onChange={(e) => setCustomOutlineWidth(Number(e.target.value))}
                        className="flex-1 accent-fuchsia-500 h-1.5"
                      />
                      <span className="text-xs font-mono text-slate-600 w-8 text-center">{customOutlineWidth}px</span>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setCustomPreview(null)}
                        className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                      >
                        {t('studioFull.step5.stickers.custom.cancelBtn')}
                      </button>
                      <button
                        type="button"
                        onClick={handleAddCustomIcon}
                        className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 text-white text-xs font-bold hover:opacity-95 shadow-md transition-opacity cursor-pointer"
                      >
                        {t('studioFull.step5.stickers.custom.addBtn')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── 4. Selected Sticker Studio Controls (Rotate in circle, resize, etc.) ── */}
            {selectedSticker && (
              <div className="mt-4 bg-gradient-to-r from-fuchsia-50 via-pink-50 to-purple-50 p-4 rounded-2xl border border-fuchsia-200 shadow-sm animate-fadeIn">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-fuchsia-800 flex items-center gap-1.5">
                    {t('studioFull.step5.stickers.controls.editing')} <span className="text-slate-800 truncate max-w-[140px]">{selectedSticker.label}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedStickerId(null)}
                    className="text-[11px] font-medium text-slate-400 hover:text-slate-700 px-2 py-0.5 rounded-lg hover:bg-white/80 transition-colors cursor-pointer"
                  >
                    {t('studioFull.step5.stickers.controls.deselect')}
                  </button>
                </div>

                {/* Circular Rotation Slider (0° - 360°) */}
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-[11px] font-bold text-slate-700 whitespace-nowrap flex items-center gap-1">
                    <span>🔄</span> {t('studioFull.step5.stickers.controls.rotationLabel')}
                  </span>
                  <button
                    type="button"
                    onClick={() => rotateSticker(selectedSticker.id, (selectedSticker.rotation - 15 + 360) % 360)}
                    className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-fuchsia-50 flex items-center justify-center transition-colors cursor-pointer"
                    title={t('studioFull.step5.stickers.controls.rotateLeftTitle')}
                  >
                    ↺
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={1}
                    value={selectedSticker.rotation}
                    onChange={(e) => rotateSticker(selectedSticker.id, Number(e.target.value))}
                    className="flex-1 accent-fuchsia-500 h-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => rotateSticker(selectedSticker.id, (selectedSticker.rotation + 15) % 360)}
                    className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-fuchsia-50 flex items-center justify-center transition-colors cursor-pointer"
                    title={t('studioFull.step5.stickers.controls.rotateRightTitle')}
                  >
                    ↻
                  </button>
                  <span className="text-[11px] font-mono font-bold text-fuchsia-600 w-10 text-right">
                    {selectedSticker.rotation}°
                  </span>
                </div>

                {/* Size Slider */}
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-[11px] font-bold text-slate-700 whitespace-nowrap flex items-center gap-1">
                    <span>🔍</span> {t('studioFull.step5.stickers.controls.sizeLabel')}
                  </span>
                  <button
                    type="button"
                    onClick={() => resizeSticker(selectedSticker.id, selectedSticker.size - 0.02)}
                    className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-fuchsia-50 flex items-center justify-center transition-colors cursor-pointer"
                    title={t('studioFull.step5.stickers.controls.zoomOutTitle')}
                  >
                    -
                  </button>
                  <input
                    type="range"
                    min={0.06}
                    max={0.45}
                    step={0.01}
                    value={selectedSticker.size}
                    onChange={(e) => resizeSticker(selectedSticker.id, Number(e.target.value))}
                    className="flex-1 accent-fuchsia-500 h-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => resizeSticker(selectedSticker.id, selectedSticker.size + 0.02)}
                    className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-fuchsia-50 flex items-center justify-center transition-colors cursor-pointer"
                    title={t('studioFull.step5.stickers.controls.zoomInTitle')}
                  >
                    +
                  </button>
                  <span className="text-[11px] font-mono text-slate-500 w-10 text-right">
                    {Math.round(selectedSticker.size * 100)}%
                  </span>
                </div>

                {/* Quick actions for selected sticker */}
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => rotate180Circle(selectedSticker.id)}
                    className="py-1.5 px-2 rounded-xl bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-fuchsia-50 hover:text-fuchsia-700 flex items-center justify-center gap-1 transition-all cursor-pointer"
                    title={t('studioFull.step5.stickers.controls.rotate180Title')}
                  >
                    🔄 180°
                  </button>
                  <button
                    type="button"
                    onClick={() => rotateSticker(selectedSticker.id, 0)}
                    className="py-1.5 px-2 rounded-xl bg-white border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-fuchsia-50 hover:text-fuchsia-700 flex items-center justify-center gap-1 transition-all cursor-pointer"
                    title={t('studioFull.step5.stickers.controls.resetAngleTitle')}
                  >
                    {t('studioFull.step5.stickers.controls.resetAngleBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateSticker(selectedSticker.id)}
                    className="py-1.5 px-2 rounded-xl bg-white border border-slate-200 text-[11px] font-bold text-blue-600 hover:bg-blue-50 flex items-center justify-center gap-1 transition-all cursor-pointer"
                  >
                    {t('studioFull.step5.stickers.controls.duplicateBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSticker(selectedSticker.id)}
                    className="py-1.5 px-2 rounded-xl bg-white border border-slate-200 text-[11px] font-bold text-red-600 hover:bg-red-50 flex items-center justify-center gap-1 transition-all cursor-pointer"
                  >
                    {t('studioFull.step5.stickers.controls.deleteBtn')}
                  </button>
                </div>
              </div>
            )}

            {/* Sticker summary bar */}
            {stickers.length > 0 && (
              <div className="mt-3 flex items-center justify-between bg-fuchsia-50/70 rounded-xl px-3.5 py-2 border border-fuchsia-200/80">
                <p className="text-[11px] text-fuchsia-800 font-medium">
                  {t('studioFull.step5.stickers.summary', { count: stickers.length })}
                </p>
                <button
                  type="button"
                  onClick={() => { setStickers([]); setSelectedStickerId(null) }}
                  className="text-[11px] text-red-500 font-bold hover:text-red-700 transition-colors cursor-pointer"
                >
                  {t('studioFull.step5.stickers.clearAll')}
                </button>
              </div>
            )}
          </div>
          </details>

          {/* ── Feature 4: Text studio ── */}
          <details className="group overflow-hidden rounded-2xl border border-fuchsia-100 bg-gradient-to-br from-white via-fuchsia-50/50 to-violet-50/70 shadow-sm">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 to-violet-500 text-sm font-bold text-white shadow-sm">5</span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">{t('studioFull.step5.text.sectionTitle')}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {textSticker.trim() ? t('studioFull.step5.text.drafting', { text: textSticker.trim() }) : t('studioFull.step5.text.sectionDesc')}
                  </span>
                </span>
              </span>
              <span className="flex flex-none items-center gap-2">
                <span className="hidden rounded-full border border-fuchsia-100 bg-white/80 px-2.5 py-1 text-[10px] font-semibold text-fuchsia-700 sm:inline">
                  Google Fonts
                </span>
                <svg className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </summary>

            <div className="space-y-3 border-t border-fuchsia-100/80 p-4">
              <div className="flex flex-col gap-2">
                <label htmlFor="capture-text" className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  {t('studioFull.step5.text.contentLabel')}
                </label>
                <div className="flex gap-2">
                  <input
                    id="capture-text"
                    value={textSticker}
                    onChange={(event) => setTextSticker(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter') void addTextSticker() }}
                    maxLength={40}
                    placeholder={t('studioFull.step5.text.placeholder')}
                    aria-label={t('studioFull.step5.text.contentAria')}
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-xs outline-none transition focus:border-fuchsia-300 focus:ring-4 focus:ring-fuchsia-100"
                  />
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 shadow-xs transition hover:border-fuchsia-200" title={t('studioFull.step5.text.colorTitle')}>
                    <span className="hidden sm:inline">{t('studioFull.step5.text.colorLabel')}</span>
                    <input
                      type="color"
                      value={textColor}
                      onChange={(event) => setTextColor(event.target.value)}
                      aria-label={t('studioFull.step5.text.colorAria')}
                      className="h-7 w-7 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span>{t('studioFull.step5.text.hint')}</span>
                  <span>{textSticker.length}/40</span>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{t('studioFull.step5.text.chooseFont')}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">{t('studioFull.step5.text.chooseFontHint')}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FONT_CATEGORIES.map((category) => (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setFontCategory(category)}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                        fontCategory === category
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'border border-slate-200 bg-white/80 text-slate-500 hover:border-fuchsia-200 hover:text-fuchsia-700'
                      }`}
                    >
                      {category === 'all' ? t('studioFull.step5.text.fontCategoryAll') : category}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">⌕</span>
                <input
                  value={fontQuery}
                  onChange={(event) => setFontQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && fontQuery.trim()) void selectFont(fontQuery.trim())
                  }}
                  placeholder={t('studioFull.step5.text.fontSearchPlaceholder')}
                  aria-label={t('studioFull.step5.text.fontSearchAria')}
                  className="w-full rounded-xl border border-slate-200 bg-white/90 py-2 pl-9 pr-3 text-xs text-slate-700 outline-none transition focus:border-fuchsia-300 focus:ring-4 focus:ring-fuchsia-100"
                />
              </div>

              <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                {visibleFonts.map((font) => {
                  const isSelected = selectedFont === font.name
                  return (
                    <button
                      key={font.name}
                      type="button"
                      onClick={() => void selectFont(font.name)}
                      disabled={fontLoading}
                      aria-pressed={isSelected}
                      className={`group min-w-0 rounded-xl border px-3 py-2 text-left transition ${
                        isSelected
                          ? 'border-fuchsia-300 bg-white shadow-sm ring-2 ring-fuchsia-100'
                          : 'border-slate-200/80 bg-white/70 hover:border-fuchsia-200 hover:bg-white hover:shadow-xs'
                      }`}
                    >
                      <span
                        className="solo-capture-font-preview block truncate text-base leading-tight text-slate-800"
                        style={{ fontFamily: `"${font.name}", sans-serif` }}
                      >
                        {FONT_SAMPLE}
                      </span>
                      <span className="mt-1 flex items-center justify-between gap-1">
                        <span className={`truncate text-[9px] ${isSelected ? 'font-bold text-fuchsia-700' : 'text-slate-400'}`}>{font.name}</span>
                        {isSelected && <span className="text-[10px] font-bold text-fuchsia-600">✓</span>}
                      </span>
                    </button>
                  )
                })}
                {visibleFonts.length === 0 && (
                  <div className="col-span-full rounded-xl border border-dashed border-slate-200 bg-white/60 px-3 py-3 text-center">
                    <p className="text-xs text-slate-500">{t('studioFull.step5.text.noFonts')}</p>
                    <button
                      type="button"
                      onClick={() => void selectFont(fontQuery.trim())}
                      disabled={fontLoading || !fontQuery.trim() || !/^[A-Za-z0-9][A-Za-z0-9 .-]{0,79}$/.test(fontQuery.trim())}
                      className="mt-1 text-[11px] font-bold text-fuchsia-700 hover:text-fuchsia-900 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {t('studioFull.step5.text.tryLoadGoogleFont', { name: fontQuery || t('studioFull.step5.text.defaultFontName') })}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 border-t border-fuchsia-100/80 pt-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center justify-between rounded-xl bg-white/80 px-3 py-2 shadow-xs">
                  <div className="min-w-0">
                    <span className="block text-[9px] font-semibold uppercase tracking-wide text-slate-400">{t('studioFull.step5.text.selectedFontLabel')}</span>
                    <span className="solo-capture-font-preview block truncate text-sm text-slate-800" style={{ fontFamily: `"${selectedFont}", sans-serif`, fontWeight }}>
                      {textSticker.trim() || FONT_SAMPLE}
                    </span>
                  </div>
                  <select
                    value={fontWeight}
                    onChange={(event) => setFontWeight(Number(event.target.value))}
                    aria-label={t('studioFull.step5.text.fontWeightAria')}
                    className="ml-2 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] text-slate-600"
                  >
                    <option value={400}>{t('studioFull.step5.text.weights.light')}</option>
                    <option value={500}>{t('studioFull.step5.text.weights.medium')}</option>
                    <option value={600}>{t('studioFull.step5.text.weights.semibold')}</option>
                    <option value={700}>{t('studioFull.step5.text.weights.bold')}</option>
                    <option value={800}>{t('studioFull.step5.text.weights.extrabold')}</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => void addTextSticker()}
                  disabled={!textSticker.trim() || fontLoading}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-violet-600 px-5 text-xs font-bold text-white shadow-md shadow-fuchsia-200 transition hover:-translate-y-0.5 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                >
                  {fontLoading ? (
                    <>
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      {t('studioFull.step5.text.loadingFont')}
                    </>
                  ) : (
                    <>{t('studioFull.step5.text.addBtn')}</>
                  )}
                </button>
              </div>
              {fontError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[11px] font-medium text-red-600">{fontError}</p>}
            </div>
          </details>


        </div>
      </div>

      {/* ── 3. Bottom Action Buttons matching ReviewScreen & FrameSelector ── */}
      <div className={`mt-8 flex items-center ${onBack ? 'justify-between' : 'justify-end'}`}>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="px-6 py-3 rounded-full bg-white border border-gray-200 text-gray-700 font-bold text-sm shadow-sm hover:bg-gray-50 transition-all flex items-center gap-2 cursor-pointer"
          >
            <span>←</span>
            <span>{t('studioFull.step5.backBtn')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (canvases.processed && canvases.original) {
              onNext(canvases.processed, canvases.original, selectedFilter)
            }
          }}
          disabled={!canvases.processed}
          className="px-8 py-3.5 rounded-full bg-gradient-to-r from-[#89CFF0] to-[#38bdf8] text-gray-900 font-bold text-sm shadow-sm hover:opacity-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <span>{t('studioFull.step5.finishBtn')}</span>
          <span>→</span>
        </button>
      </div>
    </div>
  )
}
