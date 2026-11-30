/** UC-04 BR-10: short toasts for sign-in, sign-out and opening the login form while signed in. */

/** Vietnamese names end with the given name: "Nguyễn Văn Vinh" → "Vinh". */
export function givenName(fullName: string): string {
  return fullName.trim().split(/\s+/).pop() ?? '';
}

export const AuthMessage = {
  welcome: (fullName: string) => {
    const name = givenName(fullName);
    return name ? `Chào mừng ${name} quay lại!` : 'Chào mừng bạn quay lại!';
  },
  signedOut: 'Bạn đã đăng xuất. Hẹn gặp lại!',
  alreadySignedIn: 'Bạn đang đăng nhập rồi.',
} as const;
