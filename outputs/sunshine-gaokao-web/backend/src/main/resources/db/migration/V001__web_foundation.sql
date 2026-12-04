CREATE TABLE IF NOT EXISTS sys_user (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, username VARCHAR(32) NOT NULL UNIQUE,
 password_hash VARCHAR(400) NOT NULL, role VARCHAR(16) NOT NULL DEFAULT 'STUDENT',
 status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE', created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 CHECK (role IN ('STUDENT','ADMIN')), CHECK (status IN ('ACTIVE','DISABLED'))
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS applicant_profile (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, user_id BIGINT NOT NULL, target_year SMALLINT NOT NULL,
 province_code CHAR(2) NOT NULL DEFAULT '21', version INT NOT NULL, display_name VARCHAR(32) NOT NULL,
 first_subject VARCHAR(16) NOT NULL, secondary_subjects JSON NOT NULL, rank_value INT NULL,
 rank_source VARCHAR(32) NOT NULL, preferences JSON NOT NULL, status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
 created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 UNIQUE KEY uk_profile_version(user_id,target_year,version), FOREIGN KEY(user_id) REFERENCES sys_user(id),
 CHECK(province_code='21'), CHECK(target_year BETWEEN 2017 AND 2035), CHECK(rank_value IS NULL OR rank_value>0)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS applicant_exam_score (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, profile_id BIGINT NOT NULL, component VARCHAR(32) NOT NULL,
 score DECIMAL(9,3) NULL, maximum_score DECIMAL(9,3) NOT NULL,
 UNIQUE KEY uk_score(profile_id,component), FOREIGN KEY(profile_id) REFERENCES applicant_profile(id),
 CHECK(score IS NULL OR (score>=0 AND score<=maximum_score))
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS source_record (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, sha256 CHAR(64) NOT NULL UNIQUE, title VARCHAR(300) NOT NULL,
 file_type VARCHAR(16) NOT NULL, bytes BIGINT NOT NULL, verification_status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
 official_url VARCHAR(1500) NULL, published_at TIMESTAMP NULL, first_available_at TIMESTAMP NULL,
 acquired_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS source_location (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, source_id BIGINT NOT NULL, original_path TEXT NOT NULL,
 path_hash CHAR(64) NOT NULL UNIQUE, FOREIGN KEY(source_id) REFERENCES source_record(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS import_batch (
 id CHAR(36) PRIMARY KEY, source_id BIGINT NOT NULL, parser_version VARCHAR(32) NOT NULL,
 dataset_type VARCHAR(40) NOT NULL, status VARCHAR(24) NOT NULL, row_count INT NOT NULL DEFAULT 0,
 rejected_count INT NOT NULL DEFAULT 0, report_json JSON NULL,
 created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 UNIQUE KEY uk_import_parser(source_id,parser_version), FOREIGN KEY(source_id) REFERENCES source_record(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS staging_record (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, import_id CHAR(36) NOT NULL, sheet_name VARCHAR(100) NOT NULL,
 source_row INT NOT NULL, admission_year SMALLINT NULL, subject VARCHAR(40) NULL, batch_name VARCHAR(100) NULL,
 school_code VARCHAR(40) NULL, school_name VARCHAR(300) NULL, major_code VARCHAR(80) NULL, major_name VARCHAR(500) NULL,
 raw_json JSON NOT NULL, issue_code VARCHAR(64) NULL,
 UNIQUE KEY uk_raw(import_id,sheet_name,source_row), KEY ix_stage_search(import_id,admission_year,subject),
 FOREIGN KEY(import_id) REFERENCES import_batch(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS data_version (
 id CHAR(36) PRIMARY KEY, version_label VARCHAR(80) NOT NULL UNIQUE, status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
 manifest_json JSON NOT NULL, created_by BIGINT NOT NULL, created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 FOREIGN KEY(created_by) REFERENCES sys_user(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS admission_option (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, data_version_id CHAR(36) NOT NULL, source_record_id BIGINT NOT NULL,
 target_year SMALLINT NOT NULL, province_code CHAR(2) NOT NULL DEFAULT '21', category VARCHAR(32) NOT NULL,
 education_level VARCHAR(32) NOT NULL, subject VARCHAR(32) NOT NULL, batch_code VARCHAR(64) NOT NULL,
 round_code VARCHAR(32) NOT NULL, school_code VARCHAR(40) NOT NULL, school_name VARCHAR(300) NOT NULL,
 major_code VARCHAR(80) NOT NULL, major_name VARCHAR(500) NOT NULL, plan_count INT NULL,
 requirement_text TEXT NULL, tuition_text VARCHAR(500) NULL, verification_status VARCHAR(24) NOT NULL,
 details_json JSON NOT NULL, KEY ix_option_query(data_version_id,target_year,subject,batch_code),
 FOREIGN KEY(data_version_id) REFERENCES data_version(id), FOREIGN KEY(source_record_id) REFERENCES source_record(id),
 CHECK(province_code='21'), CHECK(plan_count IS NULL OR plan_count>=0)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS volunteer_plan (
 id CHAR(36) PRIMARY KEY, user_id BIGINT NOT NULL, target_year SMALLINT NOT NULL, name VARCHAR(120) NOT NULL,
 context_json JSON NOT NULL, version INT NOT NULL DEFAULT 1, status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
 created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 KEY ix_plan_owner(user_id,target_year,updated_at), FOREIGN KEY(user_id) REFERENCES sys_user(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS plan_item (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, plan_id CHAR(36) NOT NULL, option_id BIGINT NOT NULL, position INT NOT NULL,
 parent_id BIGINT NULL, locked_content BOOLEAN NOT NULL DEFAULT FALSE, locked_position BOOLEAN NOT NULL DEFAULT FALSE,
 UNIQUE KEY uk_plan_option(plan_id,option_id), UNIQUE KEY uk_plan_position(plan_id,position),
 FOREIGN KEY(plan_id) REFERENCES volunteer_plan(id), FOREIGN KEY(option_id) REFERENCES admission_option(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS recommendation_snapshot (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, plan_id CHAR(36) NOT NULL, plan_version INT NOT NULL,
 profile_id BIGINT NULL, payload_json JSON NOT NULL, created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 UNIQUE KEY uk_snapshot(plan_id,plan_version), FOREIGN KEY(plan_id) REFERENCES volunteer_plan(id),
 FOREIGN KEY(profile_id) REFERENCES applicant_profile(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS audit_log (
 id BIGINT PRIMARY KEY AUTO_INCREMENT, actor_id BIGINT NULL, action VARCHAR(80) NOT NULL,
 entity_type VARCHAR(48) NOT NULL, entity_id VARCHAR(80) NULL, request_id CHAR(36) NULL,
 created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), KEY ix_audit_time(created_at)
) ENGINE=InnoDB;
