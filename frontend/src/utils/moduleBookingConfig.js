export const MODULE_BOOKING_FIELDS = {
    CINEMA_MODULE: [
        { name: 'module_movieTitle', label: 'Tên phim', type: 'text', required: true, placeholder: 'VD: Avengers: Endgame' },
        { name: 'module_showSlotKey', label: 'Xuất chiếu', type: 'select', required: true },
        { name: 'module_seatLabel', label: 'Ghế ngồi', type: 'text', required: true, placeholder: 'VD: A8, A9' },
        { name: 'module_ticketCount', label: 'Số vé', type: 'number', required: true, min: 1, max: 20 },
    ],
    CLINIC_MODULE: [
        { name: 'module_symptom', label: 'Triệu chứng chính', type: 'text', required: true },
        { name: 'module_priority', label: 'Mức ưu tiên', type: 'select', required: true, options: ['Thông thường', 'Ưu tiên', 'Khẩn'] },
        { name: 'module_requestedDurationMinutes', label: 'Thời lượng mong muốn (phút)', type: 'number', required: false, min: 10, max: 240 },
    ],
    HOTEL_MODULE: [
        { name: 'module_guestCount', label: 'Số khách', type: 'number', required: true, min: 1, max: 12 },
        { name: 'module_stayPurpose', label: 'Mục đích lưu trú', type: 'select', required: false, options: ['Du lịch', 'Công tác', 'Gia đình'] },
    ],
    TRANSPORT_MODULE: [
        { name: 'module_pickupPoint', label: 'Điểm đón', type: 'text', required: true },
        { name: 'module_dropoffPoint', label: 'Điểm trả', type: 'text', required: true },
    ],
    EDU_MODULE: [
        { name: 'module_learningGoal', label: 'Mục tiêu buổi học', type: 'text', required: true },
        { name: 'module_attendeeCount', label: 'Số học viên', type: 'number', required: true, min: 1, max: 200 },
    ],
    ENTERPRISE_MODULE: [
        { name: 'module_meetingTopic', label: 'Chủ đề cuộc họp', type: 'text', required: true },
        { name: 'module_approvalCode', label: 'Mã phê duyệt nội bộ', type: 'text', required: false },
    ],
    SPORTS_MODULE: [
        { name: 'module_teamA', label: 'Đội/nhóm A', type: 'text', required: true },
        { name: 'module_teamB', label: 'Đội/nhóm B', type: 'text', required: false },
    ],
    PUBLIC_SERVICE_MODULE: [
        { name: 'module_serviceCode', label: 'Mã dịch vụ công', type: 'text', required: true },
        { name: 'module_citizenId', label: 'Mã hồ sơ/CCCD', type: 'text', required: true },
    ],
    RETAIL_SERVICE_MODULE: [
        { name: 'module_productSerial', label: 'Serial sản phẩm', type: 'text', required: true },
        { name: 'module_issueSummary', label: 'Mô tả lỗi/sự vụ', type: 'text', required: true },
    ],
};
