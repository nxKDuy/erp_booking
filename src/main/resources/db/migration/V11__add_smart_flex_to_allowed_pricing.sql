-- V11: Add SMART_FLEX strategy to allowedPricingStrategies for existing resources
-- Giữ nguyên danh sách cũ và chỉ append SMART_FLEX nếu chưa có.

UPDATE resources
SET dynamic_attributes = jsonb_set(
    COALESCE(dynamic_attributes, '{}'::jsonb),
    '{allowedPricingStrategies}',
    (
        CASE
            WHEN COALESCE(dynamic_attributes, '{}'::jsonb) ? 'allowedPricingStrategies' THEN
                CASE
                    WHEN (COALESCE(dynamic_attributes, '{}'::jsonb)->'allowedPricingStrategies') @> '["SMART_FLEX"]'::jsonb
                        THEN COALESCE(dynamic_attributes, '{}'::jsonb)->'allowedPricingStrategies'
                    ELSE (COALESCE(dynamic_attributes, '{}'::jsonb)->'allowedPricingStrategies') || '["SMART_FLEX"]'::jsonb
                END
            ELSE '["HOURLY","DAILY","CUSTOM_UNIT","SMART_FLEX"]'::jsonb
        END
    ),
    true
);
