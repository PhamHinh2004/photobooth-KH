ALTER TABLE photo_sessions
  ADD COLUMN IF NOT EXISTS room_id UUID;

UPDATE photo_sessions AS history
SET room_id = result.room_id
FROM session_results AS result
JOIN photo AS result_photo ON result_photo.id = result.photo_id
WHERE history.session_type = 'group'
  AND history.room_id IS NULL
  AND history.account_id = result.account_id
  AND history.image_url = result_photo.processed_file_url
  AND result.room_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_photo_sessions_room_id
  ON photo_sessions(room_id);
