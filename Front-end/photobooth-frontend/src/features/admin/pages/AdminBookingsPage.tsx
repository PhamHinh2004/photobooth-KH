import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Button,
  DatePicker,
  Drawer,
  Input,
  Modal,
  Popconfirm,
  Progress,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  message,
} from 'antd'
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  EyeOutlined,
  GiftOutlined,
  ReloadOutlined,
  SearchOutlined,
  SyncOutlined,
} from '@ant-design/icons'
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Clock,
  ExternalLink,
  Film,
  FolderUp,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react'
import dayjs from 'dayjs'
import {
  BOOKING_CAPTURE_EARLY_MINUTES,
  BOOKING_CAPTURE_GRACE_MINUTES,
  bookingApi,
  formatTimeRemainingShort,
  type BookingResponse,
  type BookingSessionItem,
  type BookingSessionsResponse,
} from '@/features/booking/api/booking.api'
import {
  driveExportsAdminApi,
  type AdminDriveExportItem,
  type DriveShareMode,
} from '@/features/admin/api/driveExports.admin.api'
import { BookingFramesModal } from '@/features/admin/components/BookingFramesModal'

const STATUS_META: Record<
  BookingResponse['status'],
  { label: string; color: string }
> = {
  pending_payment: { label: 'Chờ thanh toán', color: 'gold' },
  confirmed: { label: 'Đã xác nhận', color: 'green' },
  in_progress: { label: 'Đang thực hiện', color: 'processing' },
  completed: { label: 'Hoàn thành', color: 'blue' },
  cancelled: { label: 'Đã hủy', color: 'red' },
  expired: { label: 'Quá hạn', color: 'default' },
}

const PAYMENT_STATUS_META: Record<string, { label: string; color: string }> = {
  pending: { label: 'Chờ TT', color: 'gold' },
  paid: { label: 'Đã thanh toán', color: 'green' },
  failed: { label: 'Thất bại', color: 'red' },
  cancelled: { label: 'Đã hủy', color: 'default' },
  refunded: { label: 'Đã hoàn tiền', color: 'purple' },
}

const AdminBookingsPage = () => {
  const navigate = useNavigate()
  const [bookings, setBookings] = useState<BookingResponse[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null)

  const [stats, setStats] = useState({
    total: 0,
    pending_payment: 0,
    confirmed: 0,
    in_progress: 0,
    completed: 0,
    cancelled: 0,
    expired: 0,
  })

  // Drawer chi tiết
  const [selectedBooking, setSelectedBooking] = useState<BookingResponse | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerTab, setDrawerTab] = useState<'info' | 'frames' | 'gallery'>('info')
  const [drawerDetailLoading, setDrawerDetailLoading] = useState(false)
  const [nextStatus, setNextStatus] = useState<BookingResponse['status']>('confirmed')
  const [adminNote, setAdminNote] = useState('')
  const [updating, setUpdating] = useState(false)

  // Quản lý Frame & Booth cho Booking
  const [frameModalOpen, setFrameModalOpen] = useState(false)
  const [savingFrames, setSavingFrames] = useState(false)
  const [removingFrameId, setRemovingFrameId] = useState<string | null>(null)
  const [startingBooth, setStartingBooth] = useState(false)

  // Thư viện ảnh đã chụp & Drive Export
  const [sessionsData, setSessionsData] = useState<BookingSessionsResponse | null>(null)
  const [sessionsLoading, setSessionsLoading] = useState(false)
  const [previewSession, setPreviewSession] = useState<BookingSessionItem | null>(null)
  const [driveStatus, setDriveStatus] = useState<AdminDriveExportItem | null>(null)
  const [driveLoading, setDriveLoading] = useState(false)
  const [driveExporting, setDriveExporting] = useState(false)

  // Modal xác nhận Bàn giao Album & Xuất Google Drive
  const [deliverModalOpen, setDeliverModalOpen] = useState(false)
  const [deliverShareMode, setDeliverShareMode] = useState<DriveShareMode>('MEMBERS')
  const [deliveringAlbum, setDeliveringAlbum] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  // Modal xử lý hoàn tiền
  const [refundModalOpen, setRefundModalOpen] = useState(false)
  const [refundNote, setRefundNote] = useState('')
  const [processingRefund, setProcessingRefund] = useState(false)

  const fetchStats = async () => {
    try {
      const res = await bookingApi.getAdminBookingStats()
      setStats(res)
    } catch {
      // ignore
    }
  }

  const fetchBookings = async (targetPage = page) => {
    try {
      setLoading(true)
      const res = await bookingApi.getAdminBookings({
        page: targetPage,
        limit: 10,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        search: search.trim() || undefined,
        from_date: dateRange?.[0] ? dateRange[0].startOf('day').toISOString() : undefined,
        to_date: dateRange?.[1] ? dateRange[1].endOf('day').toISOString() : undefined,
      })
      setBookings(res.data || [])
      setTotal(res.meta?.total || 0)
    } catch {
      message.error('Không thể tải danh sách đặt lịch')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchStats()
  }, [])

  useEffect(() => {
    if (!drawerOpen) return
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [drawerOpen])

  useEffect(() => {
    fetchBookings(1)
    setPage(1)
  }, [statusFilter, dateRange])

  // Tự động polling tiến trình Google Drive khi đang PENDING hoặc UPLOADING
  useEffect(() => {
    if (!drawerOpen || !selectedBooking?.id) return
    if (driveStatus?.status !== 'PENDING' && driveStatus?.status !== 'UPLOADING') return

    const bookingId = selectedBooking.id
    const timer = window.setInterval(() => {
      void driveExportsAdminApi
        .getBySource('booking', bookingId)
        .then((res) => {
          setDriveStatus(res)
          if (res.status === 'DONE') {
            message.success('Đã xuất xong Album lên Google Drive & gửi thông báo cho khách!')
            void fetchBookings(page)
          } else if (res.status === 'FAILED') {
            message.error(res.error || 'Xuất Google Drive thất bại')
          }
        })
        .catch(() => undefined)
    }, 2500)

    return () => window.clearInterval(timer)
  }, [drawerOpen, driveStatus?.status, selectedBooking?.id, page])

  const fetchBookingExtras = async (bookingId: string) => {
    setDrawerDetailLoading(true)
    setSessionsLoading(true)
    setDriveLoading(true)
    try {
      const [detailRes, sessionsRes] = await Promise.all([
        bookingApi.getBookingDetail(bookingId),
        bookingApi.getAdminBookingSessions(bookingId),
      ])
      setSelectedBooking(detailRes)
      setNextStatus(detailRes.status)
      setSessionsData(sessionsRes)
    } catch {
      // Keep record fallback if detail request fails
    } finally {
      setDrawerDetailLoading(false)
      setSessionsLoading(false)
    }

    try {
      const driveRes = await driveExportsAdminApi.getBySource('booking', bookingId)
      setDriveStatus(driveRes)
    } catch {
      setDriveStatus(null)
    } finally {
      setDriveLoading(false)
    }
  }

  const openDetailDrawer = (record: BookingResponse, initialTab: 'info' | 'frames' | 'gallery' = 'info') => {
    setSelectedBooking(record)
    setNextStatus(record.status)
    setAdminNote('')
    setDrawerTab(initialTab)
    setSessionsData(null)
    setDriveStatus(null)
    setDrawerOpen(true)
    void fetchBookingExtras(record.id)
  }

  const handleSaveBookingFrames = async (frameIds: string[]) => {
    if (!selectedBooking) return
    try {
      setSavingFrames(true)
      const updated = await bookingApi.setAdminBookingFrames(selectedBooking.id, {
        frame_ids: frameIds,
      })
      setSelectedBooking(updated)
      setFrameModalOpen(false)
      message.success(
        frameIds.length > 0
          ? `Đã lưu ${frameIds.length} frame cho ca booking!`
          : 'Đã gỡ toàn bộ frame khỏi booking.',
      )
      void fetchBookings(page)
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Lưu danh sách frame thất bại')
    } finally {
      setSavingFrames(false)
    }
  }

  const handleMoveBookingFrame = async (index: number, direction: -1 | 1) => {
    if (!selectedBooking?.booking_frames) return
    const currentIds = selectedBooking.booking_frames
      .map((bf) => bf.approved_frame_id)
      .filter(Boolean)
    const targetIdx = index + direction
    if (targetIdx < 0 || targetIdx >= currentIds.length) return
    const reordered = [...currentIds]
    const [moved] = reordered.splice(index, 1)
    reordered.splice(targetIdx, 0, moved)

    try {
      setSavingFrames(true)
      const updated = await bookingApi.setAdminBookingFrames(selectedBooking.id, {
        frame_ids: reordered,
      })
      setSelectedBooking(updated)
      void fetchBookings(page)
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể đổi thứ tự frame')
    } finally {
      setSavingFrames(false)
    }
  }

  const handleRemoveSingleFrame = async (frameId: string) => {
    if (!selectedBooking) return
    try {
      setRemovingFrameId(frameId)
      const updated = await bookingApi.removeAdminBookingFrame(selectedBooking.id, frameId)
      setSelectedBooking(updated)
      message.success('Đã gỡ frame khỏi booking')
      void fetchBookings(page)
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể gỡ frame')
    } finally {
      setRemovingFrameId(null)
    }
  }

  const handleOpenBooth = async () => {
    if (!selectedBooking) return
    try {
      setStartingBooth(true)
      await bookingApi.startAdminBookingBooth(selectedBooking.id)
      setDrawerOpen(false)
      navigate(`/admin/bookings/${selectedBooking.id}/booth`)
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể mở Booth chụp ảnh')
    } finally {
      setStartingBooth(false)
    }
  }

  const handleExportDrive = async (modeOverride?: DriveShareMode) => {
    if (!selectedBooking) return
    try {
      setDriveExporting(true)
      const res = await driveExportsAdminApi.requestExport({
        sourceType: 'booking',
        sourceId: selectedBooking.id,
        shareMode: modeOverride || deliverShareMode,
      })
      setDriveStatus(res)
      message.success('Đã kích hoạt xuất Album lên Google Drive!')
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể tạo tiến trình xuất Google Drive')
    } finally {
      setDriveExporting(false)
    }
  }

  const handleRetryDrive = async () => {
    if (!driveStatus?.id) return
    try {
      setDriveExporting(true)
      const res = await driveExportsAdminApi.retry(driveStatus.id)
      setDriveStatus(res as AdminDriveExportItem)
      message.success('Đang thử tải lại thư mục Google Drive...')
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể thử lại tiến trình Drive')
    } finally {
      setDriveExporting(false)
    }
  }

  const handleUpdateStatus = async () => {
    if (!selectedBooking) return
    try {
      setUpdating(true)
      const updated = await bookingApi.updateAdminBookingStatus(selectedBooking.id, {
        status: nextStatus,
        note: adminNote.trim() || undefined,
      })
      message.success('Cập nhật trạng thái đơn đặt lịch thành công')
      setSelectedBooking({ ...selectedBooking, ...updated })
      setAdminNote('')
      fetchBookings(page)
      fetchStats()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Cập nhật trạng thái thất bại')
    } finally {
      setUpdating(false)
    }
  }

  const handleDeliverAlbum = async () => {
    if (!selectedBooking) return
    const hasSessions = (sessionsData?.summary.total_sessions ?? selectedBooking.sessions_count ?? 0) > 0
    try {
      setDeliveringAlbum(true)
      const updated = await bookingApi.updateAdminBookingStatus(selectedBooking.id, {
        album_delivered: true,
        status: 'completed',
        share_mode: deliverShareMode,
        auto_export_drive: hasSessions,
      })
      setSelectedBooking({ ...selectedBooking, ...updated })
      setNextStatus('completed')
      setDeliverModalOpen(false)

      if (hasSessions) {
        message.success('Đã bàn giao Album & đang tự động đẩy ảnh lên Google Drive cho khách!')
        try {
          const latestDrive = await driveExportsAdminApi.getBySource('booking', selectedBooking.id)
          setDriveStatus(latestDrive)
        } catch {
          setDriveStatus((prev) =>
            prev || {
              id: 'pending',
              sourceType: 'booking',
              sourceId: selectedBooking.id,
              sourceCode: `BK-${selectedBooking.id.slice(0, 8).toUpperCase()}`,
              sourceLabel: selectedBooking.event_type,
              status: 'PENDING',
              shareMode: deliverShareMode,
              sharedEmails: [],
              unsharedEmails: [],
              driveFolderId: null,
              driveFolderUrl: null,
              rawDriveFolderUrl: null,
              totalFiles: sessionsData?.summary.total_sessions || 0,
              uploadedFiles: 0,
              error: null,
              attempts: 1,
              expiresAt: null,
              remindedAt: null,
              deletedAt: null,
              createdAt: new Date().toISOString(),
              finishedAt: null,
              requester: null,
            },
          )
        }
      } else {
        message.success('Đã đánh dấu bàn giao Album & hoàn thành đơn!')
      }

      fetchBookings(page)
      fetchStats()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Thao tác thất bại')
    } finally {
      setDeliveringAlbum(false)
    }
  }

  const handleProcessRefund = async (decision: 'processed' | 'rejected') => {
    if (!selectedBooking?.refund?.id) return
    try {
      setProcessingRefund(true)
      await bookingApi.processAdminRefund(selectedBooking.refund.id, {
        status: decision,
        note: refundNote.trim() || undefined,
      })
      message.success(
        decision === 'processed' ? 'Đã duyệt hoàn tiền thành công' : 'Đã từ chối yêu cầu hoàn tiền',
      )
      setRefundModalOpen(false)
      setRefundNote('')
      const refreshed = await bookingApi.getBookingDetail(selectedBooking.id)
      setSelectedBooking(refreshed)
      fetchBookings(page)
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Xử lý hoàn tiền thất bại')
    } finally {
      setProcessingRefund(false)
    }
  }

  const statCards = [
    { key: 'all', label: 'Tổng đơn', value: stats.total, icon: <ClockCircleOutlined />, color: 'text-gray-800 bg-white border-gray-200' },
    { key: 'pending_payment', label: 'Chờ thanh toán', value: stats.pending_payment, icon: <ClockCircleOutlined />, color: 'text-amber-700 bg-amber-50 border-amber-200' },
    { key: 'confirmed', label: 'Đã xác nhận', value: stats.confirmed, icon: <CheckCircleOutlined />, color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
    { key: 'in_progress', label: 'Đang diễn ra', value: stats.in_progress, icon: <SyncOutlined />, color: 'text-blue-700 bg-blue-50 border-blue-200' },
    { key: 'completed', label: 'Hoàn thành', value: stats.completed, icon: <GiftOutlined />, color: 'text-purple-700 bg-purple-50 border-purple-200' },
    { key: 'cancelled', label: 'Đã hủy', value: stats.cancelled, icon: <CloseCircleOutlined />, color: 'text-rose-700 bg-rose-50 border-rose-200' },
  ]

  const columns = [
    {
      title: 'Mã đơn',
      dataIndex: 'id',
      key: 'id',
      width: 110,
      render: (id: string) => (
        <span className="font-mono font-bold text-xs text-purple-700">#{id.slice(0, 8).toUpperCase()}</span>
      ),
    },
    {
      title: 'Khách hàng',
      key: 'customer',
      render: (_: any, record: BookingResponse) => (
        <div>
          <div className="font-semibold text-gray-900">{record.contact_name}</div>
          <div className="text-xs text-gray-500">{record.phone}</div>
        </div>
      ),
    },
    {
      title: 'Sự kiện & Thời gian',
      key: 'event',
      render: (_: any, record: BookingResponse) => (
        <div>
          <div className="font-medium text-gray-800">{record.event_type}</div>
          <div className="text-xs text-gray-500">
            {dayjs(record.start_at).format('DD/MM/YYYY')} • {dayjs(record.start_at).format('HH:mm')} -{' '}
            {dayjs(record.end_at).format('HH:mm')}
          </div>
        </div>
      ),
    },
    {
      title: 'Địa điểm',
      dataIndex: 'address',
      key: 'address',
      ellipsis: true,
      render: (addr: string) => <span className="text-xs text-gray-600">{addr}</span>,
    },
    {
      title: 'Tổng tiền',
      dataIndex: 'total',
      key: 'total',
      width: 135,
      render: (val: number, record: BookingResponse) => (
        <div>
          <div className="font-mono font-bold text-gray-900">{Number(val).toLocaleString('vi-VN')}đ</div>
          {record.payment && (
            <span className="text-[11px] text-gray-500">
              {PAYMENT_STATUS_META[record.payment.status]?.label || record.payment.status}
            </span>
          )}
        </div>
      ),
    },
    {
      title: 'Frame ca chụp',
      key: 'frames',
      width: 150,
      render: (_: any, record: BookingResponse) => {
        const count = record.booking_frames?.length || 0
        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              openDetailDrawer(record, 'frames')
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
              count > 0
                ? 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100'
                : 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{count > 0 ? `${count} Frame` : 'Chưa gắn'}</span>
          </button>
        )
      },
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (status: BookingResponse['status']) => {
        const meta = STATUS_META[status] || { label: status, color: 'default' }
        return <Tag color={meta.color}>{meta.label}</Tag>
      },
    },
    {
      title: '',
      key: 'action',
      width: 90,
      align: 'right' as const,
      render: (_: any, record: BookingResponse) => (
        <Button size="small" icon={<EyeOutlined />} onClick={() => openDetailDrawer(record)}>
          Chi tiết
        </Button>
      ),
    },
  ]

  const hourlyBase = selectedBooking
    ? Math.max(0, Number(selectedBooking.subtotal) - Number(selectedBooking.addons_total || 0))
    : 0

  const assignedFrames = selectedBooking?.booking_frames || []
  const assignedFrameIds = assignedFrames
    .map((bf) => bf.approved_frame_id)
    .filter(Boolean)
  const canEditFrames = Boolean(
    selectedBooking &&
      selectedBooking.status !== 'cancelled' &&
      selectedBooking.status !== 'expired',
  )
  const opensAtMs = selectedBooking
    ? new Date(selectedBooking.start_at).getTime() - BOOKING_CAPTURE_EARLY_MINUTES * 60 * 1000
    : 0
  const closesAtMs = selectedBooking
    ? new Date(selectedBooking.end_at).getTime() + BOOKING_CAPTURE_GRACE_MINUTES * 60 * 1000
    : 0
  const isBeforeCaptureWindow = Boolean(selectedBooking && nowMs < opensAtMs)
  const isAfterCaptureWindow = Boolean(selectedBooking && nowMs > closesAtMs)
  const isWithinCaptureWindow = Boolean(
    selectedBooking && !isBeforeCaptureWindow && !isAfterCaptureWindow,
  )

  const canLaunchBooth = Boolean(
    selectedBooking &&
      (selectedBooking.status === 'confirmed' || selectedBooking.status === 'in_progress') &&
      assignedFrames.length > 0 &&
      isWithinCaptureWindow,
  )
  const canDeliverAlbum = Boolean(
    selectedBooking &&
      !selectedBooking.album_delivered_at &&
      (selectedBooking.status === 'confirmed' ||
        selectedBooking.status === 'in_progress' ||
        selectedBooking.status === 'completed') &&
      !isBeforeCaptureWindow,
  )
  const boothBlockedHint = !selectedBooking
    ? ''
    : selectedBooking.status === 'pending_payment'
      ? 'Đơn chưa thanh toán xong nên chưa thể mở Booth chụp.'
      : selectedBooking.status === 'completed'
        ? 'Đơn đã hoàn thành. Chuyển về Đang thực hiện nếu cần chụp bổ sung.'
        : selectedBooking.status === 'cancelled' || selectedBooking.status === 'expired'
          ? 'Đơn đã hủy hoặc quá hạn.'
          : isBeforeCaptureWindow
            ? `Chưa đến giờ chụp. Booth tự động mở trước ${BOOKING_CAPTURE_EARLY_MINUTES} phút lúc ${dayjs(opensAtMs).format('HH:mm DD/MM/YYYY')} (còn ${formatTimeRemainingShort(opensAtMs - nowMs)}).`
            : isAfterCaptureWindow
              ? `Đã quá giờ chụp của đơn (kết thúc lúc ${dayjs(selectedBooking.end_at).format('HH:mm DD/MM/YYYY')}).`
              : assignedFrames.length === 0
                ? 'Hãy gắn ít nhất 1 frame vào ca booking để mở Booth.'
                : 'Đã trong khung giờ chụp. Sẵn sàng mở Booth toàn màn hình!'

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Quản lý Đặt lịch</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Theo dõi đơn đặt lịch photobooth, cập nhật tiến độ sự kiện, bàn giao album và hoàn tiền.
          </p>
        </div>
        <Button
          icon={<ReloadOutlined />}
          onClick={() => {
            fetchStats()
            fetchBookings(page)
          }}
        >
          Làm mới
        </Button>
      </div>

      {/* Stat filter cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {statCards.map((card) => {
          const active = statusFilter === card.key
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setStatusFilter(card.key)}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${card.color} ${
                active ? 'ring-2 ring-purple-500 shadow-sm' : 'hover:opacity-90'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-medium opacity-80">
                <span>{card.label}</span>
                {card.icon}
              </div>
              <div className="text-2xl font-bold mt-1">{card.value}</div>
            </button>
          )
        })}
      </div>

      {/* Search & Date filter */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 flex flex-wrap items-center gap-3">
        <Input
          placeholder="Tìm tên khách, SĐT, địa điểm, loại sự kiện..."
          prefix={<SearchOutlined className="text-gray-400" />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onPressEnter={() => fetchBookings(1)}
          allowClear
          className="max-w-sm"
        />
        <DatePicker.RangePicker
          format="DD/MM/YYYY"
          placeholder={['Từ ngày', 'Đến ngày']}
          value={dateRange}
          onChange={(vals) => setDateRange(vals as any)}
        />
        <Button type="primary" onClick={() => fetchBookings(1)}>
          Lọc
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <Table
          rowKey="id"
          columns={columns}
          dataSource={bookings}
          loading={loading}
          onRow={(record) => ({
            onClick: () => openDetailDrawer(record),
            className: 'cursor-pointer',
          })}
          pagination={{
            current: page,
            pageSize: 10,
            total,
            showSizeChanger: false,
            onChange: (p) => {
              setPage(p)
              fetchBookings(p)
            },
          }}
        />
      </div>

      {/* Drawer Chi tiết Booking */}
      <Drawer
        title={
          selectedBooking ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span>Chi tiết đơn #{selectedBooking.id.slice(0, 8).toUpperCase()}</span>
              <Tag color={STATUS_META[selectedBooking.status]?.color}>
                {STATUS_META[selectedBooking.status]?.label}
              </Tag>
            </div>
          ) : (
            'Chi tiết đơn'
          )
        }
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={640}
      >
        {selectedBooking && (
          <div className="space-y-5 text-sm">
            {/* Banner khởi chạy Booth chụp ảnh cho ca booking */}
            <div className="relative overflow-hidden rounded-2xl border border-purple-200/80 bg-gradient-to-br from-slate-900 via-purple-950 to-fuchsia-950 p-4 text-white shadow-md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-fuchsia-300">
                    <Sparkles className="w-3.5 h-3.5" />
                    Studio Booth Sự Kiện
                  </div>
                  <div className="text-sm font-bold text-white">
                    {assignedFrames.length > 0
                      ? `Đã gắn ${assignedFrames.length} Frame • ${sessionsData?.summary.total_sessions ?? 0} lượt đã chụp`
                      : 'Chưa gắn Frame cho ca chụp này'}
                  </div>
                  <div className="text-xs text-slate-300 flex items-center gap-1.5">
                    {isBeforeCaptureWindow && (
                      <Clock className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" />
                    )}
                    <span>{boothBlockedHint}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {assignedFrames.length === 0 && canEditFrames && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerTab('frames')
                        setFrameModalOpen(true)
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-all cursor-pointer border border-white/20"
                    >
                      <Plus className="w-4 h-4" />
                      Gắn Frame
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!canLaunchBooth || startingBooth}
                    onClick={handleOpenBooth}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-500 text-white text-xs font-bold shadow-lg shadow-rose-500/30 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer border-0 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:scale-100"
                  >
                    {startingBooth ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang mở Booth...</span>
                      </>
                    ) : !isWithinCaptureWindow &&
                      (selectedBooking.status === 'confirmed' ||
                        selectedBooking.status === 'in_progress') ? (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>
                          {isBeforeCaptureWindow
                            ? `Mở lúc ${dayjs(opensAtMs).format('HH:mm')}`
                            : 'Đã hết giờ chụp'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-4 h-4" />
                        <span>Mở Booth Chụp Ảnh</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Thanh Tab điều hướng mượt */}
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-gray-100 rounded-xl border border-gray-200/80">
              {[
                { key: 'info', label: 'Thông tin đơn', icon: <EyeOutlined /> },
                {
                  key: 'frames',
                  label: `Frame (${assignedFrames.length})`,
                  icon: <Layers className="w-3.5 h-3.5" />,
                },
                {
                  key: 'gallery',
                  label: `Ảnh đã chụp (${sessionsData?.summary.total_sessions ?? 0})`,
                  icon: <ImageIcon className="w-3.5 h-3.5" />,
                },
              ].map((tab) => {
                const active = drawerTab === tab.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setDrawerTab(tab.key as any)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer border-0 ${
                      active
                        ? 'bg-white text-purple-700 shadow-sm'
                        : 'bg-transparent text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {tab.icon}
                    <span className="truncate">{tab.label}</span>
                  </button>
                )
              })}
            </div>

            {drawerTab === 'info' && (
              <div className="space-y-5 animate-fadeIn">
                {/* Cập nhật trạng thái */}
                <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-3">
                  <div className="font-semibold text-gray-800">Cập nhật trạng thái đơn</div>
                  <div className="flex gap-2">
                    <Select
                      className="flex-1"
                      value={nextStatus}
                      onChange={setNextStatus}
                      options={Object.entries(STATUS_META).map(([value, meta]) => ({
                        value,
                        label: meta.label,
                        disabled:
                          isBeforeCaptureWindow &&
                          (value === 'in_progress' || value === 'completed'),
                      }))}
                    />
                    <Button type="primary" loading={updating} onClick={handleUpdateStatus}>
                      Cập nhật
                    </Button>
                  </div>
                  <Input
                    placeholder="Ghi chú nội bộ khi cập nhật (tùy chọn)"
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                  />
                </div>

                {/* Thông tin khách hàng */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                    Thông tin khách hàng
                  </div>
                  <div className="bg-white p-3.5 rounded-xl border border-gray-200 space-y-1.5">
                    <div className="font-semibold text-gray-900">{selectedBooking.contact_name}</div>
                    <div className="text-gray-600">SĐT: {selectedBooking.phone}</div>
                    <div className="text-gray-600">Email: {selectedBooking.email}</div>
                  </div>
                </div>

                {/* Thông tin sự kiện */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                    Thông tin sự kiện
                  </div>
                  <div className="bg-white p-3.5 rounded-xl border border-gray-200 space-y-1.5">
                    <div className="font-semibold text-purple-700">{selectedBooking.event_type}</div>
                    <div className="text-gray-700">
                      {dayjs(selectedBooking.start_at).format('DD/MM/YYYY')} |{' '}
                      {dayjs(selectedBooking.start_at).format('HH:mm')} -{' '}
                      {dayjs(selectedBooking.end_at).format('HH:mm')}
                    </div>
                    <div className="text-gray-600">{selectedBooking.address}</div>
                    {selectedBooking.album_delivered_at && (
                      <div className="text-emerald-600 text-xs font-medium">
                        Đã bàn giao Album lúc {dayjs(selectedBooking.album_delivered_at).format('DD/MM/YYYY HH:mm')}
                      </div>
                    )}
                  </div>
                </div>

                {/* Dịch vụ Add-ons (Snapshot) */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                    Dịch vụ Add-ons đã chọn
                  </div>
                  <div className="bg-white p-3.5 rounded-xl border border-gray-200 space-y-2">
                    {selectedBooking.booking_addons && selectedBooking.booking_addons.length > 0 ? (
                      selectedBooking.booking_addons.map((ba) => (
                        <div key={ba.id} className="flex justify-between items-center text-xs">
                          <span className="text-gray-800 font-medium">✓ {ba.addon_name_snapshot}</span>
                          <span className="font-mono text-purple-700 font-semibold">
                            {Number(ba.price_at_booking) === 0
                              ? 'Miễn phí'
                              : `${Number(ba.price_at_booking).toLocaleString('vi-VN')}đ`}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="text-xs text-gray-500">
                        {selectedBooking.add_on || 'Không chọn add-on bổ sung'}
                      </div>
                    )}
                  </div>
                </div>

                {/* Bảng giá */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                    Bảng giá chi tiết
                  </div>
                  <div className="bg-white p-4 rounded-xl border border-gray-200 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-gray-600">Thuê buồng & Frame</span>
                      <span className="font-mono font-medium">{hourlyBase.toLocaleString('vi-VN')}đ</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Dịch vụ Add-ons</span>
                      <span className="font-mono font-medium">
                        {Number(selectedBooking.addons_total || 0).toLocaleString('vi-VN')}đ
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Phí vận chuyển</span>
                      <span className="font-mono font-medium">
                        {Number(selectedBooking.travel_fee).toLocaleString('vi-VN')}đ
                      </span>
                    </div>
                    {Number(selectedBooking.discount_total) > 0 && (
                      <div className="flex justify-between text-pink-600 font-medium">
                        <span>Giảm giá đặt sớm</span>
                        <span className="font-mono">
                          -{Number(selectedBooking.discount_total).toLocaleString('vi-VN')}đ
                        </span>
                      </div>
                    )}
                    <div className="border-t border-gray-100 pt-2 flex justify-between text-sm font-bold text-gray-900">
                      <span>TỔNG THANH TOÁN</span>
                      <span className="font-mono text-purple-700">
                        {Number(selectedBooking.total).toLocaleString('vi-VN')}đ
                      </span>
                    </div>
                  </div>
                </div>

                {/* Thanh toán & Hoàn tiền */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                    Thanh toán & Hoàn tiền
                  </div>
                  <div className="bg-white p-3.5 rounded-xl border border-gray-200 space-y-2 text-xs">
                    {selectedBooking.payment ? (
                      <>
                        <div className="flex justify-between items-center">
                          <span className="font-semibold">ZaloPay / VietQR</span>
                          <Tag color={PAYMENT_STATUS_META[selectedBooking.payment.status]?.color}>
                            {PAYMENT_STATUS_META[selectedBooking.payment.status]?.label ||
                              selectedBooking.payment.status}
                          </Tag>
                        </div>
                        <div className="text-gray-600 font-mono">
                          Mã GD: {selectedBooking.payment.transaction_id || selectedBooking.payment.payment_link_id || '—'}
                        </div>
                        {selectedBooking.payment.paid_at && (
                          <div className="text-gray-500">
                            Thanh toán lúc: {dayjs(selectedBooking.payment.paid_at).format('DD/MM/YYYY HH:mm')}
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="text-gray-400">Chưa có thông tin thanh toán</span>
                    )}

                    {selectedBooking.refund && (
                      <div className="mt-2 pt-2 border-t border-gray-100 space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-rose-700">Yêu cầu hoàn tiền</span>
                          <Tag
                            color={
                              selectedBooking.refund.status === 'processed'
                                ? 'green'
                                : selectedBooking.refund.status === 'rejected'
                                ? 'red'
                                : 'gold'
                            }
                          >
                            {selectedBooking.refund.status.toUpperCase()}
                          </Tag>
                        </div>
                        <div>Số tiền: {Number(selectedBooking.refund.amount).toLocaleString('vi-VN')}đ</div>
                        <div className="text-gray-600">Lý do: {selectedBooking.refund.reason}</div>
                      </div>
                    )}
                  </div>
                </div>

                {selectedBooking.note && (
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                      Ghi chú
                    </div>
                    <div className="bg-amber-50/60 p-3 rounded-xl border border-amber-200 text-xs text-gray-700">
                      {selectedBooking.note}
                    </div>
                  </div>
                )}

                {/* Quick actions */}
                <Space className="w-full justify-end pt-2 border-t border-gray-100">
                  {selectedBooking.album_delivered_at &&
                    driveStatus?.driveFolderUrl && (
                      <a
                        href={driveStatus.driveFolderUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Mở Google Drive
                      </a>
                    )}
                  {!selectedBooking.album_delivered_at &&
                    (selectedBooking.status === 'confirmed' ||
                      selectedBooking.status === 'in_progress' ||
                      selectedBooking.status === 'completed') && (
                      <Tooltip
                        title={
                          isBeforeCaptureWindow
                            ? `Chưa tới giờ sự kiện (mở bàn giao từ ${dayjs(opensAtMs).format('HH:mm DD/MM/YYYY')})`
                            : undefined
                        }
                      >
                        <Button
                          type="primary"
                          ghost
                          disabled={!canDeliverAlbum}
                          icon={
                            isBeforeCaptureWindow ? (
                              <Lock className="w-3.5 h-3.5" />
                            ) : (
                              <FolderUp className="w-3.5 h-3.5" />
                            )
                          }
                          onClick={() => setDeliverModalOpen(true)}
                        >
                          {isBeforeCaptureWindow
                            ? 'Chưa tới giờ bàn giao'
                            : 'Bàn giao Album & Xuất Drive'}
                        </Button>
                      </Tooltip>
                    )}
                  {selectedBooking.refund?.status === 'pending' && (
                    <Button danger onClick={() => setRefundModalOpen(true)}>
                      Xử lý hoàn tiền
                    </Button>
                  )}
                </Space>

                {/* Trạng thái xuất Google Drive ngay trong tab Thông tin */}
                {(driveStatus?.status === 'PENDING' ||
                  driveStatus?.status === 'UPLOADING' ||
                  driveStatus?.status === 'FAILED') && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs space-y-2 animate-fadeIn ${
                      driveStatus.status === 'FAILED'
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-sky-50 border-sky-200 text-sky-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold flex items-center gap-1.5">
                        {driveStatus.status === 'FAILED' ? (
                          'Xuất Google Drive thất bại'
                        ) : (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Đang đẩy Album lên Google Drive...
                          </>
                        )}
                      </span>
                      {driveStatus.status === 'FAILED' && (
                        <Button size="small" danger loading={driveExporting} onClick={() => void handleRetryDrive()}>
                          Thử lại
                        </Button>
                      )}
                    </div>
                    {driveStatus.status !== 'FAILED' && (
                      <Progress
                        percent={
                          driveStatus.totalFiles > 0
                            ? Math.round((driveStatus.uploadedFiles / driveStatus.totalFiles) * 100)
                            : 25
                        }
                        size="small"
                        status="active"
                      />
                    )}
                    {driveStatus.error && <div className="text-[11px]">{driveStatus.error}</div>}
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'frames' && (
              <div className="space-y-4 animate-fadeIn">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-gray-900">Danh sách Frame trong ca chụp</div>
                    <div className="text-xs text-gray-500">
                      Thứ tự bên dưới sẽ hiển thị đúng như vậy trên màn hình Booth chụp ảnh.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="small"
                      onClick={() => navigate('/admin/frame-import')}
                    >
                      Import Frame mới
                    </Button>
                    <Button
                      type="primary"
                      size="small"
                      icon={<Plus className="w-3.5 h-3.5" />}
                      disabled={!canEditFrames}
                      onClick={() => setFrameModalOpen(true)}
                    >
                      Chọn / Thêm Frame
                    </Button>
                  </div>
                </div>

                {drawerDetailLoading ? (
                  <div className="space-y-2.5">
                    {Array.from({ length: 3 }).map((_, idx) => (
                      <div key={idx} className="h-20 rounded-xl bg-gray-100 animate-pulse" />
                    ))}
                  </div>
                ) : assignedFrames.length === 0 ? (
                  <div className="py-12 px-4 text-center rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50/70">
                    <Layers className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                    <div className="text-sm font-bold text-gray-700">
                      Ca booking này chưa có frame nào
                    </div>
                    <div className="text-xs text-gray-500 max-w-xs mx-auto mt-1 mb-4">
                      Gắn các mẫu frame có sẵn hoặc frame thiết kế riêng cho sự kiện trước khi mở Booth chụp ảnh.
                    </div>
                    <Button
                      type="primary"
                      disabled={!canEditFrames}
                      onClick={() => setFrameModalOpen(true)}
                    >
                      Chọn Frame từ kho
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {assignedFrames.map((bf, idx) => {
                      const frame = bf.approved_frame
                      if (!frame) return null
                      const slotsCount = frame.layout_config?.slots?.length || 0
                      const isRemoving = removingFrameId === frame.id

                      return (
                        <div
                          key={bf.id || frame.id}
                          style={{ animationDelay: `${idx * 40}ms` }}
                          className="animate-booth-card flex items-center gap-3 p-3 rounded-xl border border-gray-200 bg-white hover:border-purple-300 transition-all shadow-xs"
                        >
                          <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-700 font-mono text-xs font-bold flex items-center justify-center flex-shrink-0">
                            #{idx + 1}
                          </div>

                          <div className="w-14 h-16 rounded-lg bg-slate-900 p-1 flex items-center justify-center flex-shrink-0 overflow-hidden">
                            <img
                              src={frame.thumbnail_url || frame.image_url}
                              alt={frame.name}
                              className="max-w-full max-h-full object-contain"
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-gray-900 text-xs sm:text-sm truncate">
                              {frame.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <Tag className="m-0 text-[10px]">
                                {frame.aspect_ratio || 'Custom'}
                              </Tag>
                              <Tag color="blue" className="m-0 text-[10px]">
                                {slotsCount} ô ảnh
                              </Tag>
                              {frame.is_booking_only && (
                                <Tag color="purple" className="m-0 text-[10px]">
                                  Riêng Booking
                                </Tag>
                              )}
                              {!frame.is_active && !frame.is_booking_only && (
                                <Tag color="default" className="m-0 text-[10px]">
                                  Đang ẩn
                                </Tag>
                              )}
                            </div>
                          </div>

                          {canEditFrames && (
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <Tooltip title="Đưa lên trên">
                                <button
                                  type="button"
                                  disabled={idx === 0 || savingFrames}
                                  onClick={() => void handleMoveBookingFrame(idx, -1)}
                                  className="p-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 disabled:opacity-35 cursor-pointer"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                              <Tooltip title="Đưa xuống dưới">
                                <button
                                  type="button"
                                  disabled={idx === assignedFrames.length - 1 || savingFrames}
                                  onClick={() => void handleMoveBookingFrame(idx, 1)}
                                  className="p-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 disabled:opacity-35 cursor-pointer"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </Tooltip>
                              <Popconfirm
                                title="Gỡ frame này khỏi ca booking?"
                                okText="Gỡ"
                                cancelText="Hủy"
                                onConfirm={() => void handleRemoveSingleFrame(frame.id)}
                              >
                                <button
                                  type="button"
                                  disabled={isRemoving}
                                  className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer disabled:opacity-50"
                                >
                                  {isRemoving ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </Popconfirm>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {drawerTab === 'gallery' && (
              <div className="space-y-4 animate-fadeIn">
                {/* Summary + Drive Export Bar */}
                <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-bold text-gray-800">
                      {sessionsData?.summary.total_photos ?? 0} Ảnh
                    </span>
                    <span className="text-gray-300">•</span>
                    <span className="font-semibold text-gray-600">
                      {sessionsData?.summary.total_gifs ?? 0} GIF
                    </span>
                    <span className="text-gray-300">•</span>
                    <span className="font-semibold text-gray-600">
                      {sessionsData?.summary.total_recordings ?? 0} Video
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="small"
                      icon={<ReloadOutlined />}
                      loading={sessionsLoading || driveLoading}
                      onClick={() => void fetchBookingExtras(selectedBooking.id)}
                    >
                      Tải lại
                    </Button>
                    {driveStatus?.driveFolderUrl ? (
                      <a
                        href={driveStatus.driveFolderUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Mở Drive
                      </a>
                    ) : driveStatus?.status === 'FAILED' ? (
                      <Button
                        danger
                        size="small"
                        loading={driveExporting}
                        onClick={() => void handleRetryDrive()}
                      >
                        Thử lại Drive
                      </Button>
                    ) : (
                      <Button
                        type="primary"
                        size="small"
                        icon={<FolderUp className="w-3.5 h-3.5" />}
                        loading={driveExporting || driveStatus?.status === 'UPLOADING' || driveStatus?.status === 'PENDING'}
                        disabled={(sessionsData?.summary.total_sessions ?? 0) === 0}
                        onClick={() => void handleExportDrive()}
                      >
                        {driveStatus?.status === 'UPLOADING' || driveStatus?.status === 'PENDING'
                          ? `Đang đẩy (${driveStatus.uploadedFiles}/${driveStatus.totalFiles || '?'})...`
                          : 'Xuất Google Drive'}
                      </Button>
                    )}
                  </div>
                </div>

                {sessionsLoading ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="aspect-[3/4] rounded-xl bg-gray-100 animate-pulse" />
                    ))}
                  </div>
                ) : !sessionsData || sessionsData.data.length === 0 ? (
                  <div className="py-12 px-4 text-center rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50/70">
                    <ImageIcon className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                    <div className="text-sm font-bold text-gray-700">
                      Chưa có ảnh nào được chụp trong ca booking này
                    </div>
                    <div className="text-xs text-gray-500 mt-1 mb-4">
                      Nhấn &ldquo;Mở Booth Chụp Ảnh&rdquo; ở phía trên để bắt đầu chụp cho khách mời.
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {sessionsData.data.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPreviewSession(item)}
                        style={{ animationDelay: `${Math.min(idx, 12) * 35}ms` }}
                        className="animate-booth-card group relative rounded-xl overflow-hidden border border-gray-200 bg-slate-900 aspect-[3/4] text-left cursor-pointer p-0 hover:border-purple-500 transition-all hover:shadow-lg"
                      >
                        {item.photo?.processed_file_url ? (
                          <img
                            src={item.photo.processed_file_url}
                            alt="Ảnh booking"
                            loading="lazy"
                            className="w-full h-full object-contain p-1.5 transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                            Không có ảnh
                          </div>
                        )}

                        <div className="absolute top-2 left-2 flex gap-1">
                          {item.gif?.image_url && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-fuchsia-600/90 text-white text-[10px] font-bold">
                              <Film className="w-2.5 h-2.5" /> GIF
                            </span>
                          )}
                          {item.recording?.file_url && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-600/90 text-white text-[10px] font-bold">
                              <Video className="w-2.5 h-2.5" /> BTS
                            </span>
                          )}
                        </div>

                        <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white">
                          <div className="text-[11px] font-bold truncate">
                            {item.photo?.frame?.name || 'Ảnh sự kiện'}
                          </div>
                          <div className="text-[10px] text-slate-300">
                            {dayjs(item.created_at).format('HH:mm:ss • DD/MM')}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Drawer>

      <BookingFramesModal
        key={frameModalOpen ? `frames-open-${selectedBooking?.id}` : 'frames-closed'}
        open={frameModalOpen}
        initialSelectedIds={assignedFrameIds}
        saving={savingFrames}
        onCancel={() => setFrameModalOpen(false)}
        onSave={handleSaveBookingFrames}
      />

      {/* Lightbox xem chi tiết ảnh/video/GIF của booking */}
      <Modal
        open={Boolean(previewSession)}
        onCancel={() => setPreviewSession(null)}
        footer={null}
        width={760}
        centered
        title={previewSession?.photo?.frame?.name || 'Xem lại lượt chụp'}
      >
        {previewSession && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl bg-slate-900 p-3 flex items-center justify-center max-h-[60vh]">
              {previewSession.photo?.processed_file_url && (
                <img
                  src={previewSession.photo.processed_file_url}
                  alt="Kết quả"
                  className="max-h-[55vh] w-auto object-contain rounded-lg"
                />
              )}
            </div>
            <div className="space-y-3">
              {previewSession.gif?.image_url && (
                <div>
                  <div className="text-xs font-bold text-gray-500 mb-1">Live GIF</div>
                  <img
                    src={previewSession.gif.image_url}
                    alt="Live GIF"
                    className="w-full max-h-44 object-contain rounded-xl bg-slate-950 p-1"
                  />
                </div>
              )}
              {previewSession.recording?.file_url && (
                <div>
                  <div className="text-xs font-bold text-gray-500 mb-1">Video hậu trường</div>
                  <video
                    src={previewSession.recording.file_url}
                    controls
                    className="w-full max-h-44 rounded-xl bg-black"
                  />
                </div>
              )}
              {previewSession.photo?.processed_file_url && (
                <a
                  href={previewSession.photo.processed_file_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Mở ảnh gốc độ phân giải cao
                </a>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Xác nhận Bàn giao Album & Xuất Google Drive */}
      <Modal
        open={deliverModalOpen}
        onCancel={() => {
          if (!deliveringAlbum) setDeliverModalOpen(false)
        }}
        footer={null}
        centered
        width={480}
        closable={!deliveringAlbum}
        title={
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
              <FolderUp className="w-4 h-4" />
            </div>
            <span>Bàn giao Album &amp; Xuất Google Drive</span>
          </div>
        }
      >
        {selectedBooking && (
          <div className="space-y-4 pt-2 text-xs">
            {(sessionsData?.summary.total_sessions ?? selectedBooking.sessions_count ?? 0) > 0 ? (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                <div className="font-bold">
                  Sẵn sàng xuất {sessionsData?.summary.total_sessions ?? selectedBooking.sessions_count} lượt chụp lên Google Drive
                </div>
                <div className="text-emerald-700">
                  Hệ thống sẽ tạo thư mục Drive riêng cho sự kiện, tải toàn bộ ảnh/GIF/video và gửi link cho email <b>{selectedBooking.email}</b>.
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                <div className="font-bold">Đơn này chưa có ảnh chụp trên Booth hệ thống</div>
                <div className="text-amber-700">
                  Hệ thống vẫn sẽ đánh dấu hoàn tất &amp; bàn giao, nhưng chưa có file ảnh/video trên Cloud để đẩy lên Google Drive.
                </div>
              </div>
            )}

            {(sessionsData?.summary.total_sessions ?? selectedBooking.sessions_count ?? 0) > 0 && (
              <div className="space-y-2">
                <div className="font-bold text-gray-800">Quyền chia sẻ thư mục Google Drive</div>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    {
                      value: 'MEMBERS' as DriveShareMode,
                      title: 'Chia sẻ cho Email khách hàng (Khuyến nghị)',
                      desc: `Cấp quyền xem cho ${selectedBooking.email}. Tự động mở link nếu email không phải Gmail.`,
                    },
                    {
                      value: 'LINK' as DriveShareMode,
                      title: 'Công khai cho Ai có đường link',
                      desc: 'Khách hàng hoặc khách mời có thể mở link trực tiếp mà không cần đúng tài khoản Gmail.',
                    },
                  ].map((opt) => {
                    const active = deliverShareMode === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDeliverShareMode(opt.value)}
                        className={`text-left p-3 rounded-xl border-2 transition-all cursor-pointer ${
                          active
                            ? 'border-purple-600 bg-purple-50/70'
                            : 'border-gray-200 bg-white hover:border-purple-300'
                        }`}
                      >
                        <div className="font-bold text-gray-900">{opt.title}</div>
                        <div className="text-[11px] text-gray-500 mt-0.5">{opt.desc}</div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button disabled={deliveringAlbum} onClick={() => setDeliverModalOpen(false)}>
                Hủy
              </Button>
              <Button
                type="primary"
                loading={deliveringAlbum}
                icon={<FolderUp className="w-3.5 h-3.5" />}
                onClick={() => void handleDeliverAlbum()}
              >
                {deliveringAlbum ? 'Đang xử lý bàn giao...' : 'Xác nhận bàn giao & Hoàn tất'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal xử lý hoàn tiền */}
      <Modal
        title="Xử lý yêu cầu hoàn tiền"
        open={refundModalOpen}
        onCancel={() => setRefundModalOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setRefundModalOpen(false)}>
            Đóng
          </Button>,
          <Button
            key="reject"
            danger
            loading={processingRefund}
            onClick={() => handleProcessRefund('rejected')}
          >
            Từ chối
          </Button>,
          <Button
            key="approve"
            type="primary"
            loading={processingRefund}
            onClick={() => handleProcessRefund('processed')}
          >
            Xác nhận đã hoàn tiền
          </Button>,
        ]}
      >
        {selectedBooking?.refund && (
          <div className="space-y-3 my-3">
            <div className="text-sm">
              Số tiền hoàn:{' '}
              <span className="font-bold text-rose-600">
                {Number(selectedBooking.refund.amount).toLocaleString('vi-VN')}đ
              </span>
            </div>
            <div className="text-xs text-gray-600">Lý do: {selectedBooking.refund.reason}</div>
            <Input.TextArea
              rows={3}
              placeholder="Ghi chú giao dịch hoàn tiền (mã tham chiếu ngân hàng / ZaloPay)..."
              value={refundNote}
              onChange={(e) => setRefundNote(e.target.value)}
            />
          </div>
        )}
      </Modal>
    </div>
  )
}

export default AdminBookingsPage
