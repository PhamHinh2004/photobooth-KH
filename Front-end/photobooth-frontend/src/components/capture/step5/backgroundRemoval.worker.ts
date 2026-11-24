import { removeBackground } from '@imgly/background-removal'

interface RemoveBackgroundRequest {
  type: 'remove-background'
  image: Blob
}

type RemoveBackgroundResponse =
  | { type: 'progress'; key: string; current: number; total: number }
  | { type: 'success'; image: Blob }
  | { type: 'error'; message: string }

self.addEventListener('message', (event: MessageEvent<RemoveBackgroundRequest>) => {
  if (event.data.type !== 'remove-background') return

  void removeBackground(event.data.image, {
    progress: (key, current, total) => {
      self.postMessage({ type: 'progress', key, current, total } satisfies RemoveBackgroundResponse)
    },
  }).then((image) => {
    self.postMessage({ type: 'success', image } satisfies RemoveBackgroundResponse)
  }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Không thể tách nền ảnh này.'
    self.postMessage({ type: 'error', message } satisfies RemoveBackgroundResponse)
  })
})
