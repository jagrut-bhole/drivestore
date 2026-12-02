function safeName(name: string): string {
  return name ? name : "there";
}

export function getOTPEmail(name: string, otp: string): string {
  return `${safeName(name)} ; OTP: ${otp}`;
}

export function getWelcomeEmailHtml(name: string): string {
  return `${safeName(name)}`;
}

export function getEmailChangeEmail(name: string, oldEmail: string, newEmail: string): string {
  return `Name: ${safeName(name)} ; oldEmail: ${oldEmail} ; newEmail: ${newEmail}`;
}

export function getPasswordChangeEmail(name: string): string {
  return `Name: ${safeName(name)}`;
}

export function projectSettingChangeEmail(name: string, projectName: string): string {
  return `Name: ${safeName(name)} ; projectName: ${projectName}`;
}

export function projectDeleteUpdate(name: string, projectName: string): string {
  return `Name: ${safeName(name)} ; peojectName: ${projectName}`;
}
