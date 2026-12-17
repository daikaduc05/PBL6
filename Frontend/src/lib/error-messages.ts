// Maps the backend's error.code (backend.md §7 envelope) to a Vietnamese,
// plain-language message — design-system.md §10: "never a raw backend
// error code." Codes not listed here fall back to a generic message.
const MESSAGES: Record<string, string> = {
  UNAUTHORIZED: "Email hoặc mật khẩu không đúng, hoặc phiên đăng nhập đã hết hạn.",
  NOT_FOUND: "Không tìm thấy thông tin yêu cầu.",
  CONFLICT: "Email này đã được đăng ký.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
  VALIDATION_ERROR: "Thông tin nhập chưa hợp lệ, vui lòng kiểm tra lại.",
  RATE_LIMITED: "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.",
  SERVICE_UNAVAILABLE: "Dịch vụ đang tạm gián đoạn, vui lòng thử lại sau ít phút.",
  GATEWAY_TIMEOUT: "Hệ thống phản hồi chậm, vui lòng thử lại.",
};

export function errorMessageFor(code: string | undefined): string {
  if (!code) return "Đã có lỗi xảy ra, vui lòng thử lại.";
  return MESSAGES[code] ?? "Đã có lỗi xảy ra, vui lòng thử lại.";
}
