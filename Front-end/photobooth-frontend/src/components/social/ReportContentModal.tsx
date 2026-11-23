import { useState } from 'react';
import { Input, message, Modal, Select } from 'antd';
import { socialApi, type ContentReportReason, type ReportTargetType } from '../../api/social.api';

const reasons: Array<{ value: ContentReportReason; label: string }> = [
  { value: 'spam', label: 'Spam hoặc quảng cáo' },
  { value: 'profanity', label: 'Tục tĩu hoặc xúc phạm' },
  { value: 'abuse', label: 'Nội dung không phù hợp' },
  { value: 'harassment', label: 'Quấy rối hoặc bắt nạt' },
  { value: 'other', label: 'Lý do khác' },
];

export function ReportContentModal({
  open,
  targetType,
  targetId,
  onClose,
}: {
  open: boolean;
  targetType: ReportTargetType;
  targetId: string;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<ContentReportReason>('spam');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    try {
      setSubmitting(true);
      const result = await socialApi.reportContent({
        target_type: targetType,
        target_id: targetId,
        reason,
        details: details.trim() || undefined,
      });
      message.success(result.message);
      setDetails('');
      onClose();
    } catch (error: any) {
      const errorMessage = error?.response?.data?.message;
      message.error(Array.isArray(errorMessage) ? errorMessage.join(', ') : errorMessage || 'Không thể gửi báo cáo');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={`Báo cáo ${targetType === 'post' ? 'bài viết' : 'bình luận'}`}
      open={open}
      onCancel={onClose}
      onOk={submit}
      okText="Gửi báo cáo"
      cancelText="Hủy"
      confirmLoading={submitting}
      destroyOnHidden
    >
      <p className="mb-3 text-sm text-gray-500">
        Báo cáo sẽ được gửi đến admin để xem xét. Nội dung không bị gỡ tự động chỉ vì có báo cáo.
      </p>
      <Select
        className="mb-3 w-full"
        value={reason}
        options={reasons}
        onChange={setReason}
        aria-label="Lý do báo cáo"
      />
      <Input.TextArea
        value={details}
        onChange={(event) => setDetails(event.target.value)}
        maxLength={500}
        showCount
        rows={3}
        placeholder="Mô tả thêm nếu cần (không bắt buộc)"
      />
    </Modal>
  );
}
