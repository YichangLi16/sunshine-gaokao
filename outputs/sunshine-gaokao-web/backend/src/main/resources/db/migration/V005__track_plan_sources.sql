-- Source allowlist for the read-only first-round catalog. A year in a filename
-- or an admission outcome alone must never create a first-round plan.
CREATE TABLE track_plan_source (
  target_year SMALLINT NOT NULL,
  track VARCHAR(16) NOT NULL,
  source_sha256 CHAR(64) NOT NULL,
  dataset_type VARCHAR(40) NOT NULL,
  parser_version VARCHAR(32) NOT NULL,
  layout VARCHAR(24) NOT NULL,
  PRIMARY KEY (target_year, track, source_sha256, parser_version),
  CHECK (track IN ('early','art','sport')),
  CHECK (layout IN ('PROVINCE_WORKBOOK','UNIVERSITY_PLAN'))
) ENGINE=InnoDB;

INSERT INTO track_plan_source VALUES
 (2026,'early','d5af92d53883aa7abb542ad646bddbcab564e62bd5479f7318f53a0edaf05e41','ENROLLMENT_PLAN','desktop-sections-v1','PROVINCE_WORKBOOK'),
 (2026,'art','efb5be8ba3160f46210899667370d7862cac9fea5eb2ec9bd5c4f2d42fe0acb3','ENROLLMENT_PLAN_PARTIAL','official-html-partial-v1','UNIVERSITY_PLAN');
