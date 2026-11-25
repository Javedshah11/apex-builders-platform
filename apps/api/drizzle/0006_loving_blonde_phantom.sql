ALTER TABLE "apex"."customer_submissions" ADD COLUMN "original_submission" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
UPDATE apex.customer_submissions l SET original_submission=jsonb_build_object('name',l.name,'email',l.email,'phone',l.phone,'project_id',l.project_id,'unit_id',l.unit_id,'interest',l.interest,'message',l.message,'kind',l.kind,'visit_date',l.visit_date,'consent',l.consent,'created_at',l.created_at,'source',l.source,'priority',l.priority,'requirements',l.requirements,'consent_provenance',l.consent_provenance);--> statement-breakpoint
CREATE FUNCTION apex.capture_crm_original() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.original_submission:=jsonb_build_object('name',NEW.name,'email',NEW.email,'phone',NEW.phone,'project_id',NEW.project_id,'unit_id',NEW.unit_id,'interest',NEW.interest,'message',NEW.message,'kind',NEW.kind,'visit_date',NEW.visit_date,'consent',NEW.consent,'created_at',NEW.created_at,'source',NEW.source,'priority',NEW.priority,'requirements',NEW.requirements,'consent_provenance',NEW.consent_provenance);
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER crm_original_received BEFORE INSERT ON apex.customer_submissions FOR EACH ROW EXECUTE FUNCTION apex.capture_crm_original();--> statement-breakpoint
CREATE FUNCTION apex.protect_crm_original() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.original_submission IS DISTINCT FROM OLD.original_submission THEN RAISE EXCEPTION 'Original inquiry is immutable' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER crm_original_immutable BEFORE UPDATE ON apex.customer_submissions FOR EACH ROW EXECUTE FUNCTION apex.protect_crm_original();
