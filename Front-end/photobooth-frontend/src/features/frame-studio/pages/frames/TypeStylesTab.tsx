import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Modal, Spin, Switch, message, Input } from 'antd';
import {
  AppstoreOutlined,
  ArrowRightOutlined,
  DeleteOutlined,
  EditOutlined,
  FireOutlined,
  PictureOutlined,
  PlusOutlined,
  SearchOutlined,
  StarFilled,
  TagsOutlined,
} from '@ant-design/icons';
import {
  typeStylesAdminApi,
  TypeStyleStatItem,
  TypeStylePayload,
} from '@/features/frame-studio/api/type-styles.admin.api';

const emptyForm: TypeStylePayload = { name: '', description: '', is_active: true, sort_order: 0 };

const getErrorMessage = (err: any) =>
  err?.response?.data?.message || 'Có lỗi xảy ra, vui lòng thử lại';

export const TypeStylesTab: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TypeStyleStatItem | null>(null);
  const [form, setForm] = useState<TypeStylePayload>(emptyForm);

  const { data, isLoading } = useQuery({
    queryKey: ['adminTypeStyleStats'],
    queryFn: typeStylesAdminApi.getStats,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['adminTypeStyleStats'] });
    queryClient.invalidateQueries({ queryKey: ['adminFrames'] });
    queryClient.invalidateQueries({ queryKey: ['adminFrameStats'] });
  };

  const saveMutation = useMutation({
    mutationFn: (payload: TypeStylePayload) =>
      editing ? typeStylesAdminApi.update(editing.id, payload) : typeStylesAdminApi.create(payload),
    onSuccess: () => {
      message.success(editing ? 'Cập nhật type style thành công' : 'Tạo type style thành công');
      setModalOpen(false);
      invalidate();
    },
    onError: (err) => message.error(getErrorMessage(err)),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      typeStylesAdminApi.update(id, { is_active }),
    onSuccess: invalidate,
    onError: (err) => message.error(getErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => typeStylesAdminApi.remove(id),
    onSuccess: () => {
      message.success('Đã xóa type style');
      invalidate();
    },
    onError: (err) => message.error(getErrorMessage(err)),
  });

  const filteredItems = useMemo(() => {
    const list = data?.items ?? [];
    return list.filter((item) => {
      const matchSearch =
        item.name.toLowerCase().includes(search.toLowerCase()) ||
        (item.description ?? '').toLowerCase().includes(search.toLowerCase());
      const matchStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'active'
          ? item.is_active
          : !item.is_active;
      return matchSearch && matchStatus;
    });
  }, [data, search, statusFilter]);

  const maxFrames = Math.max(1, ...(data?.items ?? []).map((i) => i.frame_count));

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (item: TypeStyleStatItem) => {
    setEditing(item);
    setForm({
      name: item.name,
      description: item.description ?? '',
      is_active: item.is_active,
      sort_order: item.sort_order,
    });
    setModalOpen(true);
  };

  const confirmDelete = (item: TypeStyleStatItem) => {
    Modal.confirm({
      title: `Xóa type style "${item.name}"?`,
      content:
        item.frame_count > 0
          ? `${item.frame_count} frame đang thuộc style này sẽ chuyển về "Chưa phân loại".`
          : 'Hành động này không thể hoàn tác.',
      okText: 'Xóa',
      okButtonProps: { danger: true },
      cancelText: 'Hủy',
      onOk: () => deleteMutation.mutateAsync(item.id),
    });
  };

  const handleSubmit = () => {
    if (!form.name?.trim()) {
      message.warning('Vui lòng nhập tên type style');
      return;
    }
    saveMutation.mutate({
      ...form,
      name: form.name.trim(),
      sort_order: Number(form.sort_order) || 0,
    });
  };

  const ov = data?.overview;
  const assignedPct = ov && ov.total_frames ? Math.round((ov.assigned_frames / ov.total_frames) * 100) : 0;

  const metricCards = [
    {
      label: 'TỔNG TYPE STYLE',
      value: ov?.total_styles,
      sub: `${ov?.active_styles ?? 0} đang hoạt động`,
      icon: <TagsOutlined />,
      color: 'blue',
    },
    {
      label: 'FRAME ĐÃ PHÂN LOẠI',
      value: ov?.assigned_frames,
      sub: `${assignedPct}% / ${ov?.total_frames ?? 0} frame`,
      icon: <PictureOutlined />,
      color: 'indigo',
      progress: assignedPct,
    },
    {
      label: 'FRAME CHƯA PHÂN LOẠI',
      value: ov?.unassigned_frames,
      sub: 'Cần gán type style',
      icon: <AppstoreOutlined />,
      color: 'amber',
    },
    {
      label: 'TỔNG LƯỢT SỬ DỤNG',
      value: ov?.total_usage,
      sub: 'Của các frame đã phân loại',
      icon: <FireOutlined />,
      color: 'pink',
    },
  ];

  const colorMap: Record<string, { bg: string; soft: string; text: string; bar: string }> = {
    blue: { bg: 'bg-blue-50', soft: 'bg-blue-100', text: 'text-blue-600', bar: 'bg-blue-500' },
    indigo: { bg: 'bg-indigo-50', soft: 'bg-indigo-100', text: 'text-indigo-600', bar: 'bg-indigo-500' },
    amber: { bg: 'bg-amber-50', soft: 'bg-amber-100', text: 'text-amber-600', bar: 'bg-amber-400' },
    pink: { bg: 'bg-pink-50', soft: 'bg-pink-100', text: 'text-pink-600', bar: 'bg-pink-500' },
  };

  return (
    <div>
      {/* Sub Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900 m-0">Quản Lý Phân Loại (Type Styles)</h2>
          <p className="text-xs text-gray-500 m-0">
            Tạo và sắp xếp các chủ đề, phong cách thiết kế cho hệ thống photobooth
          </p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2 bg-[#e94560] hover:bg-[#d63851] text-white rounded-xl text-xs font-bold shadow-md shadow-[#e94560]/20 transition-all hover:-translate-y-0.5"
        >
          <PlusOutlined /> Thêm Type Style Mới
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {metricCards.map((c) => {
          const col = colorMap[c.color];
          return (
            <div
              key={c.label}
              className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative overflow-hidden group"
            >
              <div
                className={`absolute -right-6 -top-6 w-24 h-24 ${col.bg} rounded-full group-hover:scale-150 transition-transform duration-500 ease-out z-0`}
              />
              <div className="relative z-10">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">{c.label}</span>
                  <div className={`w-8 h-8 rounded-full ${col.soft} flex items-center justify-center ${col.text}`}>
                    {c.icon}
                  </div>
                </div>
                <div className="text-2xl font-black text-gray-800">
                  {isLoading ? <Spin size="small" /> : (c.value ?? 0).toLocaleString()}
                </div>
                {c.progress !== undefined ? (
                  <div className="w-full bg-gray-100 h-1.5 rounded-full mt-2.5 overflow-hidden">
                    <div
                      className={`${col.bar} h-full rounded-full transition-all duration-700`}
                      style={{ width: `${c.progress}%` }}
                    />
                  </div>
                ) : null}
                <div className="text-xs text-gray-500 mt-2 font-medium">{c.sub}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 mb-6 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Input
            prefix={<SearchOutlined className="text-gray-400 mr-1" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên hoặc mô tả phong cách..."
            allowClear
            className="rounded-xl py-2 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 bg-gray-50 p-1 rounded-xl self-start md:self-auto border border-gray-200/60">
          {(
            [
              { key: 'all', label: 'Tất cả' },
              { key: 'active', label: 'Hoạt động' },
              { key: 'inactive', label: 'Tạm ẩn' },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              onClick={() => setStatusFilter(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                statusFilter === t.key
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content Grid */}
      {isLoading ? (
        <div className="p-12 text-center">
          <Spin size="large" />
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-dashed border-gray-200">
          <TagsOutlined className="text-4xl text-gray-300 mb-2" />
          <p className="text-sm text-gray-500 font-medium">Không tìm thấy type style nào phù hợp</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const pct = Math.round((item.frame_count / maxFrames) * 100);
            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex flex-col justify-between hover:shadow-md transition-all duration-300 group hover:-translate-y-0.5"
              >
                <div>
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 bg-gray-100 text-gray-600 rounded">
                        #{item.sort_order}
                      </span>
                      <h3 className="text-base font-bold text-gray-900 group-hover:text-[#e94560] transition-colors m-0">
                        {item.name}
                      </h3>
                    </div>
                    <Switch
                      size="small"
                      checked={item.is_active}
                      onChange={(checked) => toggleMutation.mutate({ id: item.id, is_active: checked })}
                    />
                  </div>

                  <p className="text-xs text-gray-500 line-clamp-2 min-h-[32px] mb-4">
                    {item.description || 'Chưa có mô tả cho phong cách này.'}
                  </p>

                  <div className="space-y-2 mb-4">
                    <div className="flex justify-between text-xs font-semibold text-gray-600">
                      <span>Số frame trực thuộc</span>
                      <span className="font-black text-[#e94560]">{item.frame_count}</span>
                    </div>
                    <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-[#e94560] h-full rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 py-3 border-t border-b border-gray-100 text-center mb-4 bg-gray-50/50 rounded-xl">
                    <div>
                      <div className="text-[10px] text-gray-400 font-bold uppercase">Active</div>
                      <div className="text-xs font-black text-emerald-600">{item.active_frame_count}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-gray-400 font-bold uppercase">Lượt dùng</div>
                      <div className="text-xs font-black text-gray-800 flex items-center justify-center gap-0.5">
                        <FireOutlined className="text-[#e94560]" /> {item.total_usage}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-gray-400 font-bold uppercase">Rating</div>
                      <div className="text-xs font-black text-amber-600 flex items-center justify-center gap-0.5">
                        <StarFilled className="text-amber-400" /> {Number(item.avg_rating || 0).toFixed(1)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex gap-1">
                    <button
                      onClick={() => openEdit(item)}
                      className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors text-xs"
                      title="Sửa"
                    >
                      <EditOutlined />
                    </button>
                    <button
                      onClick={() => confirmDelete(item)}
                      className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors text-xs"
                      title="Xóa"
                    >
                      <DeleteOutlined />
                    </button>
                  </div>

                  <button
                    onClick={() => navigate(`/admin/type-styles/${item.id}`)}
                    className="flex items-center gap-1 text-xs font-bold text-[#e94560] hover:text-[#d63851] py-1.5 px-3 rounded-lg hover:bg-pink-50 transition-colors"
                  >
                    Chi tiết & Gán frame <ArrowRightOutlined />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Create / Edit */}
      <Modal
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={handleSubmit}
        confirmLoading={saveMutation.isPending}
        okText={editing ? 'Cập nhật' : 'Tạo mới'}
        cancelText="Hủy"
        okButtonProps={{ className: 'bg-[#e94560] hover:bg-[#d63851] text-white font-bold' }}
        title={
          <div className="flex items-center gap-2">
            <TagsOutlined className="text-[#e94560]" />
            <span>{editing ? 'Cập nhật Type Style' : 'Thêm Type Style mới'}</span>
          </div>
        }
      >
        <div className="space-y-4 my-4">
          <div>
            <label className="text-xs font-bold text-gray-700 block mb-1">Tên Type Style *</label>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="VD: Vintage, Hàn Quốc, Y2K..."
              className="rounded-lg py-2"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-gray-700 block mb-1">Mô tả</label>
            <Input.TextArea
              rows={3}
              value={form.description ?? ''}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Mô tả phong cách thiết kế..."
              className="rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Thứ tự ưu tiên</label>
              <Input
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) || 0 })}
                className="rounded-lg py-2"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-gray-700 block mb-1">Trạng thái</label>
              <div className="flex items-center gap-2 h-[38px]">
                <Switch
                  checked={form.is_active}
                  onChange={(checked) => setForm({ ...form, is_active: checked })}
                />
                <span className="text-xs text-gray-600 font-medium">
                  {form.is_active ? 'Kích hoạt' : 'Tạm ẩn'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
