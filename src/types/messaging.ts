/** GET /crm/messaging/channels: the workspace's own accounts a message can be sent from. */
export type MessagingChannels = {
  email: boolean;
  whatsapp: boolean;
  whatsapp_accounts: { integration_id: number; slot?: number; account_id: string; phone_display?: string | null; verified_name?: string | null; live_connected: boolean }[];
  email_accounts: { id: number; email_address: string; display_name: string | null; status: string; source?: string }[];
};

/** GET /crm/messaging/whatsapp-options: free text only inside WhatsApp's 24-hour window, else an approved template. */
export type WhatsAppOptions = { window_open: boolean; templates: { name: string; language: string; preview: string | null; unavailable?: boolean | string | null }[] };

export type SendMessageInput = {
  channel: "email" | "whatsapp";
  body: string;
  subject?: string;
  from_email?: string;
  whatsapp_integration_id?: number;
  whatsapp_account_id?: string;
  whatsapp_template_name?: string;
  whatsapp_template_language?: string;
};
