-- Reference material is available for research and personal drafts without declaring
-- that its official source, eligibility rules or historical availability are verified.
ALTER TABLE admission_option
 ADD COLUMN staging_record_id BIGINT NULL,
 ADD CONSTRAINT fk_option_stage FOREIGN KEY(staging_record_id) REFERENCES staging_record(id),
 ADD UNIQUE KEY uk_option_source_row(data_version_id,staging_record_id);
