CREATE TABLE IF NOT EXISTS registration_policy (
    id BIGINT PRIMARY KEY,
    public_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    invite_code VARCHAR(255),
    updated_by VARCHAR(100),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP
);

INSERT INTO registration_policy (id, public_enabled, invite_code, updated_by, updated_at)
VALUES (1, FALSE, NULL, 'system', NOW())
ON CONFLICT (id) DO NOTHING;

COMMENT ON TABLE registration_policy IS 'Cấu hình bật/tắt đăng ký công khai và mã mời đăng ký';
COMMENT ON COLUMN registration_policy.public_enabled IS 'true = mở đăng ký công khai';
COMMENT ON COLUMN registration_policy.invite_code IS 'Mã mời khi tắt đăng ký công khai';
