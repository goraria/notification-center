import nodemailer from "@gorth-com/principle/cores/nodemailer";
import {
  smtpHost,
  smtpPort,
  smtpUser,
  smtpPassword,
  smtpFrom,
  pushDeliveryUrl,
  pushDeliveryToken,
} from "@/utils/environment";

export interface DeliveryInput {
  id: string;
  channel: string;
  address: string;
  title: string;
  body: string | null;
}
export async function sendDelivery(input: DeliveryInput): Promise<string> {
  if (input.channel === "email") {
    if (!smtpHost || !smtpFrom || !smtpUser || !smtpPassword)
      throw new Error("email_provider_not_configured");
    if (!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(input.address))
      throw new Error("invalid_email_endpoint");
    const port = Number(smtpPort || 465);
    if (![465, 587].includes(port)) throw new Error("invalid_smtp_port");
    const transport = nodemailer.createTransport({
      host: smtpHost,
      port,
      secure: port === 465,
      requireTLS: true,
      auth: { user: smtpUser, pass: smtpPassword },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    try {
      const result = await transport.sendMail({
        from: smtpFrom,
        to: input.address,
        subject: input.title,
        text: input.body ?? input.title,
        messageId: `<${input.id}@gorth.notification>`,
      });
      if (!result.accepted?.length) throw new Error("email_not_accepted");
      return result.messageId;
    } finally {
      transport.close();
    }
  }
  if (
    !["push", "web_push"].includes(input.channel) ||
    !pushDeliveryUrl ||
    !pushDeliveryToken
  )
    throw new Error("push_provider_not_configured");
  const url = new URL(pushDeliveryUrl);
  if (url.protocol !== "https:" || url.username || url.password || url.hash)
    throw new Error("invalid_push_provider_url");
  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${pushDeliveryToken}`,
      "Idempotency-Key": input.id,
    },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error("push_delivery_failed");
  const result: unknown = await response.json();
  if (
    !result ||
    typeof result !== "object" ||
    !("messageId" in result) ||
    typeof result.messageId !== "string"
  )
    throw new Error("invalid_push_provider_response");
  return result.messageId;
}
