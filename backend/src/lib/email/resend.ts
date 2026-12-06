import { Resend } from "resend";
import type { CreateEmailOptions } from "resend";
import type { SendEmailParams } from "@/types/email.type";
import { appConfig, resendMailConfig } from "@/config/app.config";

let resendInstance: Resend | undefined;

function getResendClient(): Resend {
  const resendAPIKey = appConfig.resendApiKey;

  if (!resendAPIKey) {
    console.error("RESEND_API_KEY is not configured");
    throw new Error("RESEND_API_KEY is not configured");
  }

  if (!resendInstance) {
    resendInstance = new Resend(resendAPIKey);
  }
  return resendInstance;
}

const fromEmailName = "noreply@jagrutbhole.in";

export async function sendEmail(params: SendEmailParams) {
  const fromEmail = resendMailConfig.fromEmail || fromEmailName;
  const { to, subject, from } = params;

  const resend = getResendClient();

  const payload: CreateEmailOptions = {
    from: from ?? fromEmail,
    to: Array.isArray(to) ? to : [to],
    subject,
    ...(params.html ? { html: params.html } : {}),
    ...(params.text ? { text: params.text } : {}),
  } as CreateEmailOptions;

  try {
    const { data, error } = await resend.emails.send(payload);

    if (error) {
      throw error;
    }

    return data;
  } catch (err) {
    console.error("Failed to dispatch email via Resend:", err);
    throw err;
  }
}
