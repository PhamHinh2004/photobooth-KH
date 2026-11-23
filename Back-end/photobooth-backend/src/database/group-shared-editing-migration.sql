CREATE TABLE IF NOT EXISTS room_shared_documents (
  room_id UUID PRIMARY KEY REFERENCES room(id) ON DELETE CASCADE,
  base_image_url VARCHAR(1000) NOT NULL,
  frame_image_url VARCHAR(1000) NOT NULL,
  base_includes_frame BOOLEAN NOT NULL DEFAULT FALSE,
  frame_id UUID NOT NULL REFERENCES frame(id),
  recording_id UUID NULL REFERENCES recordings(id) ON DELETE SET NULL,
  gif_id UUID NULL REFERENCES gifs(id) ON DELETE SET NULL,
  canvas_width INTEGER NOT NULL CHECK (canvas_width > 0),
  canvas_height INTEGER NOT NULL CHECK (canvas_height > 0),
  objects JSONB NOT NULL DEFAULT '[]'::jsonb,
  seq INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(12) NOT NULL DEFAULT 'editing'
    CHECK (status IN ('editing', 'finalized')),
  edit_ends_at TIMESTAMPTZ NOT NULL,
  final_image_url VARCHAR(1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE room_shared_documents
  ADD COLUMN IF NOT EXISTS base_includes_frame BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE room_shared_documents
  ADD COLUMN IF NOT EXISTS recording_id UUID NULL REFERENCES recordings(id) ON DELETE SET NULL;

ALTER TABLE room_shared_documents
  ADD COLUMN IF NOT EXISTS gif_id UUID NULL REFERENCES gifs(id) ON DELETE SET NULL;
