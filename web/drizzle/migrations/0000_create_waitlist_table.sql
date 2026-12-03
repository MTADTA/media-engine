CREATE TABLE public.waitlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  name TEXT,
  role TEXT NOT NULL CHECK (role IN ('Artist', 'Brand', 'Manager or editor', 'Other')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT waitlist_email_unique UNIQUE (email),
  CONSTRAINT waitlist_email_length CHECK (char_length(email) <= 255),
  CONSTRAINT waitlist_name_length CHECK (name IS NULL OR char_length(name) <= 120)
);

CREATE UNIQUE INDEX waitlist_email_lower_idx ON public.waitlist (lower(email));

GRANT ALL ON public.waitlist TO service_role;

ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;