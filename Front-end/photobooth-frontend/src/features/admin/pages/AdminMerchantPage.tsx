import { useEffect, useState } from 'react'
import { Button, Descriptions, Modal, Input, Spin, Table, Tag, message } from 'antd'
import {
  ApiOutlined,
  CheckCircleOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  WalletOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { bookingApi } from '@/features/booking/api/booking.api'

const AdminMerchantPage = () => {
  const [loading, setLoading] = useState(false)
  const [overview, setOverview] = useState<Awaited<
    ReturnType<typeof bookingApi.getAdminMerchantOverview>
  > | null>(null)
  const [refunds, setRefunds] = useState<any[]>([])
  const [selectedRefund, setSelectedRefund] = useState<any | null>(null)
  const [refundNote, setRefundNote] = useState('')
  const [processing, setProcessing] = useState(false)

  const fetchData = async () => {
    try {
      setLoading(true)
      const [merchantData, refundsData] = await Promise.all([
        bookingApi.getAdminMerchantOverview(),
        bookingApi.getAdminRefunds(),
      ])
      setOverview(merchantData)
      setRefunds(refundsData || [])
    } catch {
      message.error('Không thể tải thông tin Merchant & đối soát')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  const handleProcessRefund = async (decision: 'processed' | 'rejected') => {
    if (!selectedRefund) return
    try {
      setProcessing(true)
      await bookingApi.processAdminRefund(selectedRefund.id, {
        status: decision,
        note: refundNote.trim() || undefined,
      })
      message.success(
        decision === 'processed' ? 'Đã duyệt hoàn tiền thành công' : 'Đã từ chối yêu cầu hoàn tiền',
      )
      setSelectedRefund(null)
      setRefundNote('')
      fetchData()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Xử lý hoàn tiền thất bại')
    } finally {
      setProcessing(false)
    }
  }

  const refundColumns = [
    {
      title: 'Đơn đặt lịch',
      key: 'booking',
      render: (_: any, record: any) => (
        <div>
          <div className="font-mono font-bold text-xs text-purple-700">
            #{record.booking_id?.slice(0, 8).toUpperCase()}
          </div>
          <div className="text-xs text-gray-600">{record.booking?.contact_name || '—'}</div>
        </div>
      ),
    },
    {
      title: 'Số tiền hoàn',
      dataIndex: 'amount',
      key: 'amount',
      render: (val: number) => (
        <span className="font-mono font-bold text-rose-600">
          {Number(val || 0).toLocaleString('vi-VN')}đ
        </span>
      ),
    },
    {
      title: 'Lý do',
      dataIndex: 'reason',
      key: 'reason',
      ellipsis: true,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (st: string) => (
        <Tag color={st === 'processed' ? 'green' : st === 'rejected' ? 'red' : 'gold'}>
          {st === 'processed' ? 'Đã hoàn tiền' : st === 'rejected' ? 'Từ chối' : 'Chờ xử lý'}
        </Tag>
      ),
    },
    {
      title: 'Ngày tạo',
      dataIndex: 'created_at',
      key: 'created_at',
      render: (d: string) => <span className="text-xs text-gray-500">{dayjs(d).format('DD/MM/YYYY HH:mm')}</span>,
    },
    {
      title: '',
      key: 'action',
      align: 'right' as const,
      render: (_: any, record: any) =>
        record.status === 'pending' ? (
          <Button size="small" type="primary" onClick={() => setSelectedRefund(record)}>
            Xử lý
          </Button>
        ) : (
          <span className="text-xs text-gray-400">Đã xử lý</span>
        ),
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Quản lý Merchant & Đối soát</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Thông tin kết nối cổng thanh toán SePay / VietQR (ACB), doanh thu thực nhận và xử lý hoàn tiền.
          </p>
        </div>
        <Button icon={<ReloadOutlined />} onClick={fetchData} loading={loading}>
          Làm mới
        </Button>
      </div>

      {loading && !overview ? (
        <div className="py-16 flex justify-center">
          <Spin size="large" />
        </div>
      ) : (
        overview && (
          <>
            {/* Reconciliation KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-xl border border-gray-200">
                <div className="text-xs font-medium text-gray-500">Tổng doanh thu gộp (Gross)</div>
                <div className="text-2xl font-bold text-gray-900 font-mono mt-1">
                  {overview.reconciliation.gross_revenue.toLocaleString('vi-VN')}đ
                </div>
                <div className="text-xs text-gray-400 mt-1">
                  {overview.reconciliation.paid_transactions} giao dịch thành công
                </div>
              </div>

              <div className="bg-emerald-50 p-5 rounded-xl border border-emerald-200">
                <div className="text-xs font-medium text-emerald-700">Doanh thu thực nhận (Net)</div>
                <div className="text-2xl font-bold text-emerald-800 font-mono mt-1">
                  {overview.reconciliation.net_revenue.toLocaleString('vi-VN')}đ
                </div>
                <div className="text-xs text-emerald-600 mt-1">
                  Tỷ lệ thành công: {overview.reconciliation.success_rate}%
                </div>
              </div>

              <div className="bg-rose-50 p-5 rounded-xl border border-rose-200">
                <div className="text-xs font-medium text-rose-700">Tổng đã hoàn tiền</div>
                <div className="text-2xl font-bold text-rose-800 font-mono mt-1">
                  {overview.reconciliation.total_refunded.toLocaleString('vi-VN')}đ
                </div>
                <div className="text-xs text-rose-600 mt-1">
                  Chờ duyệt hoàn: {overview.reconciliation.pending_refund_requests} yêu cầu
                </div>
              </div>

              <div className="bg-purple-50 p-5 rounded-xl border border-purple-200">
                <div className="text-xs font-medium text-purple-700">Trạng thái kết nối</div>
                <div className="flex items-center gap-2 mt-2">
                  <CheckCircleOutlined className="text-emerald-600 text-xl" />
                  <span className="text-lg font-bold text-gray-900">{overview.merchant.status}</span>
                  <Tag color={overview.merchant.environment === 'PRODUCTION' ? 'green' : 'orange'}>
                    {overview.merchant.environment}
                  </Tag>
                </div>
                <div className="text-xs text-purple-600 mt-1">
                  App ID: <span className="font-mono font-bold">{overview.merchant.app_id}</span>
                </div>
              </div>
            </div>

            {/* Merchant Config Details */}
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-center gap-2 font-bold text-gray-900 text-base mb-4">
                <WalletOutlined className="text-purple-600" />
                <span>Cấu hình Merchant Cổng thanh toán</span>
              </div>

              <Descriptions bordered column={{ xs: 1, md: 2 }} size="small">
                <Descriptions.Item label="Nhà cung cấp">{overview.merchant.provider}</Descriptions.Item>
                <Descriptions.Item label="Tên Merchant">{overview.merchant.merchant_name}</Descriptions.Item>
                <Descriptions.Item label="App ID">
                  <span className="font-mono font-semibold">{overview.merchant.app_id}</span>
                </Descriptions.Item>
                <Descriptions.Item label="Môi trường">
                  <Tag color={overview.merchant.environment === 'PRODUCTION' ? 'green' : 'gold'}>
                    {overview.merchant.environment}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="Key 1 (MAC Create)">
                  <span className="font-mono text-xs">{overview.merchant.key1_masked}</span>
                </Descriptions.Item>
                <Descriptions.Item label="Key 2 (Webhook Verify)">
                  <span className="font-mono text-xs">{overview.merchant.key2_masked}</span>
                </Descriptions.Item>
                <Descriptions.Item label="Create Order Endpoint" span={2}>
                  <span className="font-mono text-xs text-gray-600">{overview.merchant.endpoint}</span>
                </Descriptions.Item>
                <Descriptions.Item label="Callback Webhook URL" span={2}>
                  <span className="font-mono text-xs text-blue-600">{overview.merchant.callback_url}</span>
                </Descriptions.Item>
                <Descriptions.Item label="Redirect URL" span={2}>
                  <span className="font-mono text-xs text-gray-600">{overview.merchant.redirect_url}</span>
                </Descriptions.Item>
                <Descriptions.Item label="Phương thức hỗ trợ" span={2}>
                  <div className="flex flex-wrap gap-1.5">
                    {overview.merchant.supported_methods.map((m) => (
                      <Tag key={m} color="blue" icon={<SafetyCertificateOutlined />}>
                        {m}
                      </Tag>
                    ))}
                  </div>
                </Descriptions.Item>
              </Descriptions>
            </div>

            {/* Refund requests table */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-gray-900">
                  <ApiOutlined className="text-rose-500" />
                  <span>Danh sách Yêu cầu Hoàn tiền (Refunds)</span>
                </div>
                <span className="text-xs text-gray-500">{refunds.length} yêu cầu</span>
              </div>
              <Table
                rowKey="id"
                columns={refundColumns}
                dataSource={refunds}
                pagination={{ pageSize: 10 }}
              />
            </div>
          </>
        )
      )}

      {/* Modal xử lý hoàn tiền */}
      <Modal
        title="Xử lý yêu cầu hoàn tiền"
        open={Boolean(selectedRefund)}
        onCancel={() => setSelectedRefund(null)}
        footer={[
          <Button key="close" onClick={() => setSelectedRefund(null)}>
            Đóng
          </Button>,
          <Button
            key="reject"
            danger
            loading={processing}
            onClick={() => handleProcessRefund('rejected')}
          >
            Từ chối
          </Button>,
          <Button
            key="approve"
            type="primary"
            loading={processing}
            onClick={() => handleProcessRefund('processed')}
          >
            Duyệt hoàn tiền
          </Button>,
        ]}
      >
        {selectedRefund && (
          <div className="space-y-3 my-3">
            <div className="text-sm">
              Số tiền hoàn:{' '}
              <span className="font-bold text-rose-600">
                {Number(selectedRefund.amount || 0).toLocaleString('vi-VN')}đ
              </span>
            </div>
            <div className="text-xs text-gray-600">Lý do: {selectedRefund.reason}</div>
            <Input.TextArea
              rows={3}
              placeholder="Ghi chú xử lý (mã giao dịch hoàn tiền ZaloPay/Ngân hàng)..."
              value={refundNote}
              onChange={(e) => setRefundNote(e.target.value)}
            />
          </div>
        )}
      </Modal>
    </div>
  )
}

export default AdminMerchantPage
