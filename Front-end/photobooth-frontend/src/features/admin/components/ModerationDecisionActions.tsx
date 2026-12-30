import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Input, message, Modal } from 'antd';
import { reviewsAdminApi } from '@/features/admin/api/reviews.admin.api';

export function ModerationDecisionActions({
  targetType,
  targetId,
  canApprove,
  canReject = true,
  rejectLabel = 'Xác nhận vi phạm – ẩn nội dung',
  approveLabel = 'Không vi phạm – giữ hiển thị',
}: {
  targetType: 'post' | 'comment';
  targetId: string;
  canApprove: boolean;
  canReject?: boolean;
  rejectLabel?: string;
  approveLabel?: string;
}) {
  const queryClient = useQueryClient();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const mutation = useMutation({
    mutationFn: ({ decision, note }: { decision: 'approved' | 'rejected'; note?: string }) =>
      reviewsAdminApi.reviewContent(targetType, targetId, decision, note),
    onSuccess: (result) => {
      message.success(result.message);
      setRejectOpen(false);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['adminModerationQueue'] });
      void queryClient.invalidateQueries({ queryKey: ['adminReviews'] });
      void queryClient.invalidateQueries({ queryKey: ['adminReviewsMetrics'] });
      void queryClient.invalidateQueries({ queryKey: ['adminTrendingPosts'] });
      void queryClient.invalidateQueries({ queryKey: ['adminTrendingPostAnalytics'] });
      void queryClient.invalidateQueries({ queryKey: ['adminModerationPostComments'] });
      void queryClient.invalidateQueries({ queryKey: ['adminPostEvidence'] });
    },
    onError: () => message.error('Không thể cập nhật quyết định kiểm duyệt'),
  });

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {canApprove && (
          <Button
            type="primary"
            size="small"
            loading={mutation.isPending}
            onClick={() => mutation.mutate({ decision: 'approved' })}
          >
            {approveLabel}
          </Button>
        )}
        {canReject && (
          <Button danger size="small" loading={mutation.isPending} onClick={() => setRejectOpen(true)}>
            {rejectLabel}
          </Button>
        )}
      </div>
      <Modal
        title={`Lý do ${targetType === 'comment' ? 'ẩn bình luận' : 'ẩn bài viết'}`}
        open={rejectOpen}
        onCancel={() => setRejectOpen(false)}
        onOk={() => mutation.mutate({ decision: 'rejected', note: reason.trim() })}
        okText={`Xác nhận vi phạm và ẩn ${targetType === 'comment' ? 'bình luận' : 'bài viết'}`}
        cancelText="Quay lại"
        okButtonProps={{ danger: true, disabled: !reason.trim() }}
        confirmLoading={mutation.isPending}
        destroyOnHidden
      >
        <Input.TextArea
          autoFocus
          maxLength={500}
          showCount
          rows={4}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Ghi lý do để lưu lại lịch sử xử lý"
        />
      </Modal>
    </>
  );
}
