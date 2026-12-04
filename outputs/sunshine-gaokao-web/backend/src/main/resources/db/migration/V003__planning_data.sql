CREATE TABLE score_segment (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, target_year SMALLINT NOT NULL, subject VARCHAR(32) NOT NULL,
 score_low INT NOT NULL, score_high INT NOT NULL, segment_count INT NOT NULL,
 rank_low INT NOT NULL, rank_high INT NOT NULL, source_row_id BIGINT NOT NULL UNIQUE,
 FOREIGN KEY(source_row_id) REFERENCES staging_record(id), KEY ix_segment(target_year,subject,score_low),
 CHECK(score_low<=score_high), CHECK(rank_low<=rank_high), CHECK(segment_count>=0)
) ENGINE=InnoDB;
CREATE TABLE option_history (
 option_id BIGINT NOT NULL, history_year SMALLINT NOT NULL, lowest_score INT NULL,
 lowest_rank INT NOT NULL, source_row_id BIGINT NOT NULL, PRIMARY KEY(option_id,history_year),
 FOREIGN KEY(option_id) REFERENCES admission_option(id), FOREIGN KEY(source_row_id) REFERENCES staging_record(id)
) ENGINE=InnoDB;
CREATE TABLE option_context (
 option_id BIGINT PRIMARY KEY, province VARCHAR(40) NULL, city VARCHAR(80) NULL,
 ownership VARCHAR(32) NULL, discipline VARCHAR(80) NULL, charter_url TEXT NULL,
 source_row_id BIGINT NOT NULL, FOREIGN KEY(option_id) REFERENCES admission_option(id),
 FOREIGN KEY(source_row_id) REFERENCES staging_record(id)
) ENGINE=InnoDB;
ALTER TABLE volunteer_plan ADD COLUMN generation_json JSON NULL;
