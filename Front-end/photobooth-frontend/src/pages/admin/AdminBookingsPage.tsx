import { useEffect, useState } from 'react'
import {
  Button,
  DatePicker,
  Drawer,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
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
import dayjs from 'dayjs'
import { bookingApi, type BookingResponse } from '@/api/booking.api'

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
  const [nextStatus, setNextStatus] = useState<BookingResponse['status']>('confirmed')
  const [adminNote, setAdminNote] = useState('')
  const [updating, setUpdating] = useState(false)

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
    fetchBookings(1)
    setPage(1)
  }, [statusFilter, dateRange])

  const openDetailDrawer = (record: BookingResponse) => {
    setSelectedBooking(record)
    setNextStatus(record.status)
    setAdminNote('')
    setDrawerOpen(true)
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
    try {
      setUpdating(true)
      const updated = await bookingApi.updateAdminBookingStatus(selectedBooking.id, {
        album_delivered: true,
        status: 'completed',
      })
      message.success('Đã đánh dấu bàn giao Album & hoàn thành đơn!')
      setSelectedBooking({ ...selectedBooking, ...updated })
      setNextStatus('completed')
      fetchBookings(page)
      fetchStats()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Thao tác thất bại')
    } finally {
      setUpdating(false)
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
            <div className="flex items-center gap-2">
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
        width={520}
      >
        {selectedBooking && (
          <div className="space-y-6 text-sm">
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
              {!selectedBooking.album_delivered_at &&
                (selectedBooking.status === 'confirmed' ||
                  selectedBooking.status === 'in_progress' ||
                  selectedBooking.status === 'completed') && (
                  <Button type="primary" ghost onClick={handleDeliverAlbum} loading={updating}>
                    Bàn giao Album
                  </Button>
                )}
              {selectedBooking.refund?.status === 'pending' && (
                <Button danger onClick={() => setRefundModalOpen(true)}>
                  Xử lý hoàn tiền
                </Button>
              )}
            </Space>
          </div>
        )}
      </Drawer>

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
