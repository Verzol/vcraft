/** Short toasts for sign-up (UC-03 step 6), sign-in, sign-out and already signed in (UC-04 BR-10). */

/** Vietnamese names end with the given name: "Nguyễn Văn Vinh" → "Vinh". */
export function givenName(fullName: string): string {
  return fullName.trim().split(/\s+/).pop() ?? '';
}

export const AuthMessage = {
  welcome: (fullName: string) => {
    const name = givenName(fullName);
    return name ? `Chào mừng ${name} quay lại!` : 'Chào mừng bạn quay lại!';
  },
  welcomeNew: (fullName: string) => {
    const name = givenName(fullName);
    return name ? `Chào mừng ${name} đến với vCraft!` : 'Chào mừng bạn đến với vCraft!';
  },
  signedOut: 'Bạn đã đăng xuất. Hẹn gặp lại!',
  alreadySignedIn: 'Bạn đang đăng nhập rồi.',
} as const;

/** UC-03 Error Messages, same text as the API (docs/design/error-codes.md). */
export const RegisterMessage = {
  emailTaken: 'Email này đã được sử dụng. Vui lòng dùng email khác hoặc đăng nhập.',
  weakPassword: 'Mật khẩu cần từ 8 đến 64 ký tự, gồm cả chữ và số.',
  passwordMismatch: 'Mật khẩu nhập lại không khớp.',
  invalidName: 'Vui lòng nhập họ tên.',
  invalidEmail: 'Email chưa đúng định dạng, ví dụ: lan.tran@gmail.com.',
  termsNotAccepted: 'Vui lòng đồng ý Điều khoản sử dụng để tạo tài khoản.',
} as const;

/** UC-03 Data Fields: 8 to 64 characters with at least one letter and one digit (same rule as the API). */
export function passwordRules(password: string): { label: string; met: boolean }[] {
  return [
    { label: '8–64 ký tự', met: password.length >= 8 && password.length <= 64 },
    { label: 'Có chữ', met: /\p{L}/u.test(password) },
    { label: 'Có số', met: /\d/.test(password) },
  ];
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
