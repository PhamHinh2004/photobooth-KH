import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Upload,
  message,
} from 'antd'
import {
  CarOutlined,
  DeleteOutlined,
  DollarOutlined,
  EditOutlined,
  GiftOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  SearchOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import { addonsApi, type AddonCategory, type AddonItem } from '@/features/booking/api/addons.api'
import { adminApi } from '@/features/admin/api/admin.api'
import { bookingApi, type BookingPricingConfig } from '@/features/booking/api/booking.api'

const CUSTOMER_CATEGORY_OPTIONS: { value: AddonCategory; label: string; color: string }[] = [
  { value: 'design', label: 'Thiết kế (Design)', color: 'purple' },
  { value: 'equipment', label: 'Thiết bị (Equipment)', color: 'blue' },
  { value: 'digital', label: 'Kỹ thuật số / AI', color: 'cyan' },
  { value: 'props', label: 'Phụ kiện (Props)', color: 'pink' },
  { value: 'premium', label: 'Cao cấp (Premium)', color: 'gold' },
]

const MATCH_TYPE_OPTIONS = [
  { value: 'city_and_district', label: 'Theo Tỉnh/Thành + Quận/Huyện cụ thể', color: 'purple' },
  { value: 'city_only', label: 'Theo danh sách Tỉnh/Thành phố', color: 'blue' },
  { value: 'fallback', label: 'Mặc định cho các tỉnh còn lại', color: 'orange' },
] as const

const PROTECTED_SYSTEM_CODES = new Set([
  'BOOKING_HOURLY_RATE',
  'BOOKING_EXTRA_FRAME_FEE',
  'TRAVEL_OTHER_PROVINCES',
])

const formatVnd = (val: number) => `${Math.round(Number(val || 0)).toLocaleString('vi-VN')}đ`

const AdminAddonsPage = () => {
  const [activeTab, setActiveTab] = useState<string>('base_pricing')

  const [pricingConfig, setPricingConfig] = useState<BookingPricingConfig | null>(null)
  const [basePricingRows, setBasePricingRows] = useState<AddonItem[]>([])
  const [loadingBasePricing, setLoadingBasePricing] = useState(false)
  const [savingBasePricing, setSavingBasePricing] = useState(false)
  const [basePricingForm] = Form.useForm()
  const watchedHourlyRate = Form.useWatch('hourly_rate', basePricingForm) ?? 1200000
  const watchedEarlyBirdEnabled = Form.useWatch('early_bird_enabled', basePricingForm) ?? true
  const watchedEarlyBirdDays = Form.useWatch('early_bird_days', basePricingForm) ?? 14
  const watchedEarlyBirdPct = Form.useWatch('early_bird_discount_pct', basePricingForm) ?? 10
  const watchedSetupMinutes = Form.useWatch('setup_buffer_minutes', basePricingForm) ?? 90
  const watchedCleanupMinutes = Form.useWatch('cleanup_buffer_minutes', basePricingForm) ?? 30

  const [travelZones, setTravelZones] = useState<AddonItem[]>([])
  const [loadingZones, setLoadingZones] = useState(false)
  const [zoneModalOpen, setZoneModalOpen] = useState(false)
  const [editingZone, setEditingZone] = useState<AddonItem | null>(null)
  const [savingZone, setSavingZone] = useState(false)
  const [zoneForm] = Form.useForm()
  const watchedZoneIsFree = Form.useWatch('is_free', zoneForm)
  const watchedZoneMatchType = Form.useWatch('match_type', zoneForm)

  const [addons, setAddons] = useState<AddonItem[]>([])
  const [loadingAddons, setLoadingAddons] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState<string>('customer_addons')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [search, setSearch] = useState<string>('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingAddon, setEditingAddon] = useState<AddonItem | null>(null)
  const [savingAddon, setSavingAddon] = useState(false)
  const [uploadingIcon, setUploadingIcon] = useState(false)
  const [addonForm] = Form.useForm()
  const isFreeWatch = Form.useWatch('is_free', addonForm)

  const fetchBasePricing = async () => {
    try {
      setLoadingBasePricing(true)
      const [configRes, rowsRes] = await Promise.all([
        bookingApi.getPricingConfig(),
        addonsApi.getAdminAddons({ category: 'base_pricing' }),
      ])
      setPricingConfig(configRes)
      setBasePricingRows(rowsRes)
      basePricingForm.setFieldsValue({
        hourly_rate: configRes.hourly_rate,
        extra_frame_price: configRes.extra_frame_price,
        free_frames_limit: configRes.free_frames_limit,
        min_duration_hours: configRes.min_duration_hours,
        early_bird_enabled: configRes.early_bird_enabled,
        early_bird_days: configRes.early_bird_days,
        early_bird_discount_pct: configRes.early_bird_discount_pct,
        setup_buffer_minutes: configRes.setup_buffer_minutes,
        cleanup_buffer_minutes: configRes.cleanup_buffer_minutes,
        hold_duration_minutes: configRes.hold_duration_minutes,
      })
    } catch {
      message.error('Không thể tải cấu hình bảng giá Booking')
    } finally {
      setLoadingBasePricing(false)
    }
  }

  const fetchTravelZones = async () => {
    try {
      setLoadingZones(true)
      const data = await addonsApi.getAdminAddons({ category: 'travel_fee' })
      const sorted = [...data].sort(
        (a, b) =>
          Number(a.metadata?.priority ?? a.sort_order ?? 50) -
          Number(b.metadata?.priority ?? b.sort_order ?? 50),
      )
      setTravelZones(sorted)
    } catch {
      message.error('Không thể tải danh sách phí di chuyển theo khu vực')
    } finally {
      setLoadingZones(false)
    }
  }

  const fetchAddons = async () => {
    try {
      setLoadingAddons(true)
      const data = await addonsApi.getAdminAddons({
        category: categoryFilter,
        is_active: statusFilter !== 'all' ? statusFilter : undefined,
        search: search.trim() || undefined,
      })
      setAddons(data)
    } catch {
      message.error('Không thể tải danh sách dịch vụ Add-ons')
    } finally {
      setLoadingAddons(false)
    }
  }

  useEffect(() => {
    void fetchBasePricing()
    void fetchTravelZones()
  }, [])

  useEffect(() => {
    void fetchAddons()
  }, [categoryFilter, statusFilter])

  const handleSaveBasePricing = async () => {
    try {
      const values = await basePricingForm.validateFields()
      setSavingBasePricing(true)

      const hourlyRow = basePricingRows.find((r) => r.code === 'BOOKING_HOURLY_RATE')
      const extraFrameRow = basePricingRows.find((r) => r.code === 'BOOKING_EXTRA_FRAME_FEE')

      const hourlyPayload = {
        price: Number(values.hourly_rate || 0),
        is_free: Number(values.hourly_rate || 0) === 0,
        metadata: {
          min_duration_hours: Number(values.min_duration_hours || 2),
          free_frames_limit: Number(values.free_frames_limit ?? 2),
          early_bird_enabled: Boolean(values.early_bird_enabled),
          early_bird_days: Number(values.early_bird_days || 14),
          early_bird_discount_pct: Number(values.early_bird_discount_pct ?? 0),
          setup_buffer_minutes: Number(values.setup_buffer_minutes ?? 90),
          cleanup_buffer_minutes: Number(values.cleanup_buffer_minutes ?? 30),
          hold_duration_minutes: Number(values.hold_duration_minutes || 15),
        },
      }

      const extraFramePrice = Number(values.extra_frame_price || 0)
      const extraFramePayload = {
        price: extraFramePrice,
        is_free: extraFramePrice === 0,
      }

      if (hourlyRow) {
        await addonsApi.updateAddon(hourlyRow.id, hourlyPayload)
      } else {
        await addonsApi.createAddon({
          code: 'BOOKING_HOURLY_RATE',
          name: 'Đơn giá thuê Photobooth theo giờ',
          category: 'base_pricing',
          is_active: true,
          sort_order: 1,
          ...hourlyPayload,
        })
      }

      if (extraFrameRow) {
        await addonsApi.updateAddon(extraFrameRow.id, extraFramePayload)
      } else {
        await addonsApi.createAddon({
          code: 'BOOKING_EXTRA_FRAME_FEE',
          name: 'Phụ phí thêm mẫu Frame vượt hạn mức',
          category: 'base_pricing',
          is_active: true,
          sort_order: 2,
          ...extraFramePayload,
        })
      }

      message.success('Đã cập nhật bảng giá Booking động thành công! Mọi báo giá mới sẽ áp dụng ngay.')
      await fetchBasePricing()
    } catch (err: any) {
      if (err?.errorFields) return
      message.error(err?.response?.data?.message || 'Cập nhật cấu hình bảng giá thất bại')
    } finally {
      setSavingBasePricing(false)
    }
  }

  const openCreateZoneModal = () => {
    setEditingZone(null)
    zoneForm.resetFields()
    zoneForm.setFieldsValue({
      match_type: 'city_only',
      price: 300000,
      is_free: false,
      is_active: true,
      priority: 25,
      provinces: [],
      districts: [],
    })
    setZoneModalOpen(true)
  }

  const openEditZoneModal = (record: AddonItem) => {
    setEditingZone(record)
    zoneForm.setFieldsValue({
      name: record.name,
      name_en: record.metadata?.name_en || '',
      description: record.description || '',
      tag: record.tag || '',
      match_type: record.metadata?.match_type || 'city_only',
      provinces: Array.isArray(record.metadata?.provinces) ? record.metadata.provinces : [],
      districts: Array.isArray(record.metadata?.districts) ? record.metadata.districts : [],
      priority: Number(record.metadata?.priority ?? record.sort_order ?? 50),
      price: Number(record.price || 0),
      is_free: Boolean(record.is_free) || Number(record.price || 0) === 0,
      is_active: record.is_active,
    })
    setZoneModalOpen(true)
  }

  const handleSaveZone = async () => {
    try {
      const values = await zoneForm.validateFields()
      setSavingZone(true)
      const isFree = Boolean(values.is_free) || Number(values.price || 0) === 0
      const payload = {
        name: values.name.trim(),
        description: values.description?.trim() || undefined,
        tag: values.tag?.trim() || undefined,
        category: 'travel_fee' as AddonCategory,
        price: isFree ? 0 : Number(values.price || 0),
        is_free: isFree,
        is_active: Boolean(values.is_active),
        sort_order: Number(values.priority ?? 50),
        metadata: {
          name_en: values.name_en?.trim() || values.name.trim(),
          match_type: values.match_type || 'city_only',
          provinces: Array.isArray(values.provinces) ? values.provinces : [],
          districts:
            values.match_type === 'city_and_district' && Array.isArray(values.districts)
              ? values.districts
              : [],
          priority: Number(values.priority ?? 50),
        },
      }

      if (editingZone) {
        await addonsApi.updateAddon(editingZone.id, payload)
        message.success('Đã cập nhật mức phí di chuyển khu vực')
      } else {
        await addonsApi.createAddon(payload)
        message.success('Đã thêm khu vực tính phí di chuyển mới')
      }
      setZoneModalOpen(false)
      await fetchTravelZones()
    } catch (err: any) {
      if (err?.errorFields) return
      message.error(err?.response?.data?.message || 'Lưu khu vực phí di chuyển thất bại')
    } finally {
      setSavingZone(false)
    }
  }

  const handleToggleZoneActive = async (record: AddonItem, checked: boolean) => {
    try {
      await addonsApi.updateAddon(record.id, { is_active: checked })
      setTravelZones((prev) =>
        prev.map((z) => (z.id === record.id ? { ...z, is_active: checked } : z)),
      )
      message.success(checked ? 'Đã kích hoạt vùng phí di chuyển' : 'Đã tạm tắt vùng phí di chuyển')
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Cập nhật trạng thái thất bại')
    }
  }

  const handleDeleteZone = async (id: string) => {
    try {
      await addonsApi.deleteAddon(id)
      message.success('Đã xóa khu vực phí di chuyển')
      await fetchTravelZones()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể xóa khu vực này')
    }
  }

  const openCreateModal = () => {
    setEditingAddon(null)
    addonForm.resetFields()
    addonForm.setFieldsValue({
      category: 'equipment',
      price: 500000,
      is_free: false,
      is_active: true,
      sort_order: addons.length + 1,
    })
    setModalOpen(true)
  }

  const openEditModal = (record: AddonItem) => {
    setEditingAddon(record)
    addonForm.setFieldsValue({
      name: record.name,
      description: record.description || '',
      price: Number(record.price || 0),
      category: record.category,
      tag: record.tag || '',
      icon_url: record.icon_url || '',
      is_free: record.is_free,
      is_active: record.is_active,
      sort_order: record.sort_order,
    })
    setModalOpen(true)
  }

  const handleSaveAddon = async () => {
    try {
      const values = await addonForm.validateFields()
      setSavingAddon(true)
      const payload = {
        ...values,
        price: values.is_free ? 0 : Number(values.price || 0),
        tag: values.tag?.trim() || undefined,
        icon_url: values.icon_url?.trim() || undefined,
      }

      if (editingAddon) {
        await addonsApi.updateAddon(editingAddon.id, payload)
        message.success('Cập nhật dịch vụ Add-on thành công')
      } else {
        await addonsApi.createAddon(payload)
        message.success('Thêm dịch vụ Add-on mới thành công')
      }
      setModalOpen(false)
      await fetchAddons()
    } catch (err: any) {
      if (err?.errorFields) return
      message.error(err?.response?.data?.message || 'Lưu Add-on thất bại')
    } finally {
      setSavingAddon(false)
    }
  }

  const handleToggleAddonActive = async (record: AddonItem, checked: boolean) => {
    try {
      await addonsApi.updateAddon(record.id, { is_active: checked })
      setAddons((prev) => prev.map((a) => (a.id === record.id ? { ...a, is_active: checked } : a)))
      message.success(checked ? 'Đã bật hiển thị Add-on' : 'Đã ẩn Add-on khỏi trang đặt lịch')
    } catch {
      message.error('Cập nhật trạng thái thất bại')
    }
  }

  const handleDeleteAddon = async (id: string) => {
    try {
      await addonsApi.deleteAddon(id)
      message.success('Đã xóa dịch vụ Add-on')
      await fetchAddons()
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Không thể xóa dịch vụ Add-on')
    }
  }

  const handleUploadIcon = async (file: File) => {
    try {
      setUploadingIcon(true)
      const res = await adminApi.uploadAsset(file, 'addons')
      if (res?.fileUrl) {
        addonForm.setFieldValue('icon_url', res.fileUrl)
        message.success('Tải ảnh đại diện thành công')
      }
    } catch {
      message.error('Upload ảnh thất bại')
    } finally {
      setUploadingIcon(false)
    }
    return false
  }

  const sample4HoursCost = useMemo(() => {
    const subtotal = 4 * Number(watchedHourlyRate || 0)
    const discount =
      watchedEarlyBirdEnabled && Number(watchedEarlyBirdPct || 0) > 0
        ? Math.round((subtotal * Number(watchedEarlyBirdPct || 0)) / 100)
        : 0
    return { subtotal, discount, final: Math.max(0, subtotal - discount) }
  }, [watchedHourlyRate, watchedEarlyBirdEnabled, watchedEarlyBirdPct])

  const travelZoneColumns = [
    {
      title: 'Ưu tiên',
      key: 'priority',
      width: 90,
      align: 'center' as const,
      render: (_: any, record: AddonItem) => (
        <Tag className="font-mono font-semibold">{record.metadata?.priority ?? record.sort_order ?? 50}</Tag>
      ),
    },
    {
      title: 'Khu vực áp dụng',
      dataIndex: 'name',
      key: 'name',
      render: (_: any, record: AddonItem) => (
        <div>
          <div className="font-semibold text-gray-900 flex items-center gap-2">
            <span>{record.name}</span>
            {record.code && PROTECTED_SYSTEM_CODES.has(record.code) && (
              <Tag color="gold" className="text-[11px]">Mặc định hệ thống</Tag>
            )}
          </div>
          {record.metadata?.name_en && (
            <div className="text-xs text-gray-400">{record.metadata.name_en}</div>
          )}
          {record.description && (
            <div className="text-xs text-gray-500 mt-0.5">{record.description}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Quy tắc khớp địa chỉ',
      key: 'match_type',
      width: 260,
      render: (_: any, record: AddonItem) => {
        const mt = record.metadata?.match_type || 'city_only'
        const found = MATCH_TYPE_OPTIONS.find((o) => o.value === mt)
        const provinces: string[] = Array.isArray(record.metadata?.provinces)
          ? record.metadata.provinces
          : []
        const districts: string[] = Array.isArray(record.metadata?.districts)
          ? record.metadata.districts
          : []
        return (
          <div className="space-y-1">
            <Tag color={found?.color || 'default'}>{found?.label || mt}</Tag>
            {provinces.length > 0 && (
              <div className="text-xs text-gray-500 line-clamp-2">
                <span className="font-medium text-gray-700">Tỉnh/TP:</span> {provinces.join(', ')}
              </div>
            )}
            {districts.length > 0 && (
              <div className="text-xs text-gray-500 line-clamp-2">
                <span className="font-medium text-gray-700">Quận/Huyện:</span> {districts.join(', ')}
              </div>
            )}
          </div>
        )
      },
    },
    {
      title: 'Phí chuyến đi',
      dataIndex: 'price',
      key: 'price',
      width: 150,
      render: (_: any, record: AddonItem) =>
        record.is_free || Number(record.price) === 0 ? (
          <Tag color="green" className="font-semibold">
            Miễn phí (0đ)
          </Tag>
        ) : (
          <span className="font-mono font-bold text-purple-700">{formatVnd(record.price)}</span>
        ),
    },
    {
      title: 'Áp dụng',
      dataIndex: 'is_active',
      key: 'is_active',
      width: 90,
      align: 'center' as const,
      render: (isActive: boolean, record: AddonItem) => (
        <Switch
          checked={isActive}
          onChange={(checked) => handleToggleZoneActive(record, checked)}
        />
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 110,
      align: 'right' as const,
      render: (_: any, record: AddonItem) => {
        const isProtected = Boolean(record.code && PROTECTED_SYSTEM_CODES.has(record.code))
        return (
          <Space>
            <Button size="small" icon={<EditOutlined />} onClick={() => openEditZoneModal(record)} />
            {!isProtected && (
              <Popconfirm
                title="Xóa vùng phí di chuyển?"
                description="Các đơn đã đặt trước đó vẫn giữ nguyên snapshot giá."
                onConfirm={() => handleDeleteZone(record.id)}
                okText="Xóa"
                cancelText="Hủy"
                okButtonProps={{ danger: true }}
              >
                <Button size="small" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            )}
          </Space>
        )
      },
    },
  ]

  const addonColumns = [
    {
      title: 'STT',
      dataIndex: 'sort_order',
      key: 'sort_order',
      width: 70,
      align: 'center' as const,
      render: (_: any, record: AddonItem, index: number) => (
        <span className="font-mono text-xs text-gray-500">{record.sort_order ?? index + 1}</span>
      ),
    },
    {
      title: 'Tên dịch vụ',
      dataIndex: 'name',
      key: 'name',
      render: (_: any, record: AddonItem) => (
        <div className="flex items-start gap-3">
          {record.icon_url && (
            <img
              src={record.icon_url}
              alt={record.name}
              className="w-10 h-10 rounded-lg object-cover border border-gray-200 shrink-0"
            />
          )}
          <div>
            <div className="font-semibold text-gray-900">{record.name}</div>
            {record.description && (
              <div className="text-xs text-gray-500 line-clamp-1 mt-0.5">{record.description}</div>
            )}
          </div>
        </div>
      ),
    },
    {
      title: 'Đơn giá',
      dataIndex: 'price',
      key: 'price',
      width: 150,
      render: (_: any, record: AddonItem) =>
        record.is_free || Number(record.price) === 0 ? (
          <Tag color="magenta" className="font-semibold">
            Miễn phí
          </Tag>
        ) : (
          <span className="font-mono font-semibold text-purple-700">{formatVnd(record.price)}</span>
        ),
    },
    {
      title: 'Nhóm',
      dataIndex: 'category',
      key: 'category',
      width: 140,
      render: (cat: string) => {
        const found = CUSTOMER_CATEGORY_OPTIONS.find((c) => c.value === cat)
        return <Tag color={found?.color || 'default'}>{found?.label || cat}</Tag>
      },
    },
    {
      title: 'Tag',
      dataIndex: 'tag',
      key: 'tag',
      width: 140,
      render: (tag: string | null) =>
        tag ? <Tag color="volcano">{tag}</Tag> : <span className="text-gray-300">—</span>,
    },
    {
      title: 'Hiển thị',
      dataIndex: 'is_active',
      key: 'is_active',
      width: 100,
      align: 'center' as const,
      render: (isActive: boolean, record: AddonItem) => (
        <Switch
          checked={isActive}
          onChange={(checked) => handleToggleAddonActive(record, checked)}
        />
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 120,
      align: 'right' as const,
      render: (_: any, record: AddonItem) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEditModal(record)} />
          <Popconfirm
            title="Xóa dịch vụ Add-on?"
            description="Các đơn đặt lịch cũ vẫn giữ nguyên snapshot giá đã đặt."
            onConfirm={() => handleDeleteAddon(record.id)}
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Cấu hình Bảng giá &amp; Dịch vụ Add-ons</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Quản lý tập trung đơn giá thuê giờ, ưu đãi đặt sớm, phí di chuyển theo khu vực và các dịch vụ bổ sung cho Booking.
          </p>
        </div>
        {activeTab === 'travel_fee' && (
          <Button type="primary" icon={<PlusOutlined />} size="large" onClick={openCreateZoneModal}>
            Thêm khu vực phí di chuyển
          </Button>
        )}
        {activeTab === 'addons' && (
          <Button type="primary" icon={<PlusOutlined />} size="large" onClick={openCreateModal}>
            Thêm Add-on
          </Button>
        )}
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        size="large"
        items={[
          {
            key: 'base_pricing',
            label: (
              <span className="inline-flex items-center gap-2 font-semibold">
                <DollarOutlined />
                Đơn giá thuê &amp; Chính sách
              </span>
            ),
            children: (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <Card
                  className="lg:col-span-8 rounded-xl"
                  loading={loadingBasePricing}
                  title="Thiết lập đơn giá cơ bản & chính sách Booking"
                  extra={
                    <Button icon={<ReloadOutlined />} onClick={fetchBasePricing} size="small">
                      Tải lại
                    </Button>
                  }
                >
                  <Form form={basePricingForm} layout="vertical">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Form.Item
                        label="Đơn giá thuê theo giờ (VND / giờ)"
                        name="hourly_rate"
                        rules={[{ required: true, message: 'Vui lòng nhập đơn giá thuê theo giờ' }]}
                      >
                        <InputNumber<number>
                          className="w-full"
                          min={0}
                          step={100000}
                          formatter={(val) => `${val ?? 0}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                          parser={(val) => Number((val || '0').replace(/\./g, ''))}
                        />
                      </Form.Item>

                      <Form.Item
                        label="Thời lượng thuê tối thiểu (giờ)"
                        name="min_duration_hours"
                        rules={[{ required: true }]}
                      >
                        <InputNumber className="w-full" min={1} max={12} />
                      </Form.Item>

                      <Form.Item
                        label="Số mẫu Frame miễn phí mặc định"
                        name="free_frames_limit"
                        rules={[{ required: true }]}
                      >
                        <InputNumber className="w-full" min={0} max={50} />
                      </Form.Item>

                      <Form.Item
                        label="Phụ phí mỗi mẫu Frame vượt hạn mức (VND)"
                        name="extra_frame_price"
                        rules={[{ required: true }]}
                      >
                        <InputNumber<number>
                          className="w-full"
                          min={0}
                          step={10000}
                          formatter={(val) => `${val ?? 0}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                          parser={(val) => Number((val || '0').replace(/\./g, ''))}
                        />
                      </Form.Item>
                    </div>

                    <Divider className="text-xs text-gray-500">
                      Ưu đãi đặt lịch sớm (Early Bird)
                    </Divider>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                      <Form.Item
                        label="Áp dụng ưu đãi đặt sớm"
                        name="early_bird_enabled"
                        valuePropName="checked"
                      >
                        <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                      </Form.Item>

                      <Form.Item label="Số ngày đặt trước tối thiểu" name="early_bird_days">
                        <InputNumber
                          className="w-full"
                          min={1}
                          max={365}
                          disabled={!watchedEarlyBirdEnabled}
                        />
                      </Form.Item>

                      <Form.Item label="Mức giảm giá (%)" name="early_bird_discount_pct">
                        <InputNumber
                          className="w-full"
                          min={0}
                          max={100}
                          disabled={!watchedEarlyBirdEnabled}
                          addonAfter="%"
                        />
                      </Form.Item>
                    </div>

                    <Divider className="text-xs text-gray-500">
                      Thời gian vận hành &amp; Giữ chỗ lịch hẹn
                    </Divider>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <Form.Item label="Setup trước giờ chụp (phút)" name="setup_buffer_minutes">
                        <InputNumber className="w-full" min={0} max={360} step={15} />
                      </Form.Item>
                      <Form.Item label="Thu dọn sau giờ chụp (phút)" name="cleanup_buffer_minutes">
                        <InputNumber className="w-full" min={0} max={360} step={15} />
                      </Form.Item>
                      <Form.Item label="Giữ chỗ chờ thanh toán (phút)" name="hold_duration_minutes">
                        <InputNumber className="w-full" min={5} max={120} step={5} />
                      </Form.Item>
                    </div>

                    <div className="pt-2 flex justify-end">
                      <Button
                        type="primary"
                        size="large"
                        icon={<SaveOutlined />}
                        loading={savingBasePricing}
                        onClick={handleSaveBasePricing}
                      >
                        Lưu cấu hình bảng giá
                      </Button>
                    </div>
                  </Form>
                </Card>

                <div className="lg:col-span-4 space-y-4">
                  <Card className="rounded-xl" title="Xem nhanh báo giá mẫu (Ca 4 tiếng)">
                    <div className="space-y-2.5 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Đơn giá giờ:</span>
                        <span className="font-mono font-bold text-gray-900">
                          {formatVnd(watchedHourlyRate)}/giờ
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Tạm tính 4 tiếng:</span>
                        <span className="font-mono font-semibold">{formatVnd(sample4HoursCost.subtotal)}</span>
                      </div>
                      {watchedEarlyBirdEnabled && Number(watchedEarlyBirdPct) > 0 && (
                        <div className="flex justify-between text-pink-600">
                          <span>Đặt sớm ≥ {watchedEarlyBirdDays} ngày (-{watchedEarlyBirdPct}%):</span>
                          <span className="font-mono font-semibold">-{formatVnd(sample4HoursCost.discount)}</span>
                        </div>
                      )}
                      <Divider className="my-2" />
                      <div className="flex justify-between text-base font-bold">
                        <span>Sau ưu đãi (chưa gồm ship):</span>
                        <span className="font-mono text-purple-700">{formatVnd(sample4HoursCost.final)}</span>
                      </div>
                      <div className="text-xs text-gray-500 pt-2">
                        Khóa lịch kỹ thuật: {watchedSetupMinutes} phút trước &amp; {watchedCleanupMinutes} phút sau sự kiện.
                      </div>
                    </div>
                  </Card>

                  <Alert
                    type="info"
                    showIcon
                    message="Đồng bộ tức thì & Bảo toàn đơn cũ"
                    description="Khi Admin lưu giá mới, trang đặt lịch của khách hàng sẽ cập nhật ngay lập tức. Toàn bộ các đơn đã tạo trước đó vẫn giữ nguyên snapshot giá tại thời điểm khách đặt."
                  />

                  {pricingConfig?.updated_at && (
                    <div className="text-xs text-gray-400 text-right">
                      Cập nhật gần nhất: {new Date(pricingConfig.updated_at).toLocaleString('vi-VN')}
                    </div>
                  )}
                </div>
              </div>
            ),
          },
          {
            key: 'travel_fee',
            label: (
              <span className="inline-flex items-center gap-2 font-semibold">
                <CarOutlined />
                Phí di chuyển theo khu vực ({travelZones.length})
              </span>
            ),
            children: (
              <div className="space-y-4">
                <Alert
                  type="info"
                  showIcon
                  message="Nguyên tắc khớp vùng phí di chuyển"
                  description="Hệ thống kiểm tra từ mức Ưu tiên nhỏ đến lớn (ví dụ: Ngoại thành TP.HCM ưu tiên 10 kiểm tra trước Nội thành TP.HCM ưu tiên 20). Nếu không khớp vùng cụ thể nào, hệ thống dùng vùng Mặc định tỉnh khác."
                />
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <Table
                    rowKey="id"
                    columns={travelZoneColumns}
                    dataSource={travelZones}
                    loading={loadingZones}
                    pagination={false}
                  />
                </div>
              </div>
            ),
          },
          {
            key: 'addons',
            label: (
              <span className="inline-flex items-center gap-2 font-semibold">
                <GiftOutlined />
                Dịch vụ Add-ons ({addons.length})
              </span>
            ),
            children: (
              <div className="space-y-4">
                <div className="bg-white p-4 rounded-xl border border-gray-200 flex flex-wrap items-center gap-3">
                  <Select
                    value={categoryFilter}
                    onChange={setCategoryFilter}
                    style={{ width: 210 }}
                    options={[
                      { value: 'customer_addons', label: 'Tất cả nhóm Add-ons' },
                      ...CUSTOMER_CATEGORY_OPTIONS.map((c) => ({ value: c.value, label: c.label })),
                    ]}
                  />
                  <Select
                    value={statusFilter}
                    onChange={setStatusFilter}
                    style={{ width: 160 }}
                    options={[
                      { value: 'all', label: 'Tất cả trạng thái' },
                      { value: 'true', label: 'Đang bật' },
                      { value: 'false', label: 'Đang ẩn' },
                    ]}
                  />
                  <Input
                    placeholder="Tìm theo tên, mô tả, tag..."
                    prefix={<SearchOutlined className="text-gray-400" />}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onPressEnter={fetchAddons}
                    allowClear
                    className="max-w-xs"
                  />
                  <Button onClick={fetchAddons}>Tìm kiếm</Button>
                </div>

                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <Table
                    rowKey="id"
                    columns={addonColumns}
                    dataSource={addons}
                    loading={loadingAddons}
                    pagination={{ pageSize: 15, showSizeChanger: false }}
                  />
                </div>
              </div>
            ),
          },
        ]}
      />

      {/* Modal Thêm / Sửa Khu vực Phí di chuyển */}
      <Modal
        title={editingZone ? 'Chỉnh sửa khu vực phí di chuyển' : 'Thêm khu vực phí di chuyển mới'}
        open={zoneModalOpen}
        onCancel={() => setZoneModalOpen(false)}
        onOk={handleSaveZone}
        confirmLoading={savingZone}
        okText={editingZone ? 'Lưu thay đổi' : 'Tạo khu vực'}
        cancelText="Hủy"
        width={640}
      >
        <Form form={zoneForm} layout="vertical" className="mt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Form.Item
              label="Tên khu vực (Tiếng Việt)"
              name="name"
              rules={[{ required: true, message: 'Vui lòng nhập tên khu vực' }]}
            >
              <Input placeholder="VD: Ngoại thành TP.HCM" maxLength={150} />
            </Form.Item>
            <Form.Item label="Tên khu vực (Tiếng Anh)" name="name_en">
              <Input placeholder="VD: Outer Ho Chi Minh City" maxLength={150} />
            </Form.Item>
          </div>

          <Form.Item label="Mô tả ngắn" name="description">
            <Input placeholder="VD: Áp dụng cho các huyện ngoại thành xa..." />
          </Form.Item>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Form.Item label="Quy tắc khớp địa chỉ" name="match_type" rules={[{ required: true }]}>
              <Select
                disabled={Boolean(editingZone?.code && PROTECTED_SYSTEM_CODES.has(editingZone.code))}
                options={MATCH_TYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              />
            </Form.Item>

            <Form.Item
              label="Độ ưu tiên khớp (nhỏ khớp trước)"
              name="priority"
              rules={[{ required: true }]}
            >
              <InputNumber className="w-full" min={0} max={9999} />
            </Form.Item>
          </div>

          {watchedZoneMatchType !== 'fallback' && (
            <Form.Item
              label="Từ khóa Tỉnh / Thành phố áp dụng (nhập và nhấn Enter)"
              name="provinces"
              tooltip="Khớp không phân biệt hoa thường, ví dụ: hồ chí minh, bình dương, đồng nai..."
            >
              <Select mode="tags" tokenSeparators={[',']} placeholder="VD: bình dương, đồng nai, long an" />
            </Form.Item>
          )}

          {watchedZoneMatchType === 'city_and_district' && (
            <Form.Item
              label="Từ khóa Quận / Huyện áp dụng (nhập và nhấn Enter)"
              name="districts"
              tooltip="Ví dụ: củ chi, cần giờ, hóc môn, bình chánh, nhà bè"
            >
              <Select mode="tags" tokenSeparators={[',']} placeholder="VD: củ chi, nhà bè, hóc môn" />
            </Form.Item>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <Form.Item label="Phí di chuyển (VND)" name="price">
              <InputNumber<number>
                className="w-full"
                min={0}
                step={50000}
                disabled={Boolean(watchedZoneIsFree)}
                formatter={(val) => `${val ?? 0}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                parser={(val) => Number((val || '0').replace(/\./g, ''))}
              />
            </Form.Item>

            <Form.Item label="Miễn phí" name="is_free" valuePropName="checked">
              <Switch />
            </Form.Item>

            <Form.Item label="Kích hoạt" name="is_active" valuePropName="checked">
              <Switch />
            </Form.Item>
          </div>
        </Form>
      </Modal>

      {/* Modal Thêm / Sửa Add-on */}
      <Modal
        title={editingAddon ? 'Chỉnh sửa dịch vụ Add-on' : 'Thêm dịch vụ Add-on mới'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={handleSaveAddon}
        confirmLoading={savingAddon}
        okText={editingAddon ? 'Lưu thay đổi' : 'Tạo Add-on'}
        cancelText="Hủy"
        width={620}
      >
        <Form form={addonForm} layout="vertical" className="mt-4">
          <Form.Item
            label="Tên dịch vụ"
            name="name"
            rules={[{ required: true, message: 'Vui lòng nhập tên dịch vụ' }]}
          >
            <Input placeholder="VD: Thiết kế Frame in độc quyền theo nhận diện" maxLength={150} />
          </Form.Item>

          <Form.Item label="Mô tả chi tiết" name="description">
            <Input.TextArea
              rows={3}
              placeholder="Mô tả ngắn gọn giá trị mang lại cho khách hàng..."
            />
          </Form.Item>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Form.Item label="Nhóm phân loại" name="category" rules={[{ required: true }]}>
              <Select
                options={CUSTOMER_CATEGORY_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
              />
            </Form.Item>

            <Form.Item label="Tag hiển thị (Badge)" name="tag">
              <Input placeholder="VD: Phổ biến nhất, Sang trọng..." maxLength={50} />
            </Form.Item>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <Form.Item label="Đơn giá (VND)" name="price">
              <InputNumber<number>
                className="w-full"
                min={0}
                step={50000}
                disabled={Boolean(isFreeWatch)}
                formatter={(val) => `${val ?? 0}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                parser={(val) => Number((val || '0').replace(/\./g, ''))}
              />
            </Form.Item>

            <Form.Item label="Thứ tự hiển thị" name="sort_order">
              <InputNumber className="w-full" min={0} />
            </Form.Item>

            <div className="flex gap-6 pt-2">
              <Form.Item label="Miễn phí" name="is_free" valuePropName="checked">
                <Switch />
              </Form.Item>
              <Form.Item label="Hiển thị" name="is_active" valuePropName="checked">
                <Switch />
              </Form.Item>
            </div>
          </div>

          <Form.Item label="Ảnh đại diện (Icon URL)" name="icon_url">
            <div className="flex gap-2">
              <Input
                placeholder="https://... hoặc upload ảnh bên cạnh"
                value={addonForm.getFieldValue('icon_url')}
                onChange={(e) => addonForm.setFieldValue('icon_url', e.target.value)}
              />
              <Upload showUploadList={false} beforeUpload={handleUploadIcon} accept="image/*">
                <Button icon={<UploadOutlined />} loading={uploadingIcon}>
                  Upload
                </Button>
              </Upload>
            </div>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

export default AdminAddonsPage
