ALTER TABLE resource_types
ADD COLUMN IF NOT EXISTS custom_unit_presets JSONB;
