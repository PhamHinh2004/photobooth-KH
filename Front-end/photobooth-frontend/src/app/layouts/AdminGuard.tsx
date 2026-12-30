import React, { useEffect } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuthStore } from '@/shared/stores/auth.store'

const AdminGuard: React.FC = () => {
  const navigate = useNavigate()
  const { user, isAuthenticated } = useAuthStore()
  const isAdmin = Boolean(isAuthenticated && user?.role?.toLowerCase() === 'admin')

  useEffect(() => {
    if (!isAdmin) {
      navigate('/', { replace: true })
    }
  }, [isAdmin, navigate])

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-200">
        <div className="flex flex-col items-center gap-3 animate-fadeIn">
          <Loader2 className="w-7 h-7 animate-spin text-rose-500" />
          <span className="text-xs font-medium tracking-wide text-slate-400">
            Đang xác thực quyền Quản trị viên...
          </span>
        </div>
      </div>
    )
  }

  return <Outlet />
}

export default AdminGuard
