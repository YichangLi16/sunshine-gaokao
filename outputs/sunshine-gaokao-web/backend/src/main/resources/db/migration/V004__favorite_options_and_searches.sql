CREATE TABLE favorite_option (
 user_id BIGINT NOT NULL, target_year SMALLINT NOT NULL, option_id BIGINT NOT NULL,
 personal_note VARCHAR(500) NOT NULL DEFAULT '', revision CHAR(36) NOT NULL,
 created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 PRIMARY KEY(user_id,target_year,option_id),
 FOREIGN KEY(user_id) REFERENCES sys_user(id) ON DELETE CASCADE,
 FOREIGN KEY(option_id) REFERENCES admission_option(id)
) ENGINE=InnoDB;

CREATE TABLE saved_school_search (
 id CHAR(36) PRIMARY KEY, user_id BIGINT NOT NULL, target_year SMALLINT NOT NULL,
 name VARCHAR(60) NOT NULL, keyword VARCHAR(100) NOT NULL, subject VARCHAR(20) NOT NULL,
 province VARCHAR(40) NOT NULL, city VARCHAR(80) NOT NULL, ownership VARCHAR(32) NOT NULL,
 created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 UNIQUE KEY uk_saved_search_name(user_id,target_year,name),
 FOREIGN KEY(user_id) REFERENCES sys_user(id) ON DELETE CASCADE
) ENGINE=InnoDB;
