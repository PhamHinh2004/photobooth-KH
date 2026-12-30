import React, { useCallback, useEffect, useState } from 'react'
import {
  Button,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  message,
} from 'antd'
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderKanban,
  FolderSync,
  Globe,
  HardDrive,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import dayjs from 'dayjs'
import {
  driveExportsAdminApi,
  type AdminDriveExportItem,
  type AdminDriveListResponse,
  type DriveExportStatus,
  type DriveShareMode,
  type DriveSourceType,
} from '@/features/admin/api/driveExports.admin.api'

const STATUS_META: Record<
  DriveExportStatus,
  { label: string; color: string }
> = {
  PENDING: { label: 'Chờ xử lý', color: 'default' },
  UPLOADING: { label: 'Đang tải lên', color: 'processing' },
  DONE: { label: 'Đang hoạt động', color: 'success' },
  FAILED: { label: 'Thất bại', color: 'error' },
  EXPIRED: { label: 'Đã xóa / Hết hạn', color: 'warning' },
}

const AdminDriveFoldersPage: React.FC = () => {
  const [data, setData] = useState<AdminDriveListResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [cleanupLoading, setCleanupLoading] = useState(false)
  const [actionId, setActionId] = useState<string | null>(null)

  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(15)
  const [statusFilter, setStatusFilter] = useState<DriveExportStatus | undefined>()
  const [sourceFilter, setSourceFilter] = useState<DriveSourceType | undefined>()
  const [shareFilter, setShareFilter] = useState<DriveShareMode | undefined>()
  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  const [extendTarget, setExtendTarget] = useState<AdminDriveExportItem | null>(null)
  const [extendDays, setExtendDays] = useState<number>(7)
  const [extendSaving, setExtendSaving] = useState(false)

  const fetchList = useCallback(async () => {
    setLoading(true)
    try {
      const res = await driveExportsAdminApi.getList({
        page,
        limit,
        status: statusFilter,
        sourceType: sourceFilter,
        shareMode: shareFilter,
        search: searchQuery || undefined,
      })
      setData(res)
    } catch (err: any) {
      message.error(
        err?.response?.data?.message || 'Không thể tải danh sách thư mục Google Drive',
      )
    } finally {
      setLoading(false)
    }
  }, [page, limit, statusFilter, sourceFilter, shareFilter, searchQuery])

  useEffect(() => {
    void fetchList()
  }, [fetchList])

  const handleRunCleanup = async () => {
    setCleanupLoading(true)
    try {
      const result = await driveExportsAdminApi.runCleanup()
      message.success(
        `Đã quét dọn dẹp: nhắc hạn ${result.reminded} thư mục, xóa ${result.deleted} thư mục quá hạn${
          result.failed > 0 ? ` (${result.failed} lỗi)` : ''
        }`,
      )
      void fetchList()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Chạy tác vụ dọn dẹp thất bại')
    } finally {
      setCleanupLoading(false)
    }
  }

  const handleRetry = async (item: AdminDriveExportItem) => {
    setActionId(item.id)
    try {
      await driveExportsAdminApi.retry(item.id)
      message.success(`Đã kích hoạt tải lại thư mục ${item.sourceCode}`)
      void fetchList()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể thử lại tiến trình tải lên')
    } finally {
      setActionId(null)
    }
  }

  const handleToggleShareMode = async (item: AdminDriveExportItem) => {
    const nextMode: DriveShareMode = item.shareMode === 'MEMBERS' ? 'LINK' : 'MEMBERS'
    setActionId(item.id)
    try {
      await driveExportsAdminApi.updateShareMode(item.id, nextMode)
      message.success(
        nextMode === 'LINK'
          ? `Đã chuyển thư mục ${item.sourceCode} sang chế độ Ai có link`
          : `Đã chuyển thư mục ${item.sourceCode} sang chế độ Chỉ thành viên`,
      )
      void fetchList()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể cập nhật quyền chia sẻ')
    } finally {
      setActionId(null)
    }
  }

  const handleDeleteEarly = async (item: AdminDriveExportItem) => {
    setActionId(item.id)
    try {
      await driveExportsAdminApi.deleteEarly(item.id)
      message.success(`Đã xóa vĩnh viễn thư mục Google Drive của ${item.sourceCode}`)
      void fetchList()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Xóa thư mục Google Drive thất bại')
    } finally {
      setActionId(null)
    }
  }

  const handleConfirmExtend = async () => {
    if (!extendTarget) return
    setExtendSaving(true)
    try {
      await driveExportsAdminApi.extend(extendTarget.id, extendDays)
      message.success(
        `Đã gia hạn thư mục ${extendTarget.sourceCode} thêm ${extendDays} ngày`,
      )
      setExtendTarget(null)
      void fetchList()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Gia hạn thư mục thất bại')
    } finally {
      setExtendSaving(false)
    }
  }

  const stats = data?.stats
  const rootFolder = data?.rootFolder

  const columns = [
    {
      title: 'Phòng / Nguồn',
      key: 'source',
      width: 230,
      render: (_: unknown, r: AdminDriveExportItem) => (
        <div>
          <div className="flex items-center gap-1.5">
            <Tag color={r.sourceType === 'room' ? 'purple' : 'blue'} className="!m-0">
              {r.sourceType === 'room' ? 'NHÓM' : 'BOOKING'}
            </Tag>
            <span className="font-mono text-xs font-bold text-[var(--adm-text)]">
              #{r.sourceCode}
            </span>
          </div>
          <div className="mt-1 truncate text-xs font-medium text-[var(--adm-text-muted)]">
            {r.sourceLabel}
          </div>
          {r.requester && (
            <div className="mt-0.5 truncate text-[11px] text-slate-400">
              Chủ phòng: {r.requester.username || r.requester.email}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái & Tệp',
      key: 'status',
      width: 190,
      render: (_: unknown, r: AdminDriveExportItem) => {
        const meta = STATUS_META[r.status] || { label: r.status, color: 'default' }
        return (
          <div>
            <Tag color={meta.color}>{meta.label}</Tag>
            <div className="mt-1 text-xs font-mono text-[var(--adm-text-muted)]">
              {r.uploadedFiles}/{r.totalFiles} tệp · lần thử #{r.attempts}
            </div>
            {r.error && (
              <Tooltip title={r.error}>
                <div className="mt-0.5 max-w-[175px] truncate text-[11px] text-rose-500">
                  {r.error}
                </div>
              </Tooltip>
            )}
          </div>
        )
      },
    },
    {
      title: 'Quyền chia sẻ',
      key: 'share',
      width: 200,
      render: (_: unknown, r: AdminDriveExportItem) => (
        <div>
          {r.shareMode === 'LINK' ? (
            <Tag color="gold" className="inline-flex items-center gap-1">
              <Globe size={12} /> Ai có link
            </Tag>
          ) : (
            <Tag color="cyan" className="inline-flex items-center gap-1">
              <Users size={12} /> Thành viên ({r.sharedEmails.length})
            </Tag>
          )}
          {r.unsharedEmails.length > 0 && (
            <Tooltip title={`Chưa cấp quyền email ngoài Google: ${r.unsharedEmails.join(', ')}`}>
              <div className="mt-1 text-[11px] text-amber-600 cursor-help">
                +{r.unsharedEmails.length} email ngoài Google
              </div>
            </Tooltip>
          )}
        </div>
      ),
    },
    {
      title: 'Thư mục Drive',
      key: 'folder',
      width: 190,
      render: (_: unknown, r: AdminDriveExportItem) => {
        if (r.driveFolderUrl && !r.deletedAt) {
          return (
            <div className="space-y-1">
              <a
                href={r.driveFolderUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
              >
                <ExternalLink size={13} />
                Mở trên Google Drive
              </a>
              {r.driveFolderId && (
                <div className="max-w-[170px] truncate font-mono text-[10px] text-slate-400">
                  ID: {r.driveFolderId}
                </div>
              )}
            </div>
          )
        }
        if (r.deletedAt) {
          return (
            <span className="text-xs text-slate-400">
              Đã xóa {dayjs(r.deletedAt).format('DD/MM HH:mm')}
            </span>
          )
        }
        return <span className="text-xs text-slate-400">Chưa sẵn sàng</span>
      },
    },
    {
      title: 'Thời hạn 7 ngày',
      key: 'ttl',
      width: 190,
      render: (_: unknown, r: AdminDriveExportItem) => {
        if (!r.expiresAt) return <span className="text-xs text-slate-400">—</span>
        const remainingHours = dayjs(r.expiresAt).diff(dayjs(), 'hour')
        const remainingDays = Math.ceil(remainingHours / 24)
        const isDeleted = Boolean(r.deletedAt || r.status === 'EXPIRED')

        return (
          <div>
            <div className="text-xs font-medium text-[var(--adm-text)]">
              {dayjs(r.expiresAt).format('DD/MM/YYYY HH:mm')}
            </div>
            {!isDeleted && (
              <div
                className={`mt-0.5 text-[11px] font-semibold ${
                  remainingHours <= 0
                    ? 'text-rose-600'
                    : remainingDays <= 2
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                }`}
              >
                {remainingHours <= 0
                  ? 'Đã quá hạn (chờ xóa)'
                  : `Còn ${remainingDays} ngày`}
              </div>
            )}
          </div>
        )
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 240,
      align: 'right' as const,
      render: (_: unknown, r: AdminDriveExportItem) => {
        const isDeleted = Boolean(r.deletedAt || r.status === 'EXPIRED')
        const busy = actionId === r.id

        return (
          <Space size={6} wrap className="justify-end">
            {(r.status === 'FAILED' || r.status === 'UPLOADING') && (
              <Tooltip title="Chạy lại tải các tệp còn thiếu vào thư mục cũ">
                <Button
                  size="small"
                  loading={busy}
                  onClick={() => void handleRetry(r)}
                  icon={<RefreshCw size={13} />}
                >
                  Thử lại
                </Button>
              </Tooltip>
            )}

            {!isDeleted && r.status === 'DONE' && (
              <>
                <Tooltip
                  title={
                    r.shareMode === 'MEMBERS'
                      ? 'Chuyển sang Ai có link đều xem được'
                      : 'Chuyển về Chỉ thành viên Google'
                  }
                >
                  <Button
                    size="small"
                    loading={busy}
                    onClick={() => void handleToggleShareMode(r)}
                  >
                    {r.shareMode === 'MEMBERS' ? 'Mở Link' : 'Khóa Link'}
                  </Button>
                </Tooltip>

                <Tooltip title="Gia hạn thêm ngày lưu trữ trên Google Drive">
                  <Button
                    size="small"
                    icon={<CalendarPlus size={13} />}
                    onClick={() => {
                      setExtendTarget(r)
                      setExtendDays(7)
                    }}
                  >
                    Gia hạn
                  </Button>
                </Tooltip>
              </>
            )}

            {!isDeleted && (
              <Popconfirm
                title="Xóa sớm thư mục trên Google Drive?"
                description="Thư mục và toàn bộ ảnh/video trên Drive sẽ bị xóa vĩnh viễn ngay lập tức."
                okText="Xóa ngay"
                cancelText="Hủy"
                okButtonProps={{ danger: true }}
                onConfirm={() => void handleDeleteEarly(r)}
              >
                <Tooltip title="Xóa thư mục trên Google Drive ngay lập tức">
                  <Button
                    size="small"
                    danger
                    loading={busy}
                    icon={<Trash2 size={13} />}
                  />
                </Tooltip>
              </Popconfirm>
            )}
          </Space>
        )
      },
    },
  ]

  return (
    <div className="space-y-6 p-5 md:p-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[var(--adm-text)] m-0">
              Quản lý Thư mục Google Drive
            </h1>
            {rootFolder?.url && (
              <a
                href={rootFolder.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600 hover:bg-emerald-500/20"
              >
                <HardDrive size={13} />
                Thư mục gốc: {rootFolder.name}
                <ExternalLink size={12} />
              </a>
            )}
          </div>
          <p className="mt-1 text-sm text-[var(--adm-text-muted)]">
            Theo dõi toàn bộ thư mục album chụp nhóm & sự kiện đồng bộ lên Google Drive của studio, điều chỉnh quyền chia sẻ, gia hạn hoặc dọn dẹp sớm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            icon={<RefreshCw size={14} />}
            loading={loading}
            onClick={() => void fetchList()}
          >
            Làm mới
          </Button>
          <Popconfirm
            title="Chạy quét nhắc hạn & xóa thư mục quá 7 ngày ngay bây giờ?"
            description="Hệ thống sẽ gửi thông báo nhắc các album còn ≤ 2 ngày và xóa vĩnh viễn các thư mục đã quá hạn."
            okText="Chạy ngay"
            cancelText="Đóng"
            onConfirm={() => void handleRunCleanup()}
          >
            <Button
              type="primary"
              loading={cleanupLoading}
              icon={<Sparkles size={14} />}
              className="!bg-emerald-600 hover:!bg-emerald-700 !border-none !font-semibold inline-flex items-center gap-1.5"
            >
              Quét dọn dẹp 7 ngày
            </Button>
          </Popconfirm>
        </div>
      </div>

      {/* Thẻ chỉ số tổng quan */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-[var(--adm-border)] bg-[var(--adm-surface)] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--adm-text-muted)]">
            <span>Đang lưu trên Drive</span>
            <CheckCircle2 size={16} className="text-emerald-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-600 font-mono">
            {stats?.active ?? 0}
          </div>
          <div className="mt-1 text-xs text-[var(--adm-text-muted)]">
            Tổng {stats?.totalUploadedFiles ?? 0} tệp đang chiếm dung lượng
          </div>
        </div>

        <div className="rounded-xl border border-[var(--adm-border)] bg-[var(--adm-surface)] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--adm-text-muted)]">
            <span>Đang đồng bộ</span>
            <FolderSync size={16} className="text-sky-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-sky-600 font-mono">
            {stats?.uploading ?? 0}
          </div>
          <div className="mt-1 text-xs text-[var(--adm-text-muted)]">
            Tiến trình PENDING / UPLOADING
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-amber-700">
            <span>Sắp tự xóa (≤ 2 ngày)</span>
            <Clock size={16} className="text-amber-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-amber-600 font-mono">
            {stats?.expiringSoon ?? 0}
          </div>
          <div className="mt-1 text-xs text-amber-700/80">
            Có thể gia hạn thêm nếu khách yêu cầu
          </div>
        </div>

        <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-rose-700">
            <span>Tải lên lỗi</span>
            <AlertTriangle size={16} className="text-rose-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-rose-600 font-mono">
            {stats?.failed ?? 0}
          </div>
          <div className="mt-1 text-xs text-rose-700/80">
            Bấm Thử lại để đẩy nốt các tệp thiếu
          </div>
        </div>

        <div className="rounded-xl border border-[var(--adm-border)] bg-[var(--adm-surface)] p-4">
          <div className="flex items-center justify-between text-xs font-medium text-[var(--adm-text-muted)]">
            <span>Đã dọn dẹp</span>
            <FolderKanban size={16} className="text-slate-400" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[var(--adm-text)] font-mono">
            {stats?.expired ?? 0}
          </div>
          <div className="mt-1 text-xs text-[var(--adm-text-muted)]">
            Trên tổng số {stats?.total ?? 0} lượt xuất
          </div>
        </div>
      </div>

      {/* Bộ lọc & Tìm kiếm */}
      <div className="rounded-xl border border-[var(--adm-border)] bg-[var(--adm-surface)] p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <Input
              allowClear
              placeholder="Tìm mã phòng, tên phòng, email thành viên, folder ID..."
              prefix={<Search size={14} className="text-slate-400" />}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onPressEnter={() => {
                setPage(1)
                setSearchQuery(searchInput)
              }}
              className="max-w-xs"
            />
            <Button
              onClick={() => {
                setPage(1)
                setSearchQuery(searchInput)
              }}
            >
              Tìm
            </Button>

            <Select
              allowClear
              placeholder="Trạng thái"
              value={statusFilter}
              onChange={(val) => {
                setPage(1)
                setStatusFilter(val)
              }}
              style={{ width: 165 }}
              options={[
                { value: 'DONE', label: 'Đang hoạt động' },
                { value: 'UPLOADING', label: 'Đang tải lên' },
                { value: 'PENDING', label: 'Chờ xử lý' },
                { value: 'FAILED', label: 'Thất bại' },
                { value: 'EXPIRED', label: 'Đã xóa / Hết hạn' },
              ]}
            />

            <Select
              allowClear
              placeholder="Loại nguồn"
              value={sourceFilter}
              onChange={(val) => {
                setPage(1)
                setSourceFilter(val)
              }}
              style={{ width: 145 }}
              options={[
                { value: 'room', label: 'Chụp nhóm' },
                { value: 'booking', label: 'Booking sự kiện' },
              ]}
            />

            <Select
              allowClear
              placeholder="Chế độ chia sẻ"
              value={shareFilter}
              onChange={(val) => {
                setPage(1)
                setShareFilter(val)
              }}
              style={{ width: 165 }}
              options={[
                { value: 'MEMBERS', label: 'Chỉ thành viên' },
                { value: 'LINK', label: 'Ai có link' },
              ]}
            />
          </div>
        </div>

        <div className="mt-4">
          <Table
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={data?.data || []}
            scroll={{ x: 1120 }}
            pagination={{
              current: page,
              pageSize: limit,
              total: data?.total || 0,
              showSizeChanger: true,
              pageSizeOptions: ['10', '15', '30', '50'],
              onChange: (nextPage, nextSize) => {
                setPage(nextPage)
                setLimit(nextSize)
              },
              showTotal: (total) => `Tổng ${total} thư mục`,
            }}
          />
        </div>
      </div>

      {/* Modal Gia hạn */}
      <Modal
        title={`Gia hạn lưu trữ Google Drive — #${extendTarget?.sourceCode || ''}`}
        open={Boolean(extendTarget)}
        onCancel={() => setExtendTarget(null)}
        onOk={() => void handleConfirmExtend()}
        confirmLoading={extendSaving}
        okText="Xác nhận gia hạn"
        cancelText="Hủy"
      >
        <div className="space-y-3 py-2">
          <p className="text-sm text-slate-600 m-0">
            Thời hạn xóa hiện tại:{' '}
            <strong>
              {extendTarget?.expiresAt
                ? dayjs(extendTarget.expiresAt).format('DD/MM/YYYY HH:mm')
                : 'Chưa đặt'}
            </strong>
          </p>
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium">Cộng thêm số ngày (1–30):</span>
            <InputNumber
              min={1}
              max={30}
              value={extendDays}
              onChange={(val) => setExtendDays(Number(val || 7))}
            />
          </div>
          <p className="text-xs text-slate-500 m-0">
            Sau khi gia hạn, cờ nhắc hạn trước 2 ngày sẽ được đặt lại để hệ thống tự động nhắc lại khách đúng hạn mới.
          </p>
        </div>
      </Modal>
    </div>
  )
}

export default AdminDriveFoldersPage
