-- =====================================================================
-- MIGRATION: BOOKING BOOTH CAPTURE (ADMIN FRAME ASSIGNMENT & SESSIONS)
-- Idempotent migration for both synchronize=true and synchronize=false
-- =====================================================================

-- 1. Frame riêng cho booking sự kiện (ẩn khỏi danh sách chụp công cộng)
ALTER TABLE frame
  ADD COLUMN IF NOT EXISTS is_booking_only BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_frame_public_active
  ON frame (is_active, is_booking_only)
  WHERE is_active = true AND is_booking_only = false;

-- 2. Thứ tự hiển thị frame trong ca booking
ALTER TABLE booking_frame
  ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_booking_frame_order
  ON booking_frame (booking_id, sort_order);

-- 3. Gắn booking_id vào bảng photo và session_results để theo dõi ảnh sự kiện & xuất Google Drive
ALTER TABLE photo
  ADD COLUMN IF NOT EXISTS booking_id UUID REFERENCES booking(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_photo_booking_id
  ON photo (booking_id)
  WHERE booking_id IS NOT NULL;

ALTER TABLE session_results
  ADD COLUMN IF NOT EXISTS booking_id UUID REFERENCES booking(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_session_results_booking_id
  ON session_results (booking_id)
  WHERE booking_id IS NOT NULL;

-- 4. Đánh dấu đã nhắc Admin trước giờ chụp booking 15 phút (tránh gửi lặp theo cron 1 phút/lần)
ALTER TABLE booking
  ADD COLUMN IF NOT EXISTS admin_prestart_notified_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_booking_prestart_reminder
  ON booking (status, start_at)
  WHERE admin_prestart_notified_at IS NULL;
