import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import PackageSelector from '@/features/capture-studio/components/step1/PackageSelector';
import GroupCaptureProgress from '../components/GroupCaptureProgress';
import { getGroupFrameLayouts } from '../groupFrameLayouts';
import { useGroupCaptureStore } from '../store/roomStore';

export default function GroupSizePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { draft, selectedLayoutId, setSelectedLayoutId, setSelectedFrameId } = useGroupCaptureStore();
  const layouts = getGroupFrameLayouts(draft.maxParticipants);

  return (
    <main
      className="mx-auto w-full max-w-[1220px] px-4 pb-32 pt-24 md:px-8 md:pt-28"
      style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}
    >
      <GroupCaptureProgress activeStep={1} onStepClick={(idx) => { if (idx === 0) navigate('/group/new'); }} />
      <PackageSelector
        options={layouts}
        initialSelectedId={selectedLayoutId ?? layouts[0]?.id}
        heading={t('groupCapture.size.heading')}
        description={t('groupCapture.size.description', { count: draft.maxParticipants })}
        backLabel={t('groupCapture.size.backLabel')}
        continueLabel={t('groupCapture.size.continueLabel')}
        onBack={() => navigate('/group/new')}
        onSelectPackage={(layout) => {
          if (layout.id !== selectedLayoutId) setSelectedFrameId(null);
          setSelectedLayoutId(layout.id);
          navigate('/group/new/frame');
        }}
      />
    </main>
  );
}