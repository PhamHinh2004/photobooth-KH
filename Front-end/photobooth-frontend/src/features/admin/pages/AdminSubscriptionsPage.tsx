import React, { useEffect, useState } from 'react'
import {
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Switch,
  Table,
  Tag,
  message,
} from 'antd'
import {
  CrownOutlined,
  DollarOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import {
  subscriptionApi,
  type AdminSubscriptionAnalytics,
  type SubscriptionPlan,
  type UpsertPlanPayload,
} from '@/features/subscription/api/subscription.api'

const TIER_TAG: Record<string, { label: string; color: string }> = {
  plus: { label: 'PLUS', color: 'magenta' },
  pro: { label: 'PRO VIP', color: 'gold' },
}

const AdminSubscriptionsPage: React.FC = () => {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [analytics, setAnalytics] = useState<AdminSubscriptionAnalytics | null>(null)
  const [loading, setLoading] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const fetchAll = async () => {
    try {
      setLoading(true)
      const [plansRes, analyticsRes] = await Promise.all([
        subscriptionApi.getAdminPlans(),
        subscriptionApi.getAdminAnalytics(),
      ])
      setPlans(plansRes)
      setAnalytics(analyticsRes)
    } catch {
      message.error('Không thể tải dữ liệu quản lý gói thuê bao')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAll()
  }, [])

  const openCreateModal = () => {
    setEditingPlan(null)
    form.resetFields()
    form.setFieldsValue({
      tier: 'plus',
      duration_days: 30,
      price: 49000,
      booking_discount_pct: 0,
      free_extra_frames: 0,
      is_active: true,
      sort_order: plans.length + 1,
      featuresText: '',
    })
    setModalOpen(true)
  }

  const openEditModal = (plan: SubscriptionPlan) => {
    setEditingPlan(plan)
    form.resetFields()
    form.setFieldsValue({
      code: plan.code,
      name: plan.name,
      description: plan.description || '',
      tier: plan.tier,
      duration_days: plan.duration_days,
      price: Number(plan.price),
      booking_discount_pct: plan.booking_discount_pct ?? 0,
      free_extra_frames: plan.free_extra_frames ?? 0,
      is_active: plan.is_active,
      sort_order: plan.sort_order ?? 0,
      featuresText: (plan.features || []).join('\n'),
    })
    setModalOpen(true)
  }

  const handleSave = async (values: any) => {
    const features = String(values.featuresText || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    const payload: UpsertPlanPayload = {
      ...(editingPlan ? {} : { code: String(values.code || '').trim().toUpperCase() }),
      name: String(values.name).trim(),
      description: values.description?.trim() || undefined,
      tier: values.tier,
      duration_days: Number(values.duration_days),
      price: Number(values.price),
      booking_discount_pct: Number(values.booking_discount_pct || 0),
      free_extra_frames: Number(values.free_extra_frames || 0),
      features,
      is_active: Boolean(values.is_active),
      sort_order: Number(values.sort_order || 0),
    }

    try {
      setSaving(true)
      if (editingPlan) {
        await subscriptionApi.updatePlan(editingPlan.id, payload)
        message.success(`Đã cập nhật giá & cấu hình gói "${payload.name}"`)
      } else {
        await subscriptionApi.createPlan(payload)
        message.success(`Đã tạo gói mới "${payload.name}"`)
      }
      setModalOpen(false)
      fetchAll()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Lưu thông tin gói thất bại')
    } finally {
      setSaving(false)
    }
  }

  const handleQuickToggle = async (plan: SubscriptionPlan, checked: boolean) => {
    try {
      await subscriptionApi.updatePlan(plan.id, { is_active: checked })
      message.success(
        checked ? `Đã mở bán gói "${plan.name}"` : `Đã tạm ẩn gói "${plan.name}"`,
      )
      fetchAll()
    } catch {
      message.error('Không thể cập nhật trạng thái gói')
    }
  }

  const planColumns = [
    {
      title: 'Mã & Tên Gói',
      key: 'name',
      render: (_: any, r: SubscriptionPlan) => (
        <div>
          <div className="font-bold text-gray-900">{r.name}</div>
          <div className="text-xs font-mono text-gray-400">{r.code}</div>
        </div>
      ),
    },
    {
      title: 'Hạng',
      dataIndex: 'tier',
      key: 'tier',
      width: 110,
      render: (tier: string) => {
        const meta = TIER_TAG[tier] || { label: tier.toUpperCase(), color: 'default' }
        return <Tag color={meta.color}>{meta.label}</Tag>
      },
    },
    {
      title: 'Thời hạn',
      dataIndex: 'duration_days',
      key: 'duration_days',
      width: 110,
      render: (days: number) => <span className="font-semibold">{days} ngày</span>,
    },
    {
      title: 'Giá niêm yết',
      dataIndex: 'price',
      key: 'price',
      width: 150,
      render: (price: number) => (
        <span className="font-mono font-extrabold text-fuchsia-700 text-sm">
          {Number(price || 0).toLocaleString('vi-VN')}đ
        </span>
      ),
    },
    {
      title: 'Đặc quyền Booking',
      key: 'booking_benefits',
      width: 180,
      render: (_: any, r: SubscriptionPlan) => (
        <div className="text-xs text-gray-600 space-y-0.5">
          <div>Giảm giá đặt lịch: <b>{r.booking_discount_pct || 0}%</b></div>
          <div>Tặng thêm Frame: <b>+{r.free_extra_frames || 0}</b></div>
        </div>
      ),
    },
    {
      title: 'Mở bán',
      dataIndex: 'is_active',
      key: 'is_active',
      width: 100,
      render: (active: boolean, record: SubscriptionPlan) => (
        <Switch
          size="small"
          checked={active}
          onChange={(checked) => handleQuickToggle(record, checked)}
        />
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 120,
      align: 'right' as const,
      render: (_: any, record: SubscriptionPlan) => (
        <Button
          size="small"
          icon={<EditOutlined />}
          onClick={() => openEditModal(record)}
        >
          Chỉnh giá
        </Button>
      ),
    },
  ]

  const subscriberColumns = [
    {
      title: 'Khách hàng',
      key: 'account',
      render: (_: any, r: any) => (
        <div>
          <div className="font-semibold text-gray-900">
            {r.account?.username || '—'}
          </div>
          <div className="text-xs text-gray-400">{r.account?.email || r.account_id}</div>
        </div>
      ),
    },
    {
      title: 'Gói đang dùng',
      key: 'plan',
      render: (_: any, r: any) => (
        <div className="flex items-center gap-2">
          <Tag color={r.tier === 'pro' ? 'gold' : 'magenta'}>
            {String(r.tier || '').toUpperCase()}
          </Tag>
          <span className="text-xs font-medium text-gray-700">
            {r.plan?.name || '—'}
          </span>
        </div>
      ),
    },
    {
      title: 'Hết hạn chu kỳ',
      dataIndex: 'current_period_end',
      key: 'period_end',
      render: (d: string) =>
        d ? (
          <span className="text-xs text-gray-700 font-medium">
            {dayjs(d).format('DD/MM/YYYY HH:mm')}
          </span>
        ) : (
          '—'
        ),
    },
    {
      title: 'Trạng thái gia hạn',
      dataIndex: 'cancel_at_period_end',
      key: 'cancel_at_period_end',
      render: (cancelAtEnd: boolean) =>
        cancelAtEnd ? (
          <Tag color="orange">Đã hủy gia hạn cuối kỳ</Tag>
        ) : (
          <Tag color="green">Đang hiệu lực</Tag>
        ),
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Quản lý Gói Thuê Bao (Plus / Pro)
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Điều chỉnh bảng giá gói thành viên, quyền lợi VIP khi đặt lịch và theo dõi doanh thu thuê bao.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button icon={<ReloadOutlined />} onClick={fetchAll}>
            Làm mới
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreateModal}
            className="!bg-[#e94560] hover:!bg-[#d63851] !border-none !font-bold"
          >
            Tạo gói mới
          </Button>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>Doanh thu Thuê bao</span>
            <DollarOutlined className="text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 font-mono mt-1">
            {(analytics?.total_subscription_revenue ?? 0).toLocaleString('vi-VN')}đ
          </div>
          <div className="text-xs text-gray-400 mt-1">
            {analytics?.paid_orders ?? 0} giao dịch thành công
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-200">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>Hội viên đang Active</span>
            <TeamOutlined className="text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-1">
            {analytics?.active_counts.total_active ?? 0}
          </div>
          <div className="text-xs text-gray-400 mt-1">Tài khoản còn hạn hiệu lực</div>
        </div>

        <div className="bg-fuchsia-50 p-4 rounded-xl border border-fuchsia-200">
          <div className="flex items-center justify-between text-xs text-fuchsia-700 font-medium">
            <span>Hội viên hạng PLUS</span>
            <CrownOutlined />
          </div>
          <div className="text-2xl font-bold text-fuchsia-800 mt-1">
            {analytics?.active_counts.plus ?? 0}
          </div>
        </div>

        <div className="bg-amber-50 p-4 rounded-xl border border-amber-200">
          <div className="flex items-center justify-between text-xs text-amber-700 font-medium">
            <span>Hội viên hạng PRO VIP</span>
            <CrownOutlined />
          </div>
          <div className="text-2xl font-bold text-amber-800 mt-1">
            {analytics?.active_counts.pro ?? 0}
          </div>
        </div>
      </div>

      {/* Plans Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-gray-900 m-0">
            Cấu hình Bảng Giá & Quyền Lợi Gói Cước
          </h2>
          <span className="text-xs text-gray-400">
            Thay đổi giá có hiệu lực ngay cho cả Checkout và tính khấu trừ Proration
          </span>
        </div>
        <Table
          rowKey="id"
          columns={planColumns}
          dataSource={plans}
          loading={loading}
          pagination={false}
        />
      </div>

      {/* Active Subscribers Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-900 m-0">
            Danh sách Hội viên Đang Hoạt Động Gần Đây
          </h2>
        </div>
        <Table
          rowKey="id"
          columns={subscriberColumns}
          dataSource={analytics?.recent_subscribers || []}
          loading={loading}
          pagination={{ pageSize: 8, showSizeChanger: false }}
        />
      </div>

      {/* Create / Edit Plan Modal */}
      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saving}
        okText={editingPlan ? 'Lưu bảng giá' : 'Tạo gói'}
        cancelText="Hủy"
        width={560}
        destroyOnHidden
        title={
          <span className="font-bold text-base">
            {editingPlan ? `Chỉnh sửa gói: ${editingPlan.name}` : 'Tạo Gói Thuê Bao Mới'}
          </span>
        }
      >
        <Form form={form} layout="vertical" onFinish={handleSave} className="pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {!editingPlan && (
              <Form.Item
                name="code"
                label="Mã gói (duy nhất)"
                rules={[{ required: true, message: 'Nhập mã gói (VD: PLUS_14D)' }]}
              >
                <Input placeholder="VD: PLUS_14D" />
              </Form.Item>
            )}
            <Form.Item
              name="name"
              label="Tên hiển thị gói"
              className={editingPlan ? 'sm:col-span-2' : ''}
              rules={[{ required: true, message: 'Nhập tên gói' }]}
            >
              <Input placeholder="VD: KH Pro • Gói Tháng VIP" />
            </Form.Item>
          </div>

          <Form.Item name="description" label="Mô tả ngắn">
            <Input.TextArea rows={2} placeholder="Mô tả đặc quyền chính của gói..." />
          </Form.Item>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Form.Item name="tier" label="Hạng" rules={[{ required: true }]}>
              <Select
                options={[
                  { value: 'plus', label: 'PLUS' },
                  { value: 'pro', label: 'PRO VIP' },
                ]}
              />
            </Form.Item>
            <Form.Item
              name="duration_days"
              label="Thời hạn (ngày)"
              rules={[{ required: true, message: 'Nhập số ngày' }]}
            >
              <InputNumber min={1} max={3650} className="w-full" />
            </Form.Item>
            <Form.Item
              name="price"
              label="Giá bán (VNĐ)"
              rules={[{ required: true, message: 'Nhập giá bán' }]}
            >
              <InputNumber
                min={1000}
                step={1000}
                formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                parser={(v) => Number((v || '').replace(/,/g, '')) as any}
                className="w-full"
              />
            </Form.Item>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Form.Item name="booking_discount_pct" label="Giảm giá Booking (%)">
              <InputNumber min={0} max={50} className="w-full" />
            </Form.Item>
            <Form.Item name="free_extra_frames" label="Tặng thêm Frame sự kiện">
              <InputNumber min={0} max={20} className="w-full" />
            </Form.Item>
            <Form.Item name="sort_order" label="Thứ tự hiển thị">
              <InputNumber min={0} max={999} className="w-full" />
            </Form.Item>
          </div>

          <Form.Item
            name="featuresText"
            label="Danh sách quyền lợi (mỗi dòng 1 quyền lợi)"
          >
            <Input.TextArea
              rows={3}
              placeholder={'Mở khóa toàn bộ kho Frame Pro\nGiảm 5% khi đặt lịch sự kiện'}
            />
          </Form.Item>

          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-200">
            <span className="text-xs font-bold text-gray-700">
              Hiển thị & Cho phép khách hàng đăng ký
            </span>
            <Form.Item name="is_active" valuePropName="checked" noStyle>
              <Switch checkedChildren="Mở bán" unCheckedChildren="Ẩn" />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  )
}

export default AdminSubscriptionsPage
