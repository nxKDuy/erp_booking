-- V10: Flexible pricing presets + soft hourly maxHours enforcement for existing resources
-- Mục tiêu:
-- 1) Không chặn cứng maxHours mặc định (enforceMaxHours = false)
-- 2) Bổ sung allowedPricingStrategies để UI cho phép chọn linh hoạt
-- 3) Bổ sung maxDepositPercent mặc định nếu chưa có

-- 1) Soft max-hours by default
UPDATE resources
SET dynamic_attributes = jsonb_set(
    COALESCE(dynamic_attributes, '{}'::jsonb),
    '{enforceMaxHours}',
    'false'::jsonb,
    true
)
WHERE pricing_strategy = 'HOURLY';

-- 2) Add allowed pricing strategies if absent
UPDATE resources
SET dynamic_attributes = jsonb_set(
    COALESCE(dynamic_attributes, '{}'::jsonb),
    '{allowedPricingStrategies}',
    CASE
        WHEN pricing_strategy = 'DAILY' THEN '["DAILY", "HOURLY"]'::jsonb
        WHEN pricing_strategy = 'CUSTOM_UNIT' THEN '["CUSTOM_UNIT", "HOURLY", "DAILY"]'::jsonb
        ELSE '["HOURLY", "DAILY", "CUSTOM_UNIT"]'::jsonb
    END,
    true
)
WHERE COALESCE(dynamic_attributes, '{}'::jsonb) ? 'allowedPricingStrategies' = false;

-- 3) Default deposit guardrail if missing
UPDATE resources
SET dynamic_attributes = jsonb_set(
    COALESCE(dynamic_attributes, '{}'::jsonb),
    '{maxDepositPercent}',
    '50'::jsonb,
    true
)
WHERE COALESCE(dynamic_attributes, '{}'::jsonb) ? 'maxDepositPercent' = false;
