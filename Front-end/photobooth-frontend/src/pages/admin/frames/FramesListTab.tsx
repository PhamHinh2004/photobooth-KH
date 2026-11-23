import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Input,
  Select,
  Switch,
  Tag,
  Pagination,
  Spin,
  Tooltip,
  Dropdown,
  message,
  Table,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  SearchOutlined,
  AppstoreOutlined,
  BarsOutlined,
  EyeOutlined,
  EditOutlined,
  CopyOutlined,
  DeleteOutlined,
  FormatPainterOutlined,
  FireOutlined,
  StarFilled,
  PictureOutlined,
  CheckCircleOutlined,
  MoreOutlined,
  ReloadOutlined,
  AimOutlined,
} from '@ant-design/icons';
import {
  framesAdminApi,
  type AdminFrameItem,
  type AdminFrameQueryParams,
} from '@/api/frames.admin.api';
import { typeStylesAdminApi } from '@/api/type-styles.admin.api';
import { FramePreviewModal } from './FramePreviewModal';
import { FrameQuickEditModal } from './FrameQuickEditModal';
import { FrameStatusConfirmModal } from './FrameStatusConfirmModal';
import { FrameDeleteConfirmModal } from './FrameDeleteConfirmModal';

const sessionBadgeMap: Record<string, { label: string; color: string }> = {
  single: { label: 'Solo', color: 'blue' },
  group: { label: 'Group', color: 'purple' },
  both: { label: 'Tất cả', color: 'green' },
};

export const FramesListTab: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Filters & Pagination State
  const [search, setSearch] = useState('');
  const [typeStyleId, setTypeStyleId] = useState<string | undefined>(undefined);
  const [sessionType, setSessionType] = useState<string | undefined>(undefined);
  const [requiredTier, setRequiredTier] = useState<'free' | 'plus' | 'pro' | undefined>(undefined);
  const [aspectRatio, setAspectRatio] = useState<string | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('sort_order');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  // View Mode: 'grid' | 'table'
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Modal State
  const [previewFrame, setPreviewFrame] = useState<AdminFrameItem | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editFrame, setEditFrame] = useState<AdminFrameItem | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  // Status Confirm Modal State (In-app)
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusTargetFrame, setStatusTargetFrame] = useState<AdminFrameItem | null>(null);
  const [statusTargetNext, setStatusTargetNext] = useState(false);

  // Delete Confirm Modal State (In-app)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTargetFrame, setDeleteTargetFrame] = useState<AdminFrameItem | null>(null);

  // Queries
  const { data: statsData, isLoading: isStatsLoading } = useQuery({
    queryKey: ['adminFrameStats'],
    queryFn: framesAdminApi.getStats,
  });

  const { data: typeStylesData } = useQuery({
    queryKey: ['adminTypeStyleStats'],
    queryFn: typeStylesAdminApi.getStats,
  });

  const queryParams: AdminFrameQueryParams = {
    search: search.trim() || undefined,
    typeStyleId: typeStyleId || undefined,
    sessionType: sessionType as any,
    requiredTier,
    aspectRatio: aspectRatio || undefined,
    isActive: statusFilter === 'all' ? undefined : statusFilter === 'active',
    sortBy: sortBy as any,
    sortOrder,
    page,
    limit: pageSize,
  };

  const { data: framesData, isLoading: isFramesLoading, refetch } = useQuery({
    queryKey: ['adminFrames', queryParams],
    queryFn: () => framesAdminApi.getFrames(queryParams),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['adminFrames'] });
    queryClient.invalidateQueries({ queryKey: ['adminFrameStats'] });
  };

  // Mutations
  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      framesAdminApi.updateFrame(id, { is_active }),
    onSuccess: () => {
      message.success('Đã cập nhật trạng thái frame');
      invalidate();
    },
    onError: () => message.error('Không thể cập nhật trạng thái'),
  });

  const handleToggleStatus = (frame: AdminFrameItem, nextStatus: boolean) => {
    setStatusTargetFrame(frame);
    setStatusTargetNext(nextStatus);
    setStatusModalOpen(true);
  };

  const handleConfirmToggleStatus = () => {
    if (!statusTargetFrame) return;
    toggleActiveMutation.mutate(
      { id: statusTargetFrame.id, is_active: statusTargetNext },
      {
        onSettled: () => {
          setStatusModalOpen(false);
          setStatusTargetFrame(null);
        },
      },
    );
  };

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => framesAdminApi.duplicateFrame(id),
    onSuccess: (data) => {
      message.success(`Đã nhân bản frame "${data.name}"`);
      invalidate();
    },
    onError: () => message.error('Không thể nhân bản frame'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => framesAdminApi.deleteFrame(id),
    onSuccess: () => {
      message.success('Đã xóa frame thành công');
      invalidate();
    },
    onError: () => message.error('Không thể xóa frame này'),
  });

  const handleConfirmDelete = (frame: AdminFrameItem) => {
    setDeleteTargetFrame(frame);
    setDeleteModalOpen(true);
  };

  const handleExecuteDelete = () => {
    if (!deleteTargetFrame) return;
    deleteMutation.mutate(deleteTargetFrame.id, {
      onSettled: () => {
        setDeleteModalOpen(false);
        setDeleteTargetFrame(null);
      },
    });
  };

  // Metric Cards
  const total = statsData?.totalFrames ?? 0;
  const active = statsData?.activeFrames ?? 0;
  const activePct = total > 0 ? Math.round((active / total) * 100) : 0;

  const metricCards = [
    {
      label: 'TỔNG SỐ FRAME',
      value: total,
      sub: `${active} frame đang kích hoạt (${activePct}%)`,
      icon: <PictureOutlined />,
      bg: 'bg-pink-50',
      soft: 'bg-pink-100',
      text: 'text-[#e94560]',
    },
    {
      label: 'ĐANG HOẠT ĐỘNG',
      value: active,
      sub: `${statsData?.inactiveFrames ?? 0} frame đang tạm ẩn`,
      icon: <CheckCircleOutlined />,
      bg: 'bg-emerald-50',
      soft: 'bg-emerald-100',
      text: 'text-emerald-600',
    },
    {
      label: 'TỔNG LƯỢT SỬ DỤNG',
      value: statsData?.totalUsage ?? 0,
      sub: 'Lượt khách đã chọn chụp',
      icon: <FireOutlined />,
      bg: 'bg-amber-50',
      soft: 'bg-amber-100',
      text: 'text-amber-600',
    },
    {
      label: 'ĐÁNH GIÁ TRUNG BÌNH',
      value: statsData?.avgRating ?? 0,
      sub: 'Dựa trên đánh giá của khách hàng',
      icon: <StarFilled />,
      bg: 'bg-indigo-50',
      soft: 'bg-indigo-100',
      text: 'text-indigo-600',
      isRating: true,
    },
  ];

  // Table Columns Definition
  const tableColumns: ColumnsType<AdminFrameItem> = [
    {
      title: 'Khung ảnh',
      key: 'thumbnail',
      width: 80,
      render: (_, record) => (
        <div
          onClick={() => {
            setPreviewFrame(record);
            setPreviewOpen(true);
          }}
          className="w-12 h-14 bg-slate-900 rounded-lg p-1 flex items-center justify-center cursor-pointer hover:ring-2 hover:ring-[#e94560] transition-all"
        >
          <img
            src={record.thumbnail_url || record.image_url}
            alt={record.name}
            className="w-full h-full object-contain"
          />
        </div>
      ),
    },
    {
      title: 'Tên Frame & Tỷ lệ',
      key: 'name',
      render: (_, record) => (
        <div>
          <div className="font-bold text-gray-900 text-sm hover:text-[#e94560] cursor-pointer"
            onClick={() => {
              setPreviewFrame(record);
              setPreviewOpen(true);
            }}
          >
            {record.name}
          </div>
          <div className="text-xs text-gray-400 font-mono mt-0.5">
            {record.width} × {record.height} px · {record.aspect_ratio || 'Tùy chỉnh'}
          </div>
        </div>
      ),
    },
    {
      title: 'Type Style',
      key: 'type_style',
      render: (_, record) =>
        record.type_style ? (
          <Tag color="purple" className="font-semibold rounded-md">
            {record.type_style.name}
          </Tag>
        ) : (
          <Tag color="default" className="text-gray-400 rounded-md">Chưa phân loại</Tag>
        ),
    },
    {
      title: 'Hạng gói',
      key: 'required_tier',
      width: 100,
      render: (_, record) => {
        const tier = record.required_tier || 'free';
        if (tier === 'pro') return <Tag color="gold" className="font-bold">PRO VIP</Tag>;
        if (tier === 'plus') return <Tag color="magenta" className="font-bold">PLUS</Tag>;
        return <Tag color="default">Free</Tag>;
      },
    },
    {
      title: 'Phiên chụp',
      key: 'session_type',
      width: 100,
      render: (_, record) => {
        const info = sessionBadgeMap[record.session_type_supported] || sessionBadgeMap.both;
        return <Tag color={info.color} className="font-semibold rounded-md">{info.label}</Tag>;
      },
    },
    {
      title: 'Số Slots',
      key: 'slots',
      width: 90,
      render: (_, record) => (
        <span className="font-bold text-gray-700">
          {record.layout_config?.slots?.length || 0} slots
        </span>
      ),
    },
    {
      title: 'Thứ tự',
      key: 'sort_order',
      width: 80,
      render: (_, record) => (
        <span className="font-mono text-xs font-bold text-gray-600 bg-gray-100 px-2 py-0.5 rounded">
          #{record.sort_order ?? 0}
        </span>
      ),
    },
    {
      title: 'Lượt dùng & Sao',
      key: 'stats',
      width: 140,
      render: (_, record) => (
        <div className="text-xs space-y-0.5">
          <div className="text-gray-700 font-bold flex items-center gap-1">
            <FireOutlined className="text-[#e94560]" /> {record.usage_count.toLocaleString()}
          </div>
          <div className="text-amber-600 font-semibold flex items-center gap-1">
            <StarFilled className="text-amber-400" /> {Number(record.rating || 0).toFixed(1)}{' '}
            <span className="text-gray-400 font-normal">({record.rating_count})</span>
          </div>
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'is_active',
      width: 110,
      render: (_, record) => (
        <Switch
          size="small"
          checked={record.is_active}
          onChange={(checked) => handleToggleStatus(record, checked)}
        />
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 120,
      render: (_, record) => (
        <div className="flex items-center gap-1">
          <Tooltip title="Xem trước & Slots">
            <button
              onClick={() => {
                setPreviewFrame(record);
                setPreviewOpen(true);
              }}
              className="p-1.5 text-gray-500 hover:text-[#e94560] hover:bg-pink-50 rounded-lg transition-colors text-xs"
            >
              <EyeOutlined />
            </button>
          </Tooltip>
          <Tooltip title="Chỉnh vị trí lỗ (Slot Layout)">
            <button
              onClick={() => navigate(`/admin/frame-import?id=${record.id}`)}
              className="p-1.5 text-gray-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors text-xs"
            >
              <AimOutlined />
            </button>
          </Tooltip>
          <Tooltip title="Sửa thông tin">
            <button
              onClick={() => {
                setEditFrame(record);
                setEditOpen(true);
              }}
              className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors text-xs"
            >
              <EditOutlined />
            </button>
          </Tooltip>
          <Tooltip title="Nhân bản">
            <button
              onClick={() => duplicateMutation.mutate(record.id)}
              className="p-1.5 text-gray-500 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors text-xs"
            >
              <CopyOutlined />
            </button>
          </Tooltip>
          <Tooltip title="Xóa">
            <button
              onClick={() => handleConfirmDelete(record)}
              className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors text-xs"
            >
              <DeleteOutlined />
            </button>
          </Tooltip>
        </div>
      ),
    },
  ];

  return (
    <div>
      {/* 1. Header Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {metricCards.map((c) => (
          <div
            key={c.label}
            className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative overflow-hidden group hover:shadow-md transition-all duration-300"
          >
            <div
              className={`absolute -right-6 -top-6 w-24 h-24 ${c.bg} rounded-full group-hover:scale-150 transition-transform duration-500 ease-out z-0`}
            />
            <div className="relative z-10">
              <div className="flex justify-between items-center mb-3">
                <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">{c.label}</span>
                <div className={`w-8 h-8 rounded-full ${c.soft} flex items-center justify-center ${c.text}`}>
                  {c.icon}
                </div>
              </div>
              <div className="text-2xl font-black text-gray-800">
                {isStatsLoading ? (
                  <Spin size="small" />
                ) : c.isRating ? (
                  <div className="flex items-center gap-1.5">
                    <span>{c.value}</span>
                    <StarFilled className="text-amber-400 text-lg" />
                  </div>
                ) : (
                  (c.value ?? 0).toLocaleString()
                )}
              </div>
              <div className="text-xs text-gray-500 mt-2 font-medium">{c.sub}</div>
            </div>
          </div>
        ))}
      </div>

      {/* 2. Controls & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 mb-6 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Input
              prefix={<SearchOutlined className="text-gray-400 mr-1" />}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo tên frame..."
              allowClear
              className="rounded-xl py-2 text-xs"
            />
          </div>

          {/* Quick Action Buttons */}
          <div className="flex items-center gap-2 self-end lg:self-auto">
            {/* View Mode Toggle */}
            <div className="flex items-center bg-gray-100 p-1 rounded-xl">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'grid' ? 'bg-white text-[#e94560] shadow-sm' : 'text-gray-500 hover:text-gray-900'
                }`}
                title="Dạng thẻ (Grid)"
              >
                <AppstoreOutlined className="text-base" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'table' ? 'bg-white text-[#e94560] shadow-sm' : 'text-gray-500 hover:text-gray-900'
                }`}
                title="Dạng bảng (Table)"
              >
                <BarsOutlined className="text-base" />
              </button>
            </div>

            <button
              onClick={() => refetch()}
              className="p-2 text-gray-500 hover:text-gray-800 bg-gray-100 hover:bg-gray-200 rounded-xl text-xs transition-all"
              title="Làm mới danh sách"
            >
              <ReloadOutlined />
            </button>
          </div>
        </div>

        {/* Filter Dropdowns row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-gray-100 text-xs">
          {/* Type Style */}
          <Select
            allowClear
            placeholder="Phong cách (Style)"
            value={typeStyleId}
            onChange={(val) => {
              setTypeStyleId(val);
              setPage(1);
            }}
            options={[
              { label: 'Tất cả Style', value: '' },
              { label: '⚠️ Chưa phân loại', value: 'unassigned' },
              ...(typeStylesData?.items ?? []).map((ts) => ({
                label: `${ts.name} (${ts.frame_count})`,
                value: ts.id,
              })),
            ]}
            className="w-full text-xs"
          />

          {/* Session Type */}
          <Select
            allowClear
            placeholder="Phiên chụp"
            value={sessionType}
            onChange={(val) => {
              setSessionType(val);
              setPage(1);
            }}
            options={[
              { label: 'Tất cả phiên', value: '' },
              { label: 'Cá nhân (Solo)', value: 'single' },
              { label: 'Nhóm (Group)', value: 'group' },
              { label: 'Hỗ trợ cả hai', value: 'both' },
            ]}
            className="w-full text-xs"
          />

          {/* Required Tier */}
          <Select
            allowClear
            placeholder="Hạng gói"
            value={requiredTier}
            onChange={(val) => {
              setRequiredTier(val);
              setPage(1);
            }}
            options={[
              { label: 'Tất cả hạng', value: undefined },
              { label: 'Miễn phí (Free)', value: 'free' },
              { label: 'KH Plus', value: 'plus' },
              { label: 'KH Pro VIP', value: 'pro' },
            ]}
            className="w-full text-xs"
          />

          {/* Aspect Ratio */}
          <Select
            allowClear
            placeholder="Tỷ lệ layout"
            value={aspectRatio}
            onChange={(val) => {
              setAspectRatio(val);
              setPage(1);
            }}
            options={[
              { label: 'Tất cả tỷ lệ', value: '' },
              { label: 'Dải dọc 1x4', value: '1x4' },
              { label: 'Lưới 2x2', value: '2x2' },
              { label: 'Lưới 2x3', value: '2x3' },
              { label: 'Lưới 3x2', value: '3x2' },
              { label: 'Lưới 4x2', value: '4x2' },
              { label: 'Nhóm 5_3_2', value: '5_3_2' },
              { label: 'Nhóm 7_4_3', value: '7_4_3' },
            ]}
            className="w-full text-xs"
          />

          {/* Status */}
          <Select
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            options={[
              { label: 'Tất cả trạng thái', value: 'all' },
              { label: '🟢 Đang hoạt động', value: 'active' },
              { label: '⚪ Đang tạm ẩn', value: 'inactive' },
            ]}
            className="w-full text-xs"
          />

          {/* Sort By */}
          <Select
            value={`${sortBy}_${sortOrder}`}
            onChange={(val) => {
              const [field, order] = val.split('_');
              setSortBy(field);
              setSortOrder(order as any);
              setPage(1);
            }}
            options={[
              { label: 'Thứ tự ưu tiên', value: 'sort_order_ASC' },
              { label: 'Lượt dùng nhiều nhất', value: 'usage_count_DESC' },
              { label: 'Đánh giá cao nhất', value: 'rating_DESC' },
              { label: 'Mới tạo gần nhất', value: 'created_at_DESC' },
              { label: 'Theo tên (A-Z)', value: 'name_ASC' },
            ]}
            className="w-full text-xs"
          />
        </div>
      </div>

      {/* 3. Main Frame Display */}
      {isFramesLoading ? (
        <div className="p-16 text-center bg-white rounded-2xl border border-gray-100">
          <Spin size="large" />
          <p className="text-xs text-gray-400 mt-3 font-medium">Đang tải kho Frame...</p>
        </div>
      ) : framesData?.items.length === 0 ? (
        <div className="bg-white rounded-2xl p-16 text-center border border-dashed border-gray-200">
          <PictureOutlined className="text-5xl text-gray-300 mb-3" />
          <h3 className="text-base font-bold text-gray-700">Không tìm thấy Frame nào</h3>
          <p className="text-xs text-gray-400 max-w-sm mx-auto mb-4">
            Thử thay đổi từ khóa tìm kiếm hoặc điều chỉnh lại các bộ lọc phía trên.
          </p>
          <button
            onClick={() => {
              setSearch('');
              setTypeStyleId(undefined);
              setSessionType(undefined);
              setRequiredTier(undefined);
              setAspectRatio(undefined);
              setStatusFilter('all');
            }}
            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      ) : viewMode === 'table' ? (
        /* Table View */
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <Table
            columns={tableColumns}
            dataSource={framesData?.items}
            rowKey="id"
            pagination={false}
            size="middle"
          />
        </div>
      ) : (
        /* Grid View (Modern Cards) */
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {framesData?.items.map((frame) => {
            const slotsCount = frame.layout_config?.slots?.length || 0;
            const sessionInfo = sessionBadgeMap[frame.session_type_supported] || sessionBadgeMap.both;

            return (
              <div
                key={frame.id}
                className="bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between group hover:-translate-y-1"
              >
                <div>
                  {/* Mockup Image Container */}
                  <div className="relative bg-slate-900/95 p-3 flex items-center justify-center h-64 overflow-hidden border-b border-slate-800">
                    {/* Top Badges */}
                    <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 bg-slate-800/80 backdrop-blur text-slate-300 rounded-md border border-slate-700">
                        #{frame.sort_order ?? 0}
                      </span>
                      {frame.aspect_ratio && (
                        <span className="text-[10px] font-bold px-2 py-0.5 bg-[#e94560]/80 backdrop-blur text-white rounded-md">
                          {frame.aspect_ratio}
                        </span>
                      )}
                      {frame.required_tier && frame.required_tier !== 'free' && (
                        <span
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                            frame.required_tier === 'pro'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-fuchsia-600 text-white'
                          }`}
                        >
                          {frame.required_tier}
                        </span>
                      )}
                    </div>

                    <div className="absolute top-2.5 right-2.5 z-10">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full backdrop-blur ${
                          frame.is_active
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-red-500/20 text-red-400 border border-red-500/30'
                        }`}
                      >
                        {frame.is_active ? 'Active' : 'Ẩn'}
                      </span>
                    </div>

                    {/* Frame Mockup Image */}
                    <img
                      src={frame.thumbnail_url || frame.image_url}
                      alt={frame.name}
                      className="max-h-full max-w-full object-contain drop-shadow-xl group-hover:scale-105 transition-transform duration-500"
                    />

                    {/* Hover Quick Overlay Buttons */}
                    <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 backdrop-blur-[2px] flex items-center justify-center gap-2 p-4 z-20">
                      <button
                        onClick={() => {
                          setPreviewFrame(frame);
                          setPreviewOpen(true);
                        }}
                        className="px-3 py-2 bg-white text-gray-900 rounded-xl text-xs font-bold shadow-lg hover:bg-gray-100 transition-all flex items-center gap-1.5 hover:scale-105"
                      >
                        <EyeOutlined className="text-[#e94560]" /> Xem Slots
                      </button>
                      <button
                        onClick={() => navigate(`/admin/frame-import?id=${frame.id}`)}
                        className="p-2 bg-amber-500 text-white rounded-xl text-xs font-bold shadow-lg hover:bg-amber-600 transition-all hover:scale-105"
                        title="Chỉnh vị trí lỗ (Layout Config)"
                      >
                        <AimOutlined />
                      </button>
                      <button
                        onClick={() => navigate('/admin/frame-editor')}
                        className="p-2 bg-[#e94560] text-white rounded-xl text-xs font-bold shadow-lg hover:bg-[#d63851] transition-all hover:scale-105"
                        title="Thiết kế Canvas"
                      >
                        <FormatPainterOutlined />
                      </button>
                    </div>

                    {/* Bottom overlay info */}
                    <div className="absolute bottom-2 left-2 right-2 flex justify-between items-center text-[10px] text-slate-400 z-10 pointer-events-none">
                      <span className="bg-slate-800/80 backdrop-blur px-2 py-0.5 rounded text-slate-300">
                        {slotsCount} ô slot ảnh
                      </span>
                      <span className="bg-slate-800/80 backdrop-blur px-2 py-0.5 rounded text-slate-300 font-mono">
                        {frame.width}×{frame.height}
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-4">
                    <div className="flex justify-between items-start gap-2 mb-1.5">
                      <h4
                        onClick={() => {
                          setPreviewFrame(frame);
                          setPreviewOpen(true);
                        }}
                        className="font-bold text-gray-900 text-sm hover:text-[#e94560] transition-colors cursor-pointer line-clamp-1 m-0 flex-1"
                        title={frame.name}
                      >
                        {frame.name}
                      </h4>
                      <Dropdown
                        menu={{
                          items: [
                            {
                              key: 'preview',
                              label: 'Xem trước chi tiết',
                              icon: <EyeOutlined />,
                              onClick: () => {
                                setPreviewFrame(frame);
                                setPreviewOpen(true);
                              },
                            },
                            {
                              key: 'edit',
                              label: 'Sửa thông tin nhanh',
                              icon: <EditOutlined />,
                              onClick: () => {
                                setEditFrame(frame);
                                setEditOpen(true);
                              },
                            },
                            {
                              key: 'layout',
                              label: 'Chỉnh vị trí lỗ (Layout Config)',
                              icon: <AimOutlined className="text-amber-500" />,
                              onClick: () => navigate(`/admin/frame-import?id=${frame.id}`),
                            },
                            {
                              key: 'canvas',
                              label: 'Mở Canvas Editor',
                              icon: <FormatPainterOutlined />,
                              onClick: () => navigate('/admin/frame-editor'),
                            },
                            {
                              key: 'duplicate',
                              label: 'Nhân bản frame này',
                              icon: <CopyOutlined />,
                              onClick: () => duplicateMutation.mutate(frame.id),
                            },
                            { type: 'divider' },
                            {
                              key: 'delete',
                              label: 'Xóa frame',
                              icon: <DeleteOutlined />,
                              danger: true,
                              onClick: () => handleConfirmDelete(frame),
                            },
                          ],
                        }}
                        trigger={['click']}
                      >
                        <button className="text-gray-400 hover:text-gray-700 p-1 rounded-md hover:bg-gray-100 text-xs">
                          <MoreOutlined />
                        </button>
                      </Dropdown>
                    </div>

                    {/* Badges row */}
                    <div className="flex flex-wrap items-center gap-1.5 mb-3">
                      {frame.type_style ? (
                        <Tag color="purple" className="text-[11px] font-semibold rounded m-0">
                          {frame.type_style.name}
                        </Tag>
                      ) : (
                        <Tag color="default" className="text-[11px] text-gray-400 rounded m-0">
                          Chưa phân loại
                        </Tag>
                      )}
                      <Tag color={sessionInfo.color} className="text-[11px] font-semibold rounded m-0">
                        {sessionInfo.label}
                      </Tag>
                    </div>

                    {/* Stats summary */}
                    <div className="flex justify-between items-center text-xs py-2 px-2.5 bg-gray-50 rounded-xl border border-gray-100">
                      <div className="flex items-center gap-1 text-gray-700 font-bold">
                        <FireOutlined className="text-[#e94560]" />
                        <span>{frame.usage_count.toLocaleString()}</span>
                        <span className="text-[10px] text-gray-400 font-normal">lượt</span>
                      </div>
                      <div className="flex items-center gap-1 text-amber-600 font-bold">
                        <StarFilled className="text-amber-400" />
                        <span>{Number(frame.rating || 0).toFixed(1)}</span>
                        <span className="text-[10px] text-gray-400 font-normal">({frame.rating_count})</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="p-3 bg-gray-50/50 border-t border-gray-100 flex justify-between items-center text-xs">
                  <div className="flex items-center gap-2">
                    <Switch
                      size="small"
                      checked={frame.is_active}
                      onChange={(checked) => handleToggleStatus(frame, checked)}
                    />
                    <span className="text-[11px] text-gray-500 font-medium">
                      {frame.is_active ? 'Kích hoạt' : 'Tắt'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setEditFrame(frame);
                        setEditOpen(true);
                      }}
                      className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                      title="Sửa thông tin"
                    >
                      <EditOutlined />
                    </button>
                    <button
                      onClick={() => handleConfirmDelete(frame)}
                      className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Xóa"
                    >
                      <DeleteOutlined />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Pagination */}
      {framesData && framesData.total > 0 && (
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mt-8 bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
          <div className="text-xs text-gray-500 font-medium">
            Hiển thị <span className="font-bold text-gray-800">{(page - 1) * pageSize + 1}</span> -{' '}
            <span className="font-bold text-gray-800">
              {Math.min(page * pageSize, framesData.total)}
            </span>{' '}
            trong tổng số <span className="font-bold text-gray-800">{framesData.total}</span> frame
          </div>

          <Pagination
            current={page}
            pageSize={pageSize}
            total={framesData.total}
            pageSizeOptions={[12, 24, 48]}
            showSizeChanger
            onChange={(newPage, newPageSize) => {
              setPage(newPage);
              setPageSize(newPageSize);
            }}
            className="text-xs"
          />
        </div>
      )}

      {/* 5. Modals */}
      <FramePreviewModal
        frame={previewFrame}
        open={previewOpen}
        onClose={() => {
          setPreviewOpen(false);
          setPreviewFrame(null);
        }}
        onEdit={(f) => {
          setEditFrame(f);
          setEditOpen(true);
        }}
      />

      <FrameQuickEditModal
        frame={editFrame}
        open={editOpen}
        typeStyles={typeStylesData?.items ?? []}
        onClose={() => {
          setEditOpen(false);
          setEditFrame(null);
        }}
        onSuccess={() => invalidate()}
      />

      {/* In-app Status Change Risk Confirmation Modal */}
      <FrameStatusConfirmModal
        open={statusModalOpen}
        frame={statusTargetFrame}
        nextStatus={statusTargetNext}
        isLoading={toggleActiveMutation.isPending}
        onConfirm={handleConfirmToggleStatus}
        onCancel={() => {
          setStatusModalOpen(false);
          setStatusTargetFrame(null);
        }}
      />

      {/* In-app Delete Confirmation Modal */}
      <FrameDeleteConfirmModal
        open={deleteModalOpen}
        frame={deleteTargetFrame}
        isLoading={deleteMutation.isPending}
        onConfirm={handleExecuteDelete}
        onCancel={() => {
          setDeleteModalOpen(false);
          setDeleteTargetFrame(null);
        }}
      />
    </div>
  );
};
