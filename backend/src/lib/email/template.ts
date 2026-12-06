export function getEmailVerificationHtml(
  name: string,
  verificationUrl: string,
) {
  return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>Verify your email</title>
        </head>

        <body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,sans-serif;">
          <div style="max-width:520px;margin:auto;background:#ffffff;padding:32px;border-radius:12px;">

            <h2 style="color:#18181b;">Verify your email address</h2>

            <p style="color:#52525b;">
              Hi ${escapeHtml(name || "there")},
            </p>

            <p style="color:#52525b;line-height:1.6;">
              Thanks for creating your Drivestore account.
              Please verify your email address to continue.
            </p>

            <a
              href="${escapeHtml(verificationUrl)}"
              style="
                display:inline-block;
                padding:12px 24px;
                background:#18181b;
                color:#ffffff;
                text-decoration:none;
                border-radius:8px;
                margin:16px 0;
              "
            >
              Verify Email
            </a>

            <p style="color:#71717a;font-size:13px;">
              This verification link expires in 15 minutes.
            </p>

            <p style="color:#71717a;font-size:13px;">
              If you didn't create an account, you can safely ignore this email.
            </p>

          </div>
        </body>
      </html>
    `;
}

export function getWelcomeEmailHtml(name: string, dashboardUrl: string) {
  return `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Welcome to DriveStore</title>
      </head>
      <body style="margin:0;padding:24px;background:#f1f6f3;font-family:Arial,sans-serif;color:#17231d;">
        <div style="max-width:520px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;">
          <div style="background:#176b45;color:#fff;padding:20px 28px;font-weight:bold;">DriveStore</div>
          <div style="padding:28px;line-height:1.6;">
            <h1 style="font-size:26px;line-height:1.2;margin-top:0;">Welcome to DriveStore</h1>
            <p>Hi ${escapeHtml(name || "there")},</p>
            <p>Your email is verified and your account is ready. Open your dashboard to connect Google Drive and see your storage details.</p>
            <p style="margin:24px 0;">
              <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;background:#176b45;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold;">Open your dashboard</a>
            </p>
            <p style="color:#526158;">The DriveStore team</p>
          </div>
        </div>
      </body>
    </html>
  `;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[char] ?? char;
  });
}
