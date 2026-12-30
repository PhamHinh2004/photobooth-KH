import axiosInstance from '../../../shared/api/axios'
import type { Frame, FrameTypeStyle, GifRecord, PhotoRecord, RecordingRecord } from '@/shared/types/capture.types'

export async function getActiveTypeStyles(): Promise<FrameTypeStyle[]> {
  const res = await axiosInstance.get<FrameTypeStyle[]>('/type-styles')
  return res.data
}

export async function getFrames(name?: string): Promise<Frame[]> {
  const url = name ? `/frames?name=${encodeURIComponent(name)}` : '/frames'
  const res = await axiosInstance.get<Frame[]>(url)
  return res.data
}

export async function getFramesByAspectRatio(aspectRatio: string, name?: string): Promise<Frame[]> {
  const url = name
    ? `/frames/aspect-ratio/${aspectRatio}?name=${encodeURIComponent(name)}`
    : `/frames/aspect-ratio/${aspectRatio}`
  const res = await axiosInstance.get<Frame[]>(url)
  return res.data
}

export async function getFrameById(id: string): Promise<Frame> {
  const res = await axiosInstance.get<Frame>(`/frames/${id}`)
  return res.data
}

export async function getCustomerByAccountId(accountId: string) {
  const res = await axiosInstance.get(`/customers/account/${accountId}`)
  return res.data
}

export async function savePhoto(params: {
  accountId?: string
  bookingId?: string
  frameId?: string
  processedBlob: Blob
  originalBlob: Blob
}): Promise<PhotoRecord> {
  const formData = new FormData()
  if (params.accountId) formData.append('accountId', params.accountId)
  if (params.bookingId) formData.append('bookingId', params.bookingId)
  if (params.frameId) formData.append('frameId', params.frameId)
  formData.append('mediaType', 'photo')
  formData.append('processedFile', params.processedBlob, 'processed.png')
  formData.append('originalFile', params.originalBlob, 'original.png')

  const res = await axiosInstance.post<PhotoRecord>('/photos', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  })
  return res.data
}

export async function saveRecording(params: {
  accountId?: string
  bookingId?: string
  videoBlob: Blob
}): Promise<RecordingRecord> {
  const formData = new FormData()
  if (params.accountId) formData.append('accountId', params.accountId)
  if (params.bookingId) formData.append('bookingId', params.bookingId)
  formData.append('file', params.videoBlob, 'recording.webm')

  const res = await axiosInstance.post<RecordingRecord>('/recordings', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  })
  return res.data
}

export async function saveGif(params: {
  accountId?: string
  bookingId?: string
  gifType: string
  gifBlob: Blob
}): Promise<GifRecord> {
  const formData = new FormData()
  if (params.accountId) formData.append('accountId', params.accountId)
  if (params.bookingId) formData.append('bookingId', params.bookingId)
  formData.append('gifType', params.gifType)
  formData.append('file', params.gifBlob, 'animated.gif')

  const res = await axiosInstance.post<GifRecord>('/gifs', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  })
  return res.data
}

export async function createSessionResult(params: {
  accountId?: string
  bookingId?: string
  sessionType: 'single' | 'group'
  photoId?: string
  recordingId?: string
  gifId?: string
}) {
  const res = await axiosInstance.post('/session-results', params)
  return res.data
}

export async function getBookingSessionResults(bookingId: string) {
  const res = await axiosInstance.get(`/session-results/booking/${bookingId}`)
  return res.data
}
