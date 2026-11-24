import React, { useEffect } from 'react';
import { Modal, Form, Input, Select, InputNumber, Switch, message } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { framesAdminApi, type AdminFrameItem, type UpdateFramePayload } from '@/api/frames.admin.api';
import type { TypeStyle } from '@/api/type-styles.admin.api';

interface FrameQuickEditModalProps {
  frame: AdminFrameItem | null;
  open: boolean;
  typeStyles: TypeStyle[];
  onClose: () => void;
  onSuccess: () => void;
}

const aspectRatioOptions = [
  { label: 'Dải 1x4 (Strip dọc)', value: '1x4' },
  { label: 'Lưới 2x2 (Grid 4 ảnh)', value: '2x2' },
  { label: 'Lưới 2x3', value: '2x3' },
  { label: 'Lưới 3x2', value: '3x2' },
  { label: 'Lưới 4x2', value: '4x2' },
  { label: 'Lưới 2x4', value: '2x4' },
  { label: 'Nhóm 5_3_2', value: '5_3_2' },
  { label: 'Nhóm 5_2_3', value: '5_2_3' },
  { label: 'Nhóm 7_4_3', value: '7_4_3' },
];

export const FrameQuickEditModal: React.FC<FrameQuickEditModalProps> = ({
  frame,
  open,
  typeStyles,
  onClose,
  onSuccess,
}) => {
  const [form] = Form.useForm();

  useEffect(() => {
    if (frame && open) {
      form.resetFields();
      form.setFieldsValue({
        name: frame.name,
        type_style_id: frame.type_style_id || undefined,
        session_type_supported: frame.session_type_supported || 'both',
        required_tier: frame.required_tier || 'free',
        aspect_ratio: frame.aspect_ratio || undefined,
        sort_order: frame.sort_order ?? 0,
        is_active: Boolean(frame.is_active),
        is_booking_only: Boolean(frame.is_booking_only),
      });
    }
  }, [frame, open, form]);

  const updateMutation = useMutation({
    mutationFn: (values: UpdateFramePayload) => {
      if (!frame) throw new Error('Không có frame được chọn');
      return framesAdminApi.updateFrame(frame.id, values);
    },
    onSuccess: () => {
      message.success('Cập nhật thông tin frame thành công!');
      onSuccess();
      onClose();
    },
    onError: (err: any) => {
      message.error(err?.response?.data?.message || 'Có lỗi xảy ra khi cập nhật frame');
    },
  });

  const handleFinish = (values: any) => {
    updateMutation.mutate({
      name: values.name.trim(),
      type_style_id: values.type_style_id || null,
      session_type_supported: values.session_type_supported,
      required_tier: values.required_tier || 'free',
      aspect_ratio: values.aspect_ratio,
      sort_order: Number(values.sort_order) || 0,
      is_active: Boolean(values.is_active),
      is_booking_only: Boolean(values.is_booking_only),
    });
  };

  if (!frame) return null;

  return (
    <Modal
      open={open}
      destroyOnClose
      onCancel={onClose}
      onOk={() => form.submit()}
      okText="Lưu thay đổi"
      cancelText="Hủy"
      confirmLoading={updateMutation.isPending}
      okButtonProps={{ className: 'bg-[#e94560] hover:bg-[#d63851] text-white font-bold' }}
      title={
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-pink-50 flex items-center justify-center text-[#e94560]">
            <EditOutlined />
          </div>
          <div>
            <h3 className="text-base font-bold text-gray-900 m-0">Chỉnh Sửa Thông Tin Frame</h3>
            <p className="text-xs text-gray-400 m-0">Thay đổi tên, phân loại style và chế độ hiển thị</p>
          </div>
        </div>
      }
    >
      <div className="flex items-center gap-4 p-3 bg-gray-50 rounded-xl mb-4 border border-gray-100">
        <img
          src={frame.thumbnail_url || frame.image_url}
          alt={frame.name}
          className="w-14 h-14 object-contain bg-slate-900 rounded-lg p-1"
        />
        <div className="text-xs text-gray-500">
          <div className="font-bold text-gray-800 text-sm">{frame.name}</div>
          <div>Kích thước: {frame.width} × {frame.height} px · {frame.layout_config?.slots?.length || 0} slots</div>
        </div>
      </div>

      <Form
        form={form}
        layout="vertical"
        onFinish={handleFinish}
      >
        <Form.Item
          name="name"
          label={<span className="text-xs font-bold text-gray-700">Tên Frame</span>}
          rules={[{ required: true, message: 'Vui lòng nhập tên frame' }]}
        >
          <Input placeholder="Nhập tên frame..." className="rounded-lg py-2" />
        </Form.Item>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Form.Item
            name="type_style_id"
            label={<span className="text-xs font-bold text-gray-700">Type Style (Phong cách)</span>}
          >
            <Select
              allowClear
              placeholder="Chọn style..."
              className="w-full"
              options={[
                { label: 'Chưa phân loại', value: '' },
                ...typeStyles.map((ts) => ({
                  label: ts.name,
                  value: ts.id,
                })),
              ]}
            />
          </Form.Item>

          <Form.Item
            name="aspect_ratio"
            label={<span className="text-xs font-bold text-gray-700">Tỷ lệ (Aspect Ratio)</span>}
          >
            <Select
              allowClear
              placeholder="Chọn tỷ lệ..."
              options={aspectRatioOptions}
            />
          </Form.Item>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Form.Item
            name="session_type_supported"
            label={<span className="text-xs font-bold text-gray-700">Phiên chụp hỗ trợ</span>}
          >
            <Select
              options={[
                { label: 'Cả hai (Solo & Nhóm)', value: 'both' },
                { label: 'Chỉ chụp cá nhân (Solo)', value: 'single' },
                { label: 'Chỉ chụp nhóm (Group)', value: 'group' },
              ]}
            />
          </Form.Item>

          <Form.Item
            name="sort_order"
            label={<span className="text-xs font-bold text-gray-700">Thứ tự ưu tiên (Nhỏ đứng trước)</span>}
          >
            <InputNumber min={0} max={99999} className="w-full" />
          </Form.Item>
        </div>

        <Form.Item
          name="required_tier"
          label={<span className="text-xs font-bold text-gray-700">Hạng thành viên yêu cầu (Gói thuê bao)</span>}
        >
          <Select
            options={[
              { label: 'Miễn phí (Free - Tất cả khách)', value: 'free' },
              { label: 'KH Plus (Cần gói Plus hoặc Pro)', value: 'plus' },
              { label: 'KH Pro VIP (Chỉ dành cho gói Pro)', value: 'pro' },
            ]}
          />
        </Form.Item>

        <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-100 mt-2">
          <div>
            <div className="text-xs font-bold text-gray-800">Trạng thái hoạt động</div>
            <div className="text-xs text-gray-500 mt-0.5">
              Bật để khách hàng tại booth và website có thể chọn frame này.
            </div>
          </div>
          <Form.Item name="is_active" valuePropName="checked" noStyle>
            <Switch checkedChildren="Kích hoạt" unCheckedChildren="Tắt" />
          </Form.Item>
        </div>

        <div className="flex items-center justify-between p-3.5 bg-purple-50/70 rounded-xl border border-purple-100 mt-2.5">
          <div>
            <div className="text-xs font-bold text-purple-900">Frame thiết kế riêng cho Booking</div>
            <div className="text-xs text-purple-700/80 mt-0.5">
              Ẩn khỏi kho chụp công cộng của khách, chỉ dùng khi Admin gắn vào đơn đặt lịch.
            </div>
          </div>
          <Form.Item name="is_booking_only" valuePropName="checked" noStyle>
            <Switch checkedChildren="Riêng Booking" unCheckedChildren="Công cộng" />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  );
};
