import { randomUUID } from "crypto";
import crypto from "crypto";

type WebhookEvent =
  | "api.request"
  | "api.error"
  | "security.alert"
  | "auth.login"
  | "auth.logout";

interface WebhookSubscription {
  id: string;
  url: string;
  events: WebhookEvent[];
  secret: string;
  active: boolean;
  createdAt: Date;
}

interface WebhookDeliveryLog {
  id: string;
  webhookId: string;
  event: WebhookEvent;
  payload: Record<string, unknown>;
  status: "success" | "failed";
  statusCode: number | null;
  error: string | null;
  deliveredAt: Date;
  duration: number;
}

const SUPPORTED_EVENTS: WebhookEvent[] = [
  "api.request",
  "api.error",
  "security.alert",
  "auth.login",
  "auth.logout",
];

const webhooks = new Map<string, WebhookSubscription>();
// Delivery is not implemented, so this stays empty. Before adding it, block
// private and internal target addresses (SSRF), including via DNS rebinding.
const deliveryLogs: WebhookDeliveryLog[] = [];

export function registerWebhook(
  url: string,
  events: WebhookEvent[],
  secret?: string
): WebhookSubscription {
  const invalidEvents = events.filter((e) => !SUPPORTED_EVENTS.includes(e));
  if (invalidEvents.length > 0) {
    throw new Error(
      `Invalid events: ${invalidEvents.join(", ")}. Supported: ${SUPPORTED_EVENTS.join(", ")}`
    );
  }

  if (!/^https?:$/.test(new URL(url).protocol)) {
    throw new Error("Webhook URL must use http or https");
  }

  const webhook: WebhookSubscription = {
    id: randomUUID(),
    url,
    events,
    secret: secret || crypto.randomBytes(32).toString("hex"),
    active: true,
    createdAt: new Date(),
  };

  webhooks.set(webhook.id, webhook);
  return webhook;
}

export function deleteWebhook(id: string): boolean {
  return webhooks.delete(id);
}

export function listWebhooks(): WebhookSubscription[] {
  return Array.from(webhooks.values());
}

export function getWebhook(id: string): WebhookSubscription | undefined {
  return webhooks.get(id);
}

export function getWebhookLogs(
  webhookId?: string,
  limit: number = 50
): WebhookDeliveryLog[] {
  let filtered = deliveryLogs;
  if (webhookId) {
    filtered = deliveryLogs.filter((l) => l.webhookId === webhookId);
  }
  return filtered.slice(0, limit);
}

export function getSupportedEvents(): WebhookEvent[] {
  return [...SUPPORTED_EVENTS];
}
