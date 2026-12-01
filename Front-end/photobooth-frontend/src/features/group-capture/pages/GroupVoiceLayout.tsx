import { Outlet, useParams } from 'react-router-dom';
import { GroupVoiceSessionProvider } from '../voice/GroupVoiceContext';

export default function GroupVoiceLayout() {
  const { code } = useParams();
  return (
    <GroupVoiceSessionProvider key={code ?? 'group-voice'} roomCode={code}>
      <Outlet />
    </GroupVoiceSessionProvider>
  );
}
