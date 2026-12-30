import { create } from 'zustand'
import i18n from '@/shared/i18n'
import type { FilterPreset, Frame, PhotoEditorDraft } from '@/shared/types/capture.types'
import type { RoomEditPolicy } from '@/shared/types/group-edit-policy.types'
import filtersData from '@/shared/data/filters.json'

const FILTER_PRESETS = filtersData as FilterPreset[]

interface EditSessionBase {
  ownerAccountId: string
  roomId?: string
  roomCode?: string
}

export interface SoloEditSession extends EditSessionBase {
  kind: 'solo'
  photos: string[]
  frame: Frame
  draft?: PhotoEditorDraft
}

export interface GroupEditSession extends EditSessionBase {
  kind: 'group'
  roomId: string
  roomCode: string
  editPolicy: RoomEditPolicy
  photos: string[]
  frame: Frame
  draft?: PhotoEditorDraft
  recordingId?: string
  gifId?: string
}

export interface GroupEditInfoSession extends EditSessionBase {
  kind: 'group-info'
  roomId: string
  roomCode: string
  editPolicy: 'host_only'
}

export type PostProductionSession = SoloEditSession | GroupEditSession | GroupEditInfoSession

interface PostProductionState {
  session: PostProductionSession | null
  resources: Set<string>
  isHydrated: boolean
  hydratedOwnerAccountId: string | null
  isDismissed: boolean
  persistenceError: string | null
  hydrateSession: (ownerAccountId: string) => Promise<void>
  startSession: (session: PostProductionSession) => void
  updateDraft: (draft: PhotoEditorDraft, resources: string[]) => void
  updateSoloCapture: (photos: string[], frame: Frame) => void
  updateGroupMedia: (roomId: string, recordingId?: string, gifId?: string) => void
  clearSession: (roomId?: string) => void
  clearSoloSession: (ownerAccountId: string) => void
  dismissSession: () => void
  resumeSession: () => void
}

interface PersistedPostProductionSession {
  ownerAccountId: string
  session: PostProductionSession
  resourceUrls: string[]
  isDismissed: boolean
}

interface LoadedPostProductionSession extends PersistedPostProductionSession {
  resources: { url: string; blob: Blob }[]
}

interface PersistedPostProductionResource {
  key: string
  url: string
  blob?: Blob
  data?: ArrayBuffer
}

const DATABASE_NAME = 'photobooth-post-production'
const DATABASE_VERSION = 2
const SESSION_STORE = 'sessions'
const RESOURCE_STORE = 'resources'
const resourceBlobCache = new Map<string, Blob>()
const persistedResourceKeys = new Set<string>()
const hydrationPromises = new Map<string, Promise<void>>()
let saveTimer: ReturnType<typeof setTimeout> | null = null
let saveVersion = 0
let databasePromise: Promise<IDBDatabase> | null = null
let hydrationVersion = 0

function openDatabase(): Promise<IDBDatabase> {
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(SESSION_STORE)) {
          request.result.createObjectStore(SESSION_STORE, { keyPath: 'ownerAccountId' })
        }
        if (!request.result.objectStoreNames.contains(RESOURCE_STORE)) {
          request.result.createObjectStore(RESOURCE_STORE, { keyPath: 'key' })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => {
        databasePromise = null
        reject(request.error ?? new Error(i18n.t('captureExtra.postProductionStore.openDbError')))
      }
    })
  }
  return databasePromise
}

async function readPersistedSession(ownerAccountId: string): Promise<LoadedPostProductionSession | undefined> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([SESSION_STORE, RESOURCE_STORE], 'readonly')
    const request = transaction.objectStore(SESSION_STORE).get(ownerAccountId)
    request.onsuccess = () => {
      const persisted = request.result as PersistedPostProductionSession | undefined
      if (!persisted) {
        resolve(undefined)
        return
      }

      const resourceUrls = persisted.resourceUrls ?? []
      const resourceRequests = resourceUrls.map((url) =>
        transaction.objectStore(RESOURCE_STORE).get(getResourceKey(ownerAccountId, url)))
      if (resourceRequests.length === 0) {
        resolve({ ...persisted, resources: [] })
        return
      }

      const resources: { url: string; blob: Blob }[] = []
      let completed = 0
      resourceRequests.forEach((resourceRequest, index) => {
        resourceRequest.onsuccess = () => {
          const resource = resourceRequest.result as PersistedPostProductionResource | undefined
          const blob = resource?.blob ?? (resource?.data ? new Blob([resource.data]) : undefined)
          if (!resource || !blob) {
            reject(new Error(i18n.t('captureExtra.postProductionStore.missingMediaError')))
            return
          }
          resources[index] = { url: resource.url, blob }
          persistedResourceKeys.add(resource.key)
          completed += 1
          if (completed === resourceRequests.length) {
            resolve({ ...persisted, resources })
          }
        }
        resourceRequest.onerror = () => reject(resourceRequest.error ?? new Error(i18n.t('captureExtra.postProductionStore.readMediaError')))
      })
    }
    request.onerror = () => reject(request.error ?? new Error(i18n.t('captureExtra.postProductionStore.readSessionError')))
    transaction.onerror = () => reject(transaction.error ?? new Error(i18n.t('captureExtra.postProductionStore.readSessionError')))
  })
}

function getResourceKey(ownerAccountId: string, url: string) {
  return `${ownerAccountId}:${url}`
}

async function writePersistedSession(
  session: PersistedPostProductionSession,
  resources: { url: string; data: ArrayBuffer }[],
): Promise<void> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([SESSION_STORE, RESOURCE_STORE], 'readwrite')
    const sessionStore = transaction.objectStore(SESSION_STORE)
    const resourceStore = transaction.objectStore(RESOURCE_STORE)
    const previousRequest = sessionStore.get(session.ownerAccountId)
    const keysToAdd: string[] = []
    const keysToDelete: string[] = []
    previousRequest.onsuccess = () => {
      const previous = previousRequest.result as PersistedPostProductionSession | undefined
      const nextKeys = new Set(session.resourceUrls.map((url) => getResourceKey(session.ownerAccountId, url)))
      ;(previous?.resourceUrls ?? []).forEach((url) => {
        const key = getResourceKey(session.ownerAccountId, url)
        if (!nextKeys.has(key)) {
          resourceStore.delete(key)
          keysToDelete.push(key)
        }
      })
      resources.forEach(({ url, data }) => {
        const key = getResourceKey(session.ownerAccountId, url)
        if (persistedResourceKeys.has(key)) return
        resourceStore.put({ key, url, data } satisfies PersistedPostProductionResource)
        keysToAdd.push(key)
      })
      sessionStore.put(session)
    }
    transaction.oncomplete = () => {
      keysToDelete.forEach((key) => persistedResourceKeys.delete(key))
      keysToAdd.forEach((key) => persistedResourceKeys.add(key))
      resolve()
    }
    transaction.onerror = (event) => {
      const requestError = event.target instanceof IDBRequest ? event.target.error : null
      reject(requestError ?? transaction.error ?? new Error(i18n.t('captureExtra.postProductionStore.saveSessionError')))
    }
    transaction.onabort = () => reject(transaction.error ?? new Error(i18n.t('captureExtra.postProductionStore.saveAbortedError')))
  })
}

async function deletePersistedSession(ownerAccountId: string): Promise<void> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([SESSION_STORE, RESOURCE_STORE], 'readwrite')
    const sessionStore = transaction.objectStore(SESSION_STORE)
    const resourceStore = transaction.objectStore(RESOURCE_STORE)
    const request = sessionStore.get(ownerAccountId)
    const deletedKeys: string[] = []
    request.onsuccess = () => {
      const persisted = request.result as PersistedPostProductionSession | undefined
      ;(persisted?.resourceUrls ?? []).forEach((url) => {
        const key = getResourceKey(ownerAccountId, url)
        resourceStore.delete(key)
        deletedKeys.push(key)
      })
      sessionStore.delete(ownerAccountId)
    }
    transaction.oncomplete = () => {
      deletedKeys.forEach((key) => persistedResourceKeys.delete(key))
      resolve()
    }
    transaction.onerror = () => reject(transaction.error ?? new Error(i18n.t('captureExtra.postProductionStore.deleteSessionError')))
    transaction.onabort = () => reject(transaction.error ?? new Error(i18n.t('captureExtra.postProductionStore.deleteAbortedError')))
  })
}

function revokeResources(resources: Set<string>) {
  resources.forEach((url) => {
    URL.revokeObjectURL(url)
    resourceBlobCache.delete(url)
  })
}

function getBlobUrls(values: string[]) {
  return values.filter((value) => value.startsWith('blob:'))
}

function collectBlobUrls(value: unknown, urls = new Set<string>()): Set<string> {
  if (typeof value === 'string' && value.startsWith('blob:')) {
    urls.add(value)
  } else if (Array.isArray(value)) {
    value.forEach((item) => collectBlobUrls(item, urls))
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((item) => collectBlobUrls(item, urls))
  }
  return urls
}

function replaceBlobUrls<T>(value: T, replacements: Map<string, string>): T {
  if (typeof value === 'string') return (replacements.get(value) ?? value) as T
  if (Array.isArray(value)) return value.map((item) => replaceBlobUrls(item, replacements)) as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, replaceBlobUrls(item, replacements)]),
    ) as T
  }
  return value
}

function getPersistenceErrorMessage(error: unknown) {
  if (typeof DOMException !== 'undefined' && error instanceof DOMException) {
    if (error.name === 'QuotaExceededError') {
      return i18n.t('captureExtra.postProductionStore.quotaExceededError')
    }
    return error.message ? `${error.name}: ${error.message}` : error.name
  }
  if (error instanceof Error && error.message) return error.message
  return i18n.t('captureExtra.postProductionStore.saveSessionError')
}

function schedulePersistence(
  getState: () => PostProductionState,
  reportError: (error: string | null) => void,
) {
  const version = ++saveVersion
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    void persistSession(getState, version).then(() => {
      if (version === saveVersion) reportError(null)
    }).catch((error: unknown) => {
      const message = getPersistenceErrorMessage(error)
      if (version === saveVersion) {
        reportError(message)
        console.error('Không thể lưu tiến trình hậu kỳ:', error)
      }
    })
  }, 250)
}

async function persistSession(getState: () => PostProductionState, version: number) {
  const { session, isDismissed } = getState()
  if (!session) return

  const urls = collectBlobUrls(session)
  const persistedResources = await Promise.all(Array.from(urls, async (url) => {
    let blob = resourceBlobCache.get(url)
    if (!blob) {
      const response = await fetch(url)
      if (!response.ok) throw new Error(i18n.t('captureExtra.postProductionStore.readTempImageError', { status: response.status }))
      blob = await response.blob()
      resourceBlobCache.set(url, blob)
    }
    return { url, blob }
  }))

  if (version !== saveVersion) return
  const resourcesToWrite = await Promise.all(
    persistedResources
      .filter(({ url }) => !persistedResourceKeys.has(getResourceKey(session.ownerAccountId, url)))
      .map(async ({ url, blob }) => ({ url, data: await blob.arrayBuffer() })),
  )
  if (version !== saveVersion) return
  await writePersistedSession({
    ownerAccountId: session.ownerAccountId,
    session,
    resourceUrls: persistedResources.map(({ url }) => url),
    isDismissed,
  }, resourcesToWrite)
}

export const usePostProductionStore = create<PostProductionState>((set, get) => ({
  session: null,
  resources: new Set(),
  isHydrated: false,
  hydratedOwnerAccountId: null,
  isDismissed: false,
  persistenceError: null,
  hydrateSession: async (ownerAccountId) => {
    if (get().hydratedOwnerAccountId === ownerAccountId) return
    const pending = hydrationPromises.get(ownerAccountId)
    if (pending) return pending

    const version = ++hydrationVersion
    set({ isHydrated: false, hydratedOwnerAccountId: null })
    const hydration = (async () => {
      try {
        const persisted = await readPersistedSession(ownerAccountId)
        if (version !== hydrationVersion) return
        const previousResources = get().resources
        revokeResources(previousResources)
        if (!persisted || persisted.ownerAccountId !== ownerAccountId) {
          set({
            session: null,
            resources: new Set(),
            isDismissed: persisted?.isDismissed ?? false,
            isHydrated: true,
            hydratedOwnerAccountId: ownerAccountId,
            persistenceError: null,
          })
          return
        }

        const replacements = new Map<string, string>()
        const resources = new Set<string>()
        const persistedResources = persisted.resources ?? []
        persistedResources.forEach(({ url, blob }) => {
          const restoredUrl = URL.createObjectURL(blob)
          replacements.set(url, restoredUrl)
          resources.add(restoredUrl)
          resourceBlobCache.set(restoredUrl, blob)
        })
        set({
          session: replaceBlobUrls(persisted.session, replacements),
          resources,
          isDismissed: persisted.isDismissed ?? false,
          isHydrated: true,
          hydratedOwnerAccountId: ownerAccountId,
          persistenceError: null,
        })
      } catch (error) {
        if (version !== hydrationVersion) return
        revokeResources(get().resources)
        set({
          session: null,
          resources: new Set(),
          isDismissed: false,
          isHydrated: true,
          hydratedOwnerAccountId: ownerAccountId,
          persistenceError: null,
        })
        throw error
      }
    })()
    hydrationPromises.set(ownerAccountId, hydration)
    try {
      await hydration
    } finally {
      hydrationPromises.delete(ownerAccountId)
    }
  },
  startSession: (session) => {
    const state = get()
    const isSameGroupSession = state.session?.kind === 'group'
      && session.kind === 'group'
      && state.session.roomId === session.roomId
      && state.session.ownerAccountId === session.ownerAccountId
    if (!isSameGroupSession) revokeResources(state.resources)
    const resources = new Set(isSameGroupSession ? state.resources : [])
    getBlobUrls('photos' in session ? session.photos : []).forEach((url) => resources.add(url))
    set({ session, resources, isDismissed: false, persistenceError: null })
    schedulePersistence(get, (persistenceError) => set({ persistenceError }))
  },
  updateDraft: (draft, urls) => {
    set((state) => {
      if (!state.session || state.session.kind === 'group-info') return state
      const resources = new Set(state.resources)
      getBlobUrls(urls).forEach((url) => resources.add(url))
      return {
        resources,
        session: { ...state.session, draft },
      }
    })
    schedulePersistence(get, (persistenceError) => set({ persistenceError }))
  },
  updateSoloCapture: (photos, frame) => {
    set((state) => state.session?.kind === 'solo'
      ? { session: { ...state.session, photos, frame } }
      : state)
    schedulePersistence(get, (persistenceError) => set({ persistenceError }))
  },
  updateGroupMedia: (roomId, recordingId, gifId) => {
    set((state) => {
      if (state.session?.kind !== 'group' || state.session.roomId !== roomId) return state
      return {
        session: {
          ...state.session,
          ...(recordingId ? { recordingId } : {}),
          ...(gifId ? { gifId } : {}),
        },
      }
    })
    schedulePersistence(get, (persistenceError) => set({ persistenceError }))
  },
  clearSession: (roomId) => {
    const state = get()
    if (roomId && state.session?.roomId !== roomId) return
    const ownerAccountId = state.session?.ownerAccountId
    ++saveVersion
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = null
    revokeResources(state.resources)
    set({ session: null, resources: new Set(), isDismissed: false })
    if (ownerAccountId) {
      void deletePersistedSession(ownerAccountId).catch((error: unknown) => {
        console.error('Không thể xóa tiến trình hậu kỳ đã lưu:', error)
      })
    }
  },
  clearSoloSession: (ownerAccountId) => {
    const state = get()
    if (state.session?.kind !== 'solo' || state.session.ownerAccountId !== ownerAccountId) return
    ++saveVersion
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = null
    revokeResources(state.resources)
    set({ session: null, resources: new Set(), isDismissed: false })
    void deletePersistedSession(ownerAccountId).catch((error: unknown) => {
      console.error('Không thể xóa tiến trình hậu kỳ đã lưu:', error)
    })
  },
  dismissSession: () => {
    set({ isDismissed: true })
    schedulePersistence(get, (persistenceError) => set({ persistenceError }))
  },
  resumeSession: () => {
    set({ isDismissed: false })
    schedulePersistence(get, (persistenceError) => set({ persistenceError }))
  },
}))

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = null
    const version = ++saveVersion
    void persistSession(usePostProductionStore.getState, version).catch((error: unknown) => {
      console.warn('Không thể lưu tiến trình hậu kỳ khi trang đang rời đi:', error)
    })
  })
}

export function createEmptyPhotoEditorDraft(photoCount = 0): PhotoEditorDraft {
  return {
    selectedFilter: FILTER_PRESETS[0],
    backgroundRemovedPhotos: Array.from({ length: photoCount }, () => null),
    slotBackgrounds: Array.from({ length: photoCount }, () => '#ffffff'),
    slotBackgroundImages: Array.from({ length: photoCount }, () => null),
    backgroundColor: '#ffffff',
    stickers: [],
    textSticker: '',
    textColor: '#d946ef',
    selectedFont: 'Dancing Script',
    fontWeight: 700,
    customPreview: null,
    customOutlineColor: '#ffffff',
    customOutlineWidth: 3,
    selectedStickerId: null,
  }
}
