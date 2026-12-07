import { sendEmail } from "./resend";
import { getEmailVerificationHtml, getWelcomeEmailHtml } from "./template";
import { appConfig } from "@/config/app.config";

export function sendVerificationEmail(to: string, name: string, token: string) {
  const url = new URL("/verify-email", appConfig.clientUrl);
  url.searchParams.set("token", token);
  const verificationUrl = url.toString();

  return sendEmail({
    to,
    subject: "Verify your DriveStore email address",
    html: getEmailVerificationHtml(name, verificationUrl),
    text: `
      Hi ${name || "there"},

      Thanks for creating your Drivestore account.

      Verify your email using this link:

      ${verificationUrl}

      This link expires in 15 minutes.

      If you didn't create an account, you can ignore this email.
          `.trim(),
  });
}

export function sendWelcomeEmail(to: string, name: string) {
  const dashboardUrl = new URL("/dashboard", appConfig.clientUrl).toString();

  return sendEmail({
    to,
    subject: "Welcome to DriveStore",
    html: getWelcomeEmailHtml(name, dashboardUrl),
    text: [
      `Hi ${name || "there"},`,
      "Your email is verified and your DriveStore account is ready.",
      "Open your dashboard to connect Google Drive and see your storage details.",
      dashboardUrl,
      "The DriveStore team",
    ].join("\n\n"),
  });
}

export function sendPasswordResetEmail(
  to: string,
  name: string,
  token: string
) {
  const url = new URL("/reset-password", appConfig.clientUrl);
  url.searchParams.set("token", token);

  return sendEmail({
    to,
    subject: "Reset your DriveStore password",
    text: [
      `Hi ${name || "there"},`,
      "Use the link below to choose a new password for your DriveStore account.",
      url.toString(),
      "This link expires in 15 minutes. If you didn't request a password reset, you can ignore this email.",
    ].join("\n\n"),
  });
}
