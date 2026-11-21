ALTER TABLE audit_entries ADD COLUMN ip_address inet;
CREATE INDEX audit_entries_occurred_id_idx ON audit_entries (occurred_at DESC, id DESC);
