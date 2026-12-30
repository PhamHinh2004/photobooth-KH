import { useEffect, useState } from 'react'
import { Button, DatePicker, Input, Select, Table, Tag, message } from 'antd'
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  DollarOutlined,
  ReloadOutlined,
  RollbackOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { bookingApi } from '@/features/booking/api/booking.api'

const TX_STATUS_META: Record<string, { label: string; color: string }> = {
  paid: { label: 'Thành công', color: 'green' },
  pending: { label: 'Đang chờ', color: 'gold' },
  refunded: { label: 'Đã hoàn tiền', color: 'purple' },
  failed: { label: 'Thất bại', color: 'red' },
  cancelled: { label: 'Đã hủy', color: 'default' },
}

const AdminTransactionsPage = () => {
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs | null, dayjs.Dayjs | null] | null>(null)
  const [summary, setSummary] = useState({
    total_count: 0,
    paid_count: 0,
    paid_amount: 0,
    pending_count: 0,
    pending_amount: 0,
    refunded_count: 0,
    refunded_amount: 0,
    failed_cancelled_count: 0,
  })

  const fetchTransactions = async (targetPage = page) => {
    try {
      setLoading(true)
      const res = await bookingApi.getAdminTransactions({
        page: targetPage,
        limit: 15,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        search: search.trim() || undefined,
        from_date: dateRange?.[0] ? dateRange[0].startOf('day').toISOString() : undefined,
        to_date: dateRange?.[1] ? dateRange[1].endOf('day').toISOString() : undefined,
      })
      setItems(res.data || [])
      setSummary(res.summary)
      setTotal(res.meta?.total || 0)
    } catch {
      message.error('Không thể tải danh sách giao dịch')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchTransactions(1)
    setPage(1)
  }, [statusFilter, dateRange])

  const columns = [
    {
      title: 'Mã giao dịch (SePay / VietQR)',
      key: 'tx_id',
      render: (_: any, record: any) => (
        <div>
          <div className="font-mono text-xs font-semibold text-gray-900">
            {record.transaction_id || '—'}
          </div>
          <div className="font-mono text-[11px] text-gray-400">
            Link: {record.payment_link_id || '—'}
          </div>
        </div>
      ),
    },
    {
      title: 'Loại giao dịch',
      key: 'target_type',
      width: 145,
      render: (_: any, record: any) =>
        record.target_type === 'subscription' ? (
          <Tag color="magenta" className="font-bold">Gói Plus/Pro</Tag>
        ) : (
          <Tag color="blue" className="font-bold">Đặt lịch Booking</Tag>
        ),
    },
    {
      title: 'Chi tiết đơn / Gói',
      key: 'booking',
      render: (_: any, record: any) => {
        if (record.target_type === 'subscription') {
          const modeLabel =
            record.metadata?.checkout_mode === 'UPGRADE'
              ? 'Nâng cấp Proration'
              : record.metadata?.checkout_mode === 'EXTEND'
                ? 'Gia hạn cộng dồn'
                : 'Đăng ký mới'
          return (
            <div>
              <div className="font-semibold text-gray-900">
                {record.subscription?.plan?.name || record.metadata?.plan_name || 'Gói thành viên'}
              </div>
              <div className="text-xs text-gray-500">
                {record.account?.username || record.account?.email || 'Khách hàng'} • {modeLabel}
              </div>
            </div>
          )
        }
        return record.booking ? (
          <div>
            <div className="font-semibold text-gray-900">
              #{record.booking.id.slice(0, 8).toUpperCase()} • {record.booking.contact_name}
            </div>
            <div className="text-xs text-gray-500">
              {record.booking.phone} • {record.booking.event_type}
            </div>
          </div>
        ) : (
          <span className="text-gray-400">—</span>
        )
      },
    },
    {
      title: 'Số tiền',
      dataIndex: 'amount',
      key: 'amount',
      width: 150,
      render: (val: number) => (
        <span className="font-mono font-bold text-purple-700">
          {Number(val || 0).toLocaleString('vi-VN')}đ
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 135,
      render: (status: string) => {
        const meta = TX_STATUS_META[status] || { label: status, color: 'default' }
        return <Tag color={meta.color}>{meta.label}</Tag>
      },
    },
    {
      title: 'Thời gian thanh toán',
      key: 'paid_at',
      width: 170,
      render: (_: any, record: any) => (
        <div className="text-xs text-gray-600">
          {record.paid_at
            ? dayjs(record.paid_at).format('DD/MM/YYYY HH:mm:ss')
            : `Tạo: ${dayjs(record.created_at).format('DD/MM/YYYY HH:mm')}`}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Quản lý Giao dịch (Transactions)</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Theo dõi toàn bộ giao dịch thanh toán SePay / VietQR và trạng thái đối soát.
          </p>
        </div>
        <Button icon={<ReloadOutlined />} onClick={() => fetchTransactions(page)}>
          Làm mới
        </Button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>Tổng giao dịch</span>
            <DollarOutlined className="text-gray-400" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-1">{summary.total_count}</div>
          <div className="text-xs text-gray-400 mt-1">
            Thất bại/Hủy: {summary.failed_cancelled_count}
          </div>
        </div>

        <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200">
          <div className="flex items-center justify-between text-xs text-emerald-700 font-medium">
            <span>Đã thanh toán ({summary.paid_count})</span>
            <CheckCircleOutlined />
          </div>
          <div className="text-2xl font-bold text-emerald-800 font-mono mt-1">
            {summary.paid_amount.toLocaleString('vi-VN')}đ
          </div>
        </div>

        <div className="bg-amber-50 p-4 rounded-xl border border-amber-200">
          <div className="flex items-center justify-between text-xs text-amber-700 font-medium">
            <span>Đang chờ ({summary.pending_count})</span>
            <ClockCircleOutlined />
          </div>
          <div className="text-2xl font-bold text-amber-800 font-mono mt-1">
            {summary.pending_amount.toLocaleString('vi-VN')}đ
          </div>
        </div>

        <div className="bg-purple-50 p-4 rounded-xl border border-purple-200">
          <div className="flex items-center justify-between text-xs text-purple-700 font-medium">
            <span>Đã hoàn tiền ({summary.refunded_count})</span>
            <RollbackOutlined />
          </div>
          <div className="text-2xl font-bold text-purple-800 font-mono mt-1">
            {summary.refunded_amount.toLocaleString('vi-VN')}đ
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 flex flex-wrap items-center gap-3">
        <Select
          value={statusFilter}
          onChange={setStatusFilter}
          style={{ width: 170 }}
          options={[
            { value: 'all', label: 'Tất cả trạng thái' },
            { value: 'paid', label: 'Thành công' },
            { value: 'pending', label: 'Đang chờ' },
            { value: 'refunded', label: 'Đã hoàn tiền' },
            { value: 'failed', label: 'Thất bại' },
            { value: 'cancelled', label: 'Đã hủy' },
          ]}
        />
        <Input
          placeholder="Tìm mã GD, app_trans_id, tên khách, SĐT..."
          prefix={<SearchOutlined className="text-gray-400" />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onPressEnter={() => fetchTransactions(1)}
          allowClear
          className="max-w-sm"
        />
        <DatePicker.RangePicker
          format="DD/MM/YYYY"
          placeholder={['Từ ngày', 'Đến ngày']}
          value={dateRange}
          onChange={(vals) => setDateRange(vals as any)}
        />
        <Button type="primary" onClick={() => fetchTransactions(1)}>
          Lọc
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <Table
          rowKey="id"
          columns={columns}
          dataSource={items}
          loading={loading}
          pagination={{
            current: page,
            pageSize: 15,
            total,
            showSizeChanger: false,
            onChange: (p) => {
              setPage(p)
              fetchTransactions(p)
            },
          }}
        />
      </div>
    </div>
  )
}

export default AdminTransactionsPage
