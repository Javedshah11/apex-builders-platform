CREATE TABLE "apex"."privacy_holds" (
	"lead_id" uuid PRIMARY KEY NOT NULL,
	"active" boolean NOT NULL,
	"reason" text NOT NULL,
	"created_by" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apex"."privacy_policy" (
	"key" text PRIMARY KEY NOT NULL,
	"retention_days" integer,
	"reference" text DEFAULT '' NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "privacy_retention_days" CHECK ("apex"."privacy_policy"."retention_days" is null or "apex"."privacy_policy"."retention_days" between 1 and 36500)
);
--> statement-breakpoint
CREATE TABLE "apex"."privacy_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"subject_email" text NOT NULL,
	"requested_by" uuid NOT NULL,
	"approved_by" uuid,
	"verification" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'REQUESTED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "privacy_request_kind" CHECK ("apex"."privacy_requests"."kind" in ('EXPORT','ANONYMIZE')),
	CONSTRAINT "privacy_request_status" CHECK ("apex"."privacy_requests"."status" in ('REQUESTED','APPROVED','REJECTED','COMPLETED'))
);
--> statement-breakpoint
CREATE TABLE "apex"."recovery_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"purpose" text NOT NULL,
	"email" text,
	"password_version" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "recovery_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "apex"."security_challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"purpose" text NOT NULL,
	"password_version" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "security_challenges_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "apex"."security_mail" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_id" uuid NOT NULL,
	"payload" text NOT NULL,
	"status" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apex"."security_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"target_staff_id" uuid,
	"requested_by" uuid NOT NULL,
	"approved_by" uuid,
	"verification" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'REQUESTED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "security_request_status" CHECK ("apex"."security_requests"."status" in ('REQUESTED','REJECTED','COMPLETED')),
	CONSTRAINT "security_request_kind" CHECK ("apex"."security_requests"."kind" in ('MFA_RESET','PASSWORD_RECOVERY'))
);
--> statement-breakpoint
CREATE TABLE "apex"."staff_security" (
	"staff_id" uuid PRIMARY KEY NOT NULL,
	"mfa_secret" text,
	"pending_secret" text,
	"pending_expires" timestamp with time zone,
	"last_step" integer,
	"recovery_hashes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"email" text,
	"email_verified" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "apex"."privacy_holds" ADD CONSTRAINT "privacy_holds_lead_id_customer_submissions_id_fk" FOREIGN KEY ("lead_id") REFERENCES "apex"."customer_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."privacy_holds" ADD CONSTRAINT "privacy_holds_created_by_staff_id_fk" FOREIGN KEY ("created_by") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."privacy_policy" ADD CONSTRAINT "privacy_policy_approved_by_staff_id_fk" FOREIGN KEY ("approved_by") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."privacy_requests" ADD CONSTRAINT "privacy_requests_requested_by_staff_id_fk" FOREIGN KEY ("requested_by") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."privacy_requests" ADD CONSTRAINT "privacy_requests_approved_by_staff_id_fk" FOREIGN KEY ("approved_by") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."recovery_tokens" ADD CONSTRAINT "recovery_tokens_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "apex"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."security_challenges" ADD CONSTRAINT "security_challenges_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "apex"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."security_mail" ADD CONSTRAINT "security_mail_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "apex"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."security_requests" ADD CONSTRAINT "security_requests_target_staff_id_staff_id_fk" FOREIGN KEY ("target_staff_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."security_requests" ADD CONSTRAINT "security_requests_requested_by_staff_id_fk" FOREIGN KEY ("requested_by") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."security_requests" ADD CONSTRAINT "security_requests_approved_by_staff_id_fk" FOREIGN KEY ("approved_by") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."staff_security" ADD CONSTRAINT "staff_security_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "apex"."staff"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO apex.privacy_policy(key) VALUES('company') ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION apex.protect_crm_original() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE request_row apex.privacy_requests%ROWTYPE;
BEGIN
  IF NEW.original_submission IS NOT DISTINCT FROM OLD.original_submission THEN RETURN NEW; END IF;
  IF NEW.original_submission->>'anonymized' = 'true' THEN
    SELECT * INTO request_row FROM apex.privacy_requests WHERE id::text=NEW.original_submission->>'privacyRequestId' AND kind='ANONYMIZE' AND status='APPROVED' AND approved_by IS NOT NULL AND approved_by<>requested_by AND expires_at>now() AND subject_email IN(lower(OLD.email),lower(OLD.original_submission->>'email'));
    IF FOUND AND NEW.name='Anonymized customer' AND NEW.email='erased-'||OLD.id||'@erased.invalid' AND NEW.phone IS NULL AND NEW.message='' AND NEW.requirements='' AND NEW.original_submission=jsonb_build_object('anonymized',true,'privacyRequestId',request_row.id::text,'consent',OLD.consent,'created_at',OLD.created_at) AND NOT EXISTS(SELECT 1 FROM apex.privacy_holds WHERE lead_id=OLD.id AND active) THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'Original inquiry is immutable except approved privacy anonymization' USING ERRCODE='23514';
END;
$$;
