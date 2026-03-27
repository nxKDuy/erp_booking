ALTER TABLE resource_types
ADD COLUMN IF NOT EXISTS domain_group VARCHAR(80),
ADD COLUMN IF NOT EXISTS module_code VARCHAR(80);

COMMENT ON COLUMN resource_types.domain_group IS 'Nhom linh vuc ERP da linh vuc: ENTERTAINMENT, HEALTHCARE, EDUCATION...';
COMMENT ON COLUMN resource_types.module_code IS 'Ma module ERP theo nganh: CINEMA_MODULE, CLINIC_MODULE, HOTEL_MODULE...';

CREATE INDEX IF NOT EXISTS idx_resource_types_domain_group ON resource_types(domain_group);
CREATE INDEX IF NOT EXISTS idx_resource_types_module_code ON resource_types(module_code);
