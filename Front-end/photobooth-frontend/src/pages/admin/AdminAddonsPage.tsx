import { useEffect, useState } from 'react'
import {
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Upload,
  message,
} from 'antd'
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SearchOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import { addonsApi, type AddonCategory, type AddonItem } from '@/api/addons.api'
import { adminApi } from '@/api/admin.api'

const CATEGORY_OPTIONS: { value: AddonCategory; label: string; color: string }[] = [
  { value: 'design', label: 'Thiết kế (Design)', color: 'purple' },
  { value: 'equipment', label: 'Thiết bị (Equipment)', color: 'blue' },
  { value: 'digital', label: 'Kỹ thuật số / AI', color: 'cyan' },
  { value: 'props', label: 'Phụ kiện (Props)', color: 'pink' },
  { value: 'premium', label: 'Cao cấp (Premium)', color: 'gold' },
]

const AdminAddonsPage = () => {
  const [addons, setAddons] = useState<AddonItem[]>([])
  const [loading, setLoading] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [search, setSearch] = useState<string>('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingAddon, setEditingAddon] = useState<AddonItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploadingIcon, setUploadingIcon] = useState(false)
  const [form] = Form.useForm()

  const isFreeWatch = Form.useWatch('is_free', form)

  const fetchAddons = async () => {
    try {
      setLoading(true)
      const data = await addonsApi.getAdminAddons({
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        is_active: statusFilter !== 'all' ? statusFilter : undefined,
        search: search.trim() || undefined,
      })
      setAddons(data)
    } catch {
      message.error('Không thể tải danh sách dịch vụ Add-ons')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAddons()
  }, [categoryFilter, statusFilter])

  const openCreateModal = () => {
    setEditingAddon(null)
    form.resetFields()
    form.setFieldsValue({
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
    form.setFieldsValue({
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

  const handleSave = async () => {
    try {
      const values = await form.validateFields()
      setSaving(true)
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
      fetchAddons()
    } catch (err: any) {
      if (err?.errorFields) return
      message.error(err?.response?.data?.message || 'Lưu Add-on thất bại')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (record: AddonItem, checked: boolean) => {
    try {
      await addonsApi.updateAddon(record.id, { is_active: checked })
      setAddons((prev) => prev.map((a) => (a.id === record.id ? { ...a, is_active: checked } : a)))
      message.success(checked ? 'Đã bật hiển thị Add-on' : 'Đã ẩn Add-on khỏi trang đặt lịch')
    } catch {
      message.error('Cập nhật trạng thái thất bại')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await addonsApi.deleteAddon(id)
      message.success('Đã xóa dịch vụ Add-on')
      fetchAddons()
    } catch {
      message.error('Không thể xóa dịch vụ Add-on')
    }
  }

  const handleUploadIcon = async (file: File) => {
    try {
      setUploadingIcon(true)
      const res = await adminApi.uploadAsset(file, 'addons')
      if (res?.fileUrl) {
        form.setFieldValue('icon_url', res.fileUrl)
        message.success('Tải ảnh đại diện thành công')
      }
    } catch {
      message.error('Upload ảnh thất bại')
    } finally {
      setUploadingIcon(false)
    }
    return false
  }

  const columns = [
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
          <span className="font-mono font-semibold text-purple-700">
            {Number(record.price).toLocaleString('vi-VN')}đ
          </span>
        ),
    },
    {
      title: 'Nhóm',
      dataIndex: 'category',
      key: 'category',
      width: 140,
      render: (cat: string) => {
        const found = CATEGORY_OPTIONS.find((c) => c.value === cat)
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
        <Switch checked={isActive} onChange={(checked) => handleToggleActive(record, checked)} />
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
            onConfirm={() => handleDelete(record.id)}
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
          <h1 className="text-2xl font-bold text-gray-900">Quản lý Dịch vụ Add-ons</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Cấu hình dịch vụ bổ sung hiển thị động trên trang đặt lịch của khách hàng.
          </p>
        </div>
        <Button type="primary" icon={<PlusOutlined />} size="large" onClick={openCreateModal}>
          Thêm Add-on
        </Button>
      </div>

      {/* Bộ lọc */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 flex flex-wrap items-center gap-3">
        <Select
          value={categoryFilter}
          onChange={setCategoryFilter}
          style={{ width: 200 }}
          options={[
            { value: 'all', label: 'Tất cả nhóm' },
            ...CATEGORY_OPTIONS.map((c) => ({ value: c.value, label: c.label })),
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

      {/* Bảng dữ liệu */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <Table
          rowKey="id"
          columns={columns}
          dataSource={addons}
          loading={loading}
          pagination={{ pageSize: 15, showSizeChanger: false }}
        />
      </div>

      {/* Modal Thêm / Sửa */}
      <Modal
        title={editingAddon ? 'Chỉnh sửa dịch vụ Add-on' : 'Thêm dịch vụ Add-on mới'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={handleSave}
        confirmLoading={saving}
        okText={editingAddon ? 'Lưu thay đổi' : 'Tạo Add-on'}
        cancelText="Hủy"
        width={620}
      >
        <Form form={form} layout="vertical" className="mt-4">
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
                options={CATEGORY_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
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
                value={form.getFieldValue('icon_url')}
                onChange={(e) => form.setFieldValue('icon_url', e.target.value)}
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
