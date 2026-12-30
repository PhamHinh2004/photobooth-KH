-- =====================================================================
-- MIGRATION: SUBSCRIPTION TIER (FREE / PLUS / PRO) & POLYMORPHIC PAYMENT
-- Tương thích an toàn (Idempotent) kể cả khi DB_SYNCHRONIZE = false
-- =====================================================================

DO $$ BEGIN
  CREATE TYPE subscription_tier_enum AS ENUM ('free', 'plus', 'pro');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE subscription_status_enum AS ENUM ('pending_payment', 'active', 'superseded', 'expired', 'cancelled');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE payment_target_type_enum AS ENUM ('booking', 'subscription');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 1. Mở rộng bảng frame với required_tier
ALTER TABLE frame
  ADD COLUMN IF NOT EXISTS required_tier subscription_tier_enum NOT NULL DEFAULT 'free';

CREATE INDEX IF NOT EXISTS idx_frame_required_tier
  ON frame (required_tier)
  WHERE is_active = true;

-- 2. Bảng cấu hình gói thuê bao subscription_plan
CREATE TABLE IF NOT EXISTS subscription_plan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  tier subscription_tier_enum NOT NULL,
  duration_days INT NOT NULL,
  price NUMERIC(12, 2) NOT NULL,
  booking_discount_pct INT NOT NULL DEFAULT 0,
  free_extra_frames INT NOT NULL DEFAULT 0,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Bảng thuê bao khách hàng user_subscription
CREATE TABLE IF NOT EXISTS user_subscription (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES subscription_plan(id) ON DELETE RESTRICT,
  tier subscription_tier_enum NOT NULL,
  status subscription_status_enum NOT NULL DEFAULT 'pending_payment',
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  cancelled_at TIMESTAMPTZ,
  cancel_reason TEXT,
  expires_hold_at TIMESTAMPTZ,
  expiring_notified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ràng buộc cứng: Mỗi tài khoản chỉ có tối đa 1 bản ghi ACTIVE tại mọi thời điểm
CREATE UNIQUE INDEX IF NOT EXISTS uq_account_single_active_sub
  ON user_subscription (account_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_user_sub_account_status
  ON user_subscription (account_id, status);

CREATE INDEX IF NOT EXISTS idx_user_sub_period_end
  ON user_subscription (status, current_period_end);

-- 4. Nâng cấp bảng payment thành Polymorphic Financial Ledger
ALTER TABLE payment
  ALTER COLUMN booking_id DROP NOT NULL;

ALTER TABLE payment
  ADD COLUMN IF NOT EXISTS target_type payment_target_type_enum NOT NULL DEFAULT 'booking',
  ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subscription_id UUID REFERENCES user_subscription(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128) UNIQUE,
  ADD COLUMN IF NOT EXISTS metadata JSONB;

CREATE INDEX IF NOT EXISTS idx_payment_target_status
  ON payment (target_type, status, created_at);

CREATE INDEX IF NOT EXISTS idx_payment_account_created
  ON payment (account_id, created_at);
