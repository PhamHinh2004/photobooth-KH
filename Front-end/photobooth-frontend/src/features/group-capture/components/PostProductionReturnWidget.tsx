import { CloseOutlined, EditOutlined, TeamOutlined } from '@ant-design/icons'
import { Modal, message } from 'antd'
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth.store'
import { usePostProductionStore } from '@/stores/post-production.store'
import { roomsApi } from '../api/rooms.api'
import { useGroupCaptureStore } from '../store/roomStore'
import {
  clearSharedEditReturn,
  readSharedEditReturn,
  subscribeToSharedEditReturn,
} from '../sharedEditReturn'

export default function PostProductionReturnWidget() {
  const session = usePostProductionStore((state) => state.session)
  const clearSession = usePostProductionStore((state) => state.clearSession)
  const hydrateSession = usePostProductionStore((state) => state.hydrateSession)
  const isHydrated = usePostProductionStore((state) => state.isHydrated)
  const hydratedOwnerAccountId = usePostProductionStore((state) => state.hydratedOwnerAccountId)
  const isDismissed = usePostProductionStore((state) => state.isDismissed)
  const persistenceError = usePostProductionStore((state) => state.persistenceError)
  const dismissSession = usePostProductionStore((state) => state.dismissSession)
  const resumeSession = usePostProductionStore((state) => state.resumeSession)
  const setCurrentRoom = useGroupCaptureStore((state) => state.setCurrentRoom)
  const { user } = useAuthStore()
  const location = useLocation()
  const navigate = useNavigate()
  const accountId = user?.id ? String(user.id) : null
  const readSharedEditRoomCode = useCallback(() => {
    if (!accountId) return null
    try {
      return readSharedEditReturn(accountId)
    } catch (error) {
      console.error('Không thể khôi phục lối tắt edit chung:', error)
      return null
    }
  }, [accountId])
  const sharedEditRoomCode = useSyncExternalStore(
    subscribeToSharedEditReturn,
    readSharedEditRoomCode,
    () => null,
  )

  useEffect(() => {
    if (!user?.id || hydratedOwnerAccountId === String(user.id)) return
    void hydrateSession(String(user.id)).catch((error: unknown) => {
      message.error(error instanceof Error ? error.message : 'Không thể khôi phục tiến trình hậu kỳ')
    })
  }, [hydrateSession, hydratedOwnerAccountId, user?.id])

  useEffect(() => {
    if (persistenceError) {
      message.error({
        content: `Không lưu được bản nháp hậu kỳ trên thiết bị (${persistenceError}). Việc này không ảnh hưởng ảnh, video hoặc GIF đang xuất; bản nháp có thể không khôi phục được nếu rời trang.`,
        key: 'post-production-persistence-error',
      })
    }
  }, [persistenceError])

  const activeSession = isHydrated && hydratedOwnerAccountId === String(user?.id)
    && session?.ownerAccountId === String(user?.id) && !isDismissed
    ? session
    : null
  const isEditingRoute = activeSession?.kind === 'solo'
    ? location.pathname === '/capture'
    : activeSession
      ? location.pathname === `/group/${activeSession.roomCode}/studio`
      : false
  const showSharedEditReturn = Boolean(
    sharedEditRoomCode && location.pathname !== `/group/${sharedEditRoomCode}/shared-edit`,
  )
  const showPostProductionReturn = Boolean(activeSession && !isEditingRoute)
  if (!showSharedEditReturn && !showPostProductionReturn) return null

  function clearSharedEditReturnForCurrentUser() {
    try {
      if (accountId) clearSharedEditReturn(accountId)
    } catch (error) {
      console.error('Không thể xóa lối tắt edit chung:', error)
      message.error(error instanceof Error ? error.message : 'Không thể xóa lối tắt edit chung')
    }
  }

  async function handleClick() {
    if (showSharedEditReturn && sharedEditRoomCode) {
      try {
        const room = await roomsApi.getByCode(sharedEditRoomCode)
        const document = await roomsApi.sharedDocument(room.id)
        if (room.status === 'completed' || document.status === 'finalized') {
          clearSharedEditReturnForCurrentUser()
          navigate(`/group/${sharedEditRoomCode}/result`)
        } else {
          navigate(`/group/${sharedEditRoomCode}/shared-edit`)
        }
      } catch (error) {
        message.error(error instanceof Error ? error.message : 'Không thể quay lại edit chung')
      }
      return
    }

    if (!activeSession) return
    resumeSession()
    if (activeSession.kind === 'solo') {
      navigate('/capture')
      return
    }

    try {
      const room = await roomsApi.getByCode(activeSession.roomCode)
      if (activeSession.kind === 'group') {
        if (room.status === 'completed') {
          clearSession(activeSession.roomId)
          navigate(`/group/${activeSession.roomCode}/result`)
        } else {
          setCurrentRoom(room)
          navigate(`/group/${activeSession.roomCode}/studio`)
        }
        return
      }

      const isComplete = room.status === 'completed'
      Modal.info({
        title: isComplete ? 'Ảnh nhóm đã hoàn tất' : 'Bạn không cần chờ chỉnh ảnh',
        content: isComplete
          ? 'Trưởng phòng đã hoàn tất ảnh nhóm. Bạn có thể xem ảnh trong lịch sử chụp.'
          : 'Ảnh nhóm đang được trưởng phòng chỉnh sửa. Bạn có thể tiếp tục sử dụng ứng dụng; ảnh sẽ xuất hiện trong lịch sử chụp sau khi hoàn tất.',
        okText: isComplete ? 'Xem lịch sử chụp' : 'Đã hiểu',
        onOk: isComplete
          ? () => {
              clearSession(activeSession.roomId)
              navigate('/profile')
            }
          : undefined,
      })
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Không thể kiểm tra trạng thái ảnh nhóm')
    }
  }

  function handleDismiss() {
    if (showSharedEditReturn) {
      clearSharedEditReturnForCurrentUser()
      return
    }
    dismissSession()
  }

  const isSharedEditReturn = showSharedEditReturn
  const isMemberNotice = !isSharedEditReturn && activeSession?.kind === 'group-info'

  return (
    <aside className="fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-3 z-[1100] w-72 max-w-[calc(100vw-1.5rem)] sm:bottom-24 sm:right-6">
      <div className="relative">
        <button
          type="button"
          onClick={() => void handleClick()}
          aria-label={isSharedEditReturn ? 'Quay lại edit chung' : isMemberNotice ? 'Thông tin hậu kỳ ảnh nhóm' : 'Quay lại hậu kỳ ảnh'}
          className="flex min-h-20 w-full items-center gap-3 rounded-2xl border border-fuchsia-100 bg-white/95 p-3 pr-11 text-left shadow-[0_12px_35px_rgba(15,23,42,0.2)] backdrop-blur-md transition hover:-translate-y-0.5 hover:border-fuchsia-300 hover:shadow-xl"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fuchsia-100 text-lg text-fuchsia-700">
            {isMemberNotice ? <TeamOutlined /> : <EditOutlined />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-slate-900">
              {isSharedEditReturn ? 'Bạn còn ảnh nhóm đang chỉnh sửa' : isMemberNotice ? 'Ảnh nhóm đang hậu kỳ' : 'Bạn còn ảnh chưa chỉnh xong'}
            </span>
            <span className="mt-1 block truncate text-xs font-semibold text-fuchsia-700">
              {isSharedEditReturn ? 'Chạm để quay lại edit chung' : isMemberNotice ? 'Chạm để xem thông tin' : 'Chạm để quay lại chỉnh tiếp'}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Đóng cửa sổ quay lại hậu kỳ"
          title="Đóng cửa sổ"
          className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-fuchsia-500"
        >
          <CloseOutlined aria-hidden="true" />
        </button>
      </div>
    </aside>
  )
}
