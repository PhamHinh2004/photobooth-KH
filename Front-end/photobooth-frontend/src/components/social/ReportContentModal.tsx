import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input, message, Modal, Select } from 'antd';
import { socialApi, type ContentReportReason, type ReportTargetType } from '../../api/social.api';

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
  const { t } = useTranslation();
  const [reason, setReason] = useState<ContentReportReason>('spam');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reasons: Array<{ value: ContentReportReason; label: string }> = [
    { value: 'spam', label: t('socialFull.reportReasonSpam') },
    { value: 'profanity', label: t('socialFull.reportReasonProfanity') },
    { value: 'abuse', label: t('socialFull.reportReasonAbuse') },
    { value: 'harassment', label: t('socialFull.reportReasonHarassment') },
    { value: 'other', label: t('socialFull.reportReasonOther') },
  ];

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
      message.error(Array.isArray(errorMessage) ? errorMessage.join(', ') : errorMessage || t('socialFull.reportFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={t('socialFull.reportModalTitle', {
        target: targetType === 'post' ? t('socialFull.reportTargetPost') : t('socialFull.reportTargetComment'),
      })}
      open={open}
      onCancel={onClose}
      onOk={submit}
      okText={t('socialFull.reportSubmitBtn')}
      cancelText={t('socialFull.cancel')}
      confirmLoading={submitting}
      destroyOnHidden
    >
      <p className="mb-3 text-sm text-gray-500">
        {t('socialFull.reportNotice')}
      </p>
      <Select
        className="mb-3 w-full"
        value={reason}
        options={reasons}
        onChange={setReason}
        aria-label={t('socialFull.reportReasonAria')}
      />
      <Input.TextArea
        value={details}
        onChange={(event) => setDetails(event.target.value)}
        maxLength={500}
        showCount
        rows={3}
        placeholder={t('socialFull.reportDetailsPlaceholder')}
      />
    </Modal>
  );
}
