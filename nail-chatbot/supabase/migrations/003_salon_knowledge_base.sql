-- Required by the settings screen and AI assistant context.
ALTER TABLE salons
  ADD COLUMN IF NOT EXISTS knowledge_base TEXT;
