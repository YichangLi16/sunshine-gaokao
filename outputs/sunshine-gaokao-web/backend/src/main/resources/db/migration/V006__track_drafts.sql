CREATE TABLE track_draft (
  id CHAR(36) PRIMARY KEY,
  user_id BIGINT NOT NULL,
  target_year SMALLINT NOT NULL,
  track VARCHAR(24) NOT NULL,
  phase VARCHAR(24) NOT NULL,
  notice_id VARCHAR(120) NOT NULL,
  batch VARCHAR(100) NOT NULL,
  subject VARCHAR(24) NOT NULL,
  version INT NOT NULL,
  entry_count SMALLINT NOT NULL,
  payload_json JSON NOT NULL,
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_track_scope(user_id,target_year,track,phase,notice_id,batch,subject),
  FOREIGN KEY (user_id) REFERENCES sys_user(id) ON DELETE CASCADE
) ENGINE=InnoDB;
