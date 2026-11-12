ALTER TABLE photo_sessions
  ADD COLUMN IF NOT EXISTS room_id UUID;

WITH room_by_image AS (
  SELECT
    result_photo.processed_file_url AS image_url,
    MIN(result.room_id::text)::uuid AS room_id
  FROM session_results AS result
  JOIN photo AS result_photo ON result_photo.id = result.photo_id
  WHERE result.session_type = 'group'
    AND result.room_id IS NOT NULL
    AND result_photo.processed_file_url IS NOT NULL
  GROUP BY result_photo.processed_file_url
  HAVING COUNT(DISTINCT result.room_id) = 1
)
UPDATE photo_sessions AS history
SET room_id = room_by_image.room_id
FROM room_by_image
WHERE history.session_type = 'group'
  AND history.room_id IS NULL
  AND history.image_url = room_by_image.image_url;

CREATE INDEX IF NOT EXISTS idx_photo_sessions_room_id
  ON photo_sessions(room_id);
