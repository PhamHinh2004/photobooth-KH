ALTER TABLE posts
  ADD COLUMN IF NOT EXISTS moderation_status VARCHAR(20) NOT NULL DEFAULT 'clear',
  ADD COLUMN IF NOT EXISTS moderation_reason TEXT,
  ADD COLUMN IF NOT EXISTS moderation_reviewed_at TIMESTAMPTZ;

ALTER TABLE comments
  ADD COLUMN IF NOT EXISTS moderation_status VARCHAR(20) NOT NULL DEFAULT 'clear',
  ADD COLUMN IF NOT EXISTS moderation_reason TEXT,
  ADD COLUMN IF NOT EXISTS moderation_reviewed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS content_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type VARCHAR(20) NOT NULL CHECK (target_type IN ('post', 'comment')),
  target_id UUID NOT NULL,
  reporter_account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  reason VARCHAR(40) NOT NULL,
  details VARCHAR(500),
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  decision VARCHAR(20) CHECK (decision IN ('approved', 'rejected') OR decision IS NULL),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_content_reports_reporter_target UNIQUE (target_type, target_id, reporter_account_id)
);

CREATE INDEX IF NOT EXISTS idx_content_reports_target_status
  ON content_reports(target_type, target_id, status);
CREATE INDEX IF NOT EXISTS idx_posts_moderation_status
  ON posts(moderation_status);
CREATE INDEX IF NOT EXISTS idx_comments_moderation_status
  ON comments(moderation_status);
