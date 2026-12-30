import axiosInstance from '../../../shared/api/axios'

export type DriveExportStatus = 'PENDING' | 'UPLOADING' | 'DONE' | 'FAILED' | 'EXPIRED'
export type DriveShareMode = 'MEMBERS' | 'LINK'
export type DriveSourceType = 'room' | 'booking'

export interface AdminDriveExportItem {
  id: string
  sourceType: DriveSourceType
  sourceId: string
  sourceCode: string
  sourceLabel: string
  status: DriveExportStatus
  shareMode: DriveShareMode
  sharedEmails: string[]
  unsharedEmails: string[]
  driveFolderId: string | null
  driveFolderUrl: string | null
  rawDriveFolderUrl: string | null
  totalFiles: number
  uploadedFiles: number
  error: string | null
  attempts: number
  expiresAt: string | null
  remindedAt: string | null
  deletedAt: string | null
  createdAt: string
  finishedAt: string | null
  requester: {
    id?: string
    username?: string
    email?: string
  } | null
}

export interface AdminDriveStats {
  total: number
  active: number
  uploading: number
  expiringSoon: number
  failed: number
  expired: number
  totalUploadedFiles: number
}

export interface AdminDriveListResponse {
  data: AdminDriveExportItem[]
  total: number
  page: number
  limit: number
  totalPages: number
  stats: AdminDriveStats
  rootFolder: {
    id: string | null
    name: string
    url: string | null
  }
}

export interface AdminDriveQuery {
  page?: number
  limit?: number
  status?: DriveExportStatus
  sourceType?: DriveSourceType
  shareMode?: DriveShareMode
  search?: string
}

function unwrap<T>(payload: any): T {
  if (payload && typeof payload === 'object' && 'data' in payload && 'statusCode' in payload) {
    return payload.data as T
  }
  return payload as T
}

export const driveExportsAdminApi = {
  getList: async (params?: AdminDriveQuery): Promise<AdminDriveListResponse> => {
    const res = await axiosInstance.get('/drive-exports/admin/list', { params })
    return unwrap<AdminDriveListResponse>(res.data)
  },

  retry: async (id: string) => {
    const res = await axiosInstance.post(`/drive-exports/${id}/retry`)
    return unwrap(res.data)
  },

  updateShareMode: async (id: string, shareMode: DriveShareMode) => {
    const res = await axiosInstance.patch(`/drive-exports/${id}/share-mode`, { shareMode })
    return unwrap(res.data)
  },

  extend: async (id: string, days: number) => {
    const res = await axiosInstance.patch(`/drive-exports/${id}/extend`, { days })
    return unwrap(res.data)
  },

  deleteEarly: async (id: string) => {
    const res = await axiosInstance.delete(`/drive-exports/admin/${id}`)
    return unwrap(res.data)
  },

  runCleanup: async (): Promise<{ reminded: number; deleted: number; failed: number }> => {
    const res = await axiosInstance.post('/drive-exports/admin/cleanup')
    return unwrap(res.data)
  },

  requestExport: async (payload: {
    sourceType: DriveSourceType
    sourceId: string
    shareMode?: DriveShareMode
  }): Promise<AdminDriveExportItem> => {
    const res = await axiosInstance.post('/drive-exports', payload)
    return unwrap<AdminDriveExportItem>(res.data)
  },

  getBySource: async (
    sourceType: DriveSourceType,
    sourceId: string,
  ): Promise<AdminDriveExportItem> => {
    const res = await axiosInstance.get(`/drive-exports/by-source/${sourceType}/${sourceId}`)
    return unwrap<AdminDriveExportItem>(res.data)
  },
}
