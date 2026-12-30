import { useEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import { API_SOCKET_ORIGIN } from '@/shared/api/apiConfig'
import { bookingApi, type OccupiedSlotResponse } from '@/features/booking/api/booking.api'

export const useBookingSocket = (dateStr: string) => {
  const [occupiedSlots, setOccupiedSlots] = useState<OccupiedSlotResponse[]>([])
  const [isConnected, setIsConnected] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null)
  const socketRef = useRef<Socket | null>(null)
  const activeDateRef = useRef<string>(dateStr)

  activeDateRef.current = dateStr

  useEffect(() => {
    const socket = io(`${API_SOCKET_ORIGIN}/bookings`, {
      transports: ['websocket', 'polling'],
    })
    socketRef.current = socket

    const onConnect = () => {
      setIsConnected(true)
      if (activeDateRef.current) {
        socket.emit('join:date', activeDateRef.current)
      }
    }

    const onDisconnect = () => {
      setIsConnected(false)
    }

    const onSlotsUpdated = (payload: { date: string; slots: OccupiedSlotResponse[] }) => {
      if (payload?.date === activeDateRef.current) {
        setOccupiedSlots(Array.isArray(payload.slots) ? payload.slots : [])
        setLastSyncedAt(new Date())
      }
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('slots:updated', onSlotsUpdated)

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('slots:updated', onSlotsUpdated)
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!dateStr) return
    let mounted = true

    const fetchInitial = async () => {
      try {
        const data = await bookingApi.getOccupiedSlots(dateStr)
        if (mounted) {
          setOccupiedSlots(data || [])
          setLastSyncedAt(new Date())
        }
      } catch {
        if (mounted) setOccupiedSlots([])
      }
    }

    fetchInitial()

    const socket = socketRef.current
    if (socket?.connected) {
      socket.emit('join:date', dateStr)
    }

    return () => {
      mounted = false
      if (socket?.connected) {
        socket.emit('leave:date', dateStr)
      }
    }
  }, [dateStr])

  const refreshSlots = async () => {
    if (!dateStr) return
    try {
      const data = await bookingApi.getOccupiedSlots(dateStr)
      setOccupiedSlots(data || [])
      setLastSyncedAt(new Date())
    } catch {
      // ignore
    }
  }

  return {
    occupiedSlots,
    isConnected,
    lastSyncedAt,
    refreshSlots,
  }
}
