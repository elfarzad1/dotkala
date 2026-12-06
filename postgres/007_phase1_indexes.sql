-- Phase 1 partial & cleanup performance indexes (safe / idempotent)
CREATE INDEX IF NOT EXISTS idx_products_approved_created_at
  ON public.products (created_at DESC)
  WHERE approved = true;

CREATE INDEX IF NOT EXISTS idx_chat_messages_attachment_exp
  ON public.chat_messages (attachment_expires_at)
  WHERE attachment_url IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_app_sessions_expires_at
  ON app_private.sessions (expires_at);

CREATE INDEX IF NOT EXISTS idx_otp_challenges_created_day
  ON public.otp_challenges (created_at DESC);
