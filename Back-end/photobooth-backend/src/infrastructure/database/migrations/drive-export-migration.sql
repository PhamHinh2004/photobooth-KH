DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'drive_export_status') THEN
    CREATE TYPE drive_export_status AS ENUM ('PENDING', 'UPLOADING', 'DONE', 'FAILED', 'EXPIRED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'drive_share_mode') THEN
    CREATE TYPE drive_share_mode AS ENUM ('MEMBERS', 'LINK');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS drive_export (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type      text NOT NULL CHECK (source_type IN ('room', 'booking')),
  source_id        uuid NOT NULL,
  status           drive_export_status NOT NULL DEFAULT 'PENDING',
  share_mode       drive_share_mode NOT NULL DEFAULT 'MEMBERS',
  shared_emails    jsonb NOT NULL DEFAULT '[]'::jsonb,
  unshared_emails  jsonb NOT NULL DEFAULT '[]'::jsonb,
  drive_folder_id  text,
  drive_folder_url text,
  total_files      int NOT NULL DEFAULT 0,
  uploaded_files   int NOT NULL DEFAULT 0,
  error            text,
  attempts         int NOT NULL DEFAULT 0,
  expires_at       timestamptz,
  reminded_at      timestamptz,
  deleted_at       timestamptz,
  requested_by     uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at       timestamptz NOT NULL DEFAULT now(),
  finished_at      timestamptz,
  UNIQUE (source_type, source_id)
);

CREATE INDEX IF NOT EXISTS idx_drive_export_cleanup ON drive_export (expires_at)
  WHERE status = 'DONE' AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS drive_export_item (
  export_id     uuid NOT NULL REFERENCES drive_export(id) ON DELETE CASCADE,
  photo_key     text NOT NULL,
  file_name     text NOT NULL,
  mime_type     text NOT NULL,
  drive_file_id text,
  status        text NOT NULL DEFAULT 'PENDING',
  error         text,
  PRIMARY KEY (export_id, photo_key)
);

CREATE TABLE IF NOT EXISTS app_setting (
  key   text PRIMARY KEY,
  value text NOT NULL
);
