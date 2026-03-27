-- Thêm cột applicable_resource_types vào bảng combos
-- Cho phép lọc combo theo loại tài nguyên

ALTER TABLE combos 
ADD COLUMN IF NOT EXISTS applicable_resource_types JSONB DEFAULT '[]'::jsonb;

-- Comment giải thích
COMMENT ON COLUMN combos.applicable_resource_types IS 
'Danh sách loại tài nguyên áp dụng combo (CAR_RENTAL, HOTEL_ROOM, SPA_SERVICE...). Null hoặc rỗng = áp dụng cho tất cả';

-- Update sample data: Gán combo cho các loại tài nguyên cụ thể
-- VD: Combo spa chỉ áp dụng cho SPA_SERVICE
UPDATE combos 
SET applicable_resource_types = '["SPA_SERVICE"]'::jsonb
WHERE name LIKE '%Spa%' OR name LIKE '%Massage%';

-- Combo hotel chỉ áp dụng cho HOTEL_ROOM
UPDATE combos 
SET applicable_resource_types = '["HOTEL_ROOM"]'::jsonb
WHERE name LIKE '%Hotel%' OR name LIKE '%Room%' OR name LIKE '%Phòng%';

-- Combo car rental chỉ áp dụng cho CAR_RENTAL
UPDATE combos 
SET applicable_resource_types = '["CAR_RENTAL"]'::jsonb
WHERE name LIKE '%Car%' OR name LIKE '%Xe%';
