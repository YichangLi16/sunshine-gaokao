-- 阳光高考志愿智能填报系统 数据库设计
-- MySQL 8.4 / InnoDB / utf8mb4；设计库，不覆盖现有开发库。
-- 按需求书4.2设计，逻辑集合拆分为关联表。服务层校验说明见随附设计说明。
SET NAMES utf8mb4;
SET time_zone='+00:00';
CREATE DATABASE IF NOT EXISTS `sunshine_gaokao_design` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE `sunshine_gaokao_design`;

-- 用户账号
CREATE TABLE `sys_user` (
  `user_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '稳定账号标识；API按十进制字符串传输，避免JavaScript整数精度损失。',
  `login_name` VARCHAR(64) NOT NULL COMMENT '登录标识，不要求必须采用手机号或电子邮箱。',
  `password_hash` VARCHAR(255) NOT NULL COMMENT '保存加盐密码散列及必要算法参数，不存明文、不在业务接口返回。',
  `role_code` VARCHAR(24) NOT NULL DEFAULT 'CANDIDATE' COMMENT '服务端控制角色，考生注册不能自行赋予管理权限。',
  `status` VARCHAR(24) NOT NULL DEFAULT 'ACTIVE' COMMENT '账号状态；注销完成与申请中分开。',
  `session_version` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '改密、停用及注销后递增，使旧会话按批准策略失效。',
  `failed_login_count` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '用于受控登录限流，不替代网关及分布式风控。',
  `locked_until` DATETIME(3) NULL DEFAULT NULL COMMENT '临时锁定截止时刻，统一UTC，空值表示无临时锁定。',
  `privacy_notice_version` VARCHAR(32) NULL DEFAULT NULL COMMENT '用户已确认的隐私告知版本，不代表同意发送完整档案给第三方。',
  `privacy_confirmed_at` DATETIME(3) NULL DEFAULT NULL COMMENT '对应隐私告知的确认时间，统一UTC。',
  `last_login_at` DATETIME(3) NULL DEFAULT NULL COMMENT '最近成功登录时间，不记录完整终端指纹或不必要位置。',
  `closed_at` DATETIME(3) NULL DEFAULT NULL COMMENT '注销完成时间；持久资料及备份残留按批准保留策略处理。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '服务端创建时间，统一UTC。',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '服务端最后更新时间，统一UTC。',
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uk_01_01` (`login_name`),
  CONSTRAINT `ck_01_01` CHECK (`role_code` IN ('CANDIDATE','ADMIN')),
  CONSTRAINT `ck_01_02` CHECK (`status` IN ('ACTIVE','DISABLED','CLOSING','CLOSED')),
  CONSTRAINT `ck_01_03` CHECK (`session_version` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='用户账号';

-- 报考档案版本
CREATE TABLE `applicant_profile` (
  `profile_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '某一不可变档案版本的标识，API按字符串传输。',
  `profile_key` VARCHAR(64) NOT NULL COMMENT '同一报考档案各版本共享的业务标识，不包含个人证件号码。',
  `profile_version` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '档案修改生成递增版本。',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '档案所属考生；所有私有访问校验归属。',
  `province_code` VARCHAR(12) NOT NULL COMMENT '报考省份代码，前导零保留。',
  `target_year` SMALLINT UNSIGNED NOT NULL COMMENT '目标招生年，须存在匹配年度规则，不固定为某一年。',
  `admission_category` VARCHAR(24) NOT NULL COMMENT '普通、艺术、体育等经年度配置批准的类别代码。',
  `level_code` VARCHAR(24) NULL DEFAULT NULL COMMENT '本科或高职专科等层次；不完整档案可暂缺。',
  `subject_category` VARCHAR(24) NOT NULL COMMENT '年度科类或首选科目对应的报名类别，不能仅依赖显示名称。',
  `first_subject_code` VARCHAR(24) NULL DEFAULT NULL COMMENT '适用模式的首选科目，按年度规则校验。',
  `status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT' COMMENT '资料不齐或相关位次冲突未解决时可保存DRAFT草稿，并记录原因，不标记为READY；保存草稿不代表资格通过或位次可用于有效推荐。',
  `missing_reason` VARCHAR(500) NULL DEFAULT NULL COMMENT '缺失或待核验字段原因，包括未解决位次冲突；不能以零分或零位次替代。',
  `self_reported_admission_state` VARCHAR(24) NOT NULL DEFAULT 'UNKNOWN' COMMENT '考生自报报名或录取状态；不等同官方核验结果。',
  `state_verification_level` VARCHAR(24) NOT NULL DEFAULT 'UNVERIFIED' COMMENT '记录上述状态的证据级别，默认未经官方核验。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '本档案版本创建时间，统一UTC。',
  PRIMARY KEY (`profile_id`),
  UNIQUE KEY `uk_02_01` (`profile_key`,`profile_version`),
  UNIQUE KEY `uk_02_02` (`profile_id`,`user_id`),
  KEY `ix_02_01` (`user_id`,`target_year`,`profile_version`),
  CONSTRAINT `ck_02_01` CHECK (`profile_version` > 0),
  CONSTRAINT `ck_02_02` CHECK (`status` IN ('DRAFT','READY','NEEDS_REVIEW','ARCHIVED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='报考档案版本';

-- 考生成绩记录
CREATE TABLE `applicant_exam_score` (
  `score_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '成绩行标识，API按字符串传输。',
  `profile_id` BIGINT UNSIGNED NOT NULL COMMENT '关联确定的档案版本。',
  `exam_code` VARCHAR(64) NOT NULL COMMENT '档案内的一次考试业务标识；同次考试的不同分量使用相同标识。',
  `exam_type` VARCHAR(32) NOT NULL COMMENT '文化考试、统考、校考或省际联考等经配置确认的考试类型。',
  `direction_code` VARCHAR(64) NULL DEFAULT NULL COMMENT '专业类别方向代码；不适用时为空，不用空值推断通用适用。',
  `component_code` VARCHAR(32) NOT NULL COMMENT '文化总分、专业分或具体单科分量；同分排序所需原始分量逐行保存。',
  `raw_score` DECIMAL(10,4) NULL DEFAULT NULL COMMENT '原始分，精度依原表核验；缺分与实际零分分开。',
  `full_score` DECIMAL(10,4) NULL DEFAULT NULL COMMENT '该次考试及分量的满分，不能跨考试套用。',
  `policy_bonus` DECIMAL(10,4) NULL DEFAULT NULL COMMENT '按对应规则可计入的政策加分；未知不能默认推断为0。',
  `counted_score` DECIMAL(10,4) NULL DEFAULT NULL COMMENT '按批准规则计入的成绩，不要求等于所有单科的简单求和。',
  `score_model_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '使用的综合分或计分模型版本；原始单科可不适用。',
  `rank_exact` INT UNSIGNED NULL DEFAULT NULL COMMENT '保存个人精确位次输入及来源，自报值可作为待核验输入保留，不把分数转换区间中点作为精确值。与同年度、同科类及适用成绩口径的区间冲突时保留两者并提示核对；未解决前可保存档案草稿，但不生成基于该位次的有效推荐。',
  `rank_min` INT UNSIGNED NULL DEFAULT NULL COMMENT '适用排序成绩的位次区间下界；有区间时与rank_max同时填写。',
  `rank_max` INT UNSIGNED NULL DEFAULT NULL COMMENT '位次区间上界；总人数已知时不得超过对应口径总人数。',
  `rank_source_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '位次或换算所用公开原表来源；个人自报应在verification_level标识。',
  `verification_level` VARCHAR(24) NOT NULL DEFAULT 'SELF_REPORTED' COMMENT '自报、待核验、已核验等证据级别，与资格三态分开；位次冲突未解决时标为待核验并记录原因，不因保存输入或点击确认而视为已解决。',
  `missing_reason` VARCHAR(500) NULL DEFAULT NULL COMMENT '成绩、满分或位次缺失及冲突的原因；位次冲突须关联保留的个人输入、换算区间与来源，供后续核对，不静默覆盖。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '本成绩版本写入时间，统一UTC。',
  `direction_key` VARCHAR(64) GENERATED ALWAYS AS (COALESCE(direction_code,'')) STORED COMMENT '方向为空时使用空串组成唯一键，避免NULL允许重复成绩。',
  PRIMARY KEY (`score_id`),
  UNIQUE KEY `uk_03_01` (`profile_id`,`exam_code`,`direction_key`,`component_code`),
  UNIQUE KEY `uk_03_02` (`score_id`,`profile_id`),
  KEY `ix_03_01` (`score_model_id`),
  KEY `ix_03_02` (`rank_source_id`),
  CONSTRAINT `ck_03_01` CHECK (`raw_score` >= 0),
  CONSTRAINT `ck_03_02` CHECK (`full_score` > 0),
  CONSTRAINT `ck_03_03` CHECK (`policy_bonus` >= 0),
  CONSTRAINT `ck_03_04` CHECK (`counted_score` >= 0),
  CONSTRAINT `ck_03_05` CHECK (`rank_exact` > 0),
  CONSTRAINT `ck_03_06` CHECK (`rank_min` > 0),
  CONSTRAINT `ck_03_07` CHECK ((rank_min IS NULL AND rank_max IS NULL) OR (rank_min IS NOT NULL AND rank_max IS NOT NULL AND rank_min>0 AND rank_max>=rank_min)),
  CONSTRAINT `ck_03_08` CHECK (raw_score IS NULL OR full_score IS NULL OR raw_score<=full_score)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='考生成绩记录';

-- 考生资格状态
CREATE TABLE `applicant_qualification` (
  `qualification_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '某项资格状态记录标识。',
  `profile_id` BIGINT UNSIGNED NOT NULL COMMENT '所属档案版本。',
  `path_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '该资格适用招生路径；通用档案资格可暂不指定。',
  `related_score_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '相关专业考试成绩，非空时必须属于同一档案。',
  `requirement_code` VARCHAR(64) NOT NULL COMMENT '专业考试合格、面试或其他必要条件代码，取值来自已审核规则。',
  `eligibility_state` VARCHAR(24) NOT NULL DEFAULT 'UNKNOWN' COMMENT '符合、不符合和待核验三态，留空或缺证据不能变为符合。',
  `verification_level` VARCHAR(24) NOT NULL DEFAULT 'SELF_REPORTED' COMMENT '自报、系统可核算或证据已核验等级，不代替官方认定。',
  `policy_rule_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '判断所依据的规则版本。',
  `evidence_source_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '可公开查验的资格依据；不保存不必要敏感原件。',
  `evidence_summary` VARCHAR(500) NULL DEFAULT NULL COMMENT '最小化的证据或缺口摘要，不写证件号码及完整健康记录。',
  `verified_by` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '执行授权复核的操作者。',
  `verified_at` DATETIME(3) NULL DEFAULT NULL COMMENT '最近复核时间，统一UTC。',
  `valid_until` DATETIME(3) NULL DEFAULT NULL COMMENT '依据明确期限时记录有效截止，不臆定资格永久有效。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '记录创建时间，统一UTC。',
  PRIMARY KEY (`qualification_id`),
  KEY `ix_04_01` (`profile_id`),
  KEY `ix_04_02` (`path_id`),
  KEY `ix_04_03` (`policy_rule_id`),
  KEY `ix_04_04` (`evidence_source_id`),
  KEY `ix_04_05` (`verified_by`),
  KEY `ix_04_06` (`related_score_id`,`profile_id`),
  CONSTRAINT `ck_04_01` CHECK (`eligibility_state` IN ('ELIGIBLE','INELIGIBLE','UNKNOWN'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='考生资格状态';

-- 个人偏好与收藏
CREATE TABLE `applicant_preference` (
  `preference_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '偏好或收藏行标识。',
  `user_id` BIGINT UNSIGNED NOT NULL COMMENT '所属考生。',
  `profile_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '按档案定制时关联，非空必须属于该用户。',
  `record_type` VARCHAR(24) NOT NULL COMMENT 'FILTER表示一份偏好配置，FAVORITE表示单个收藏。',
  `option_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '收藏类型必填；同一用户与选项去重；筛选配置类型不填。',
  `max_tuition` DECIMAL(12,2) NULL DEFAULT NULL COMMENT '可用学费资料下的上限偏好，不推算缺失学费。',
  `unknown_value_policy` VARCHAR(24) NOT NULL DEFAULT 'SHOW_UNKNOWN' COMMENT '未知偏好字段显示或排除方式，不改变资格未知的含义。',
  `preference_version` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '偏好修改版本，供推荐输入冻结与重现。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间，统一UTC。',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '最后修改时间，统一UTC。',
  PRIMARY KEY (`preference_id`),
  UNIQUE KEY `uk_05_01` (`user_id`,`option_id`),
  KEY `ix_05_01` (`option_id`),
  KEY `ix_05_02` (`profile_id`,`user_id`),
  CONSTRAINT `ck_05_01` CHECK (`record_type` IN ('FILTER','FAVORITE')),
  CONSTRAINT `ck_05_02` CHECK (`max_tuition` >= 0),
  CONSTRAINT `ck_05_03` CHECK (`preference_version` > 0),
  CONSTRAINT `ck_05_04` CHECK ((record_type='FAVORITE' AND option_id IS NOT NULL) OR (record_type='FILTER' AND option_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='个人偏好与收藏';

-- 院校版本
CREATE TABLE `institution` (
  `institution_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '院校版本行标识。',
  `institution_key` VARCHAR(64) NOT NULL COMMENT '跨版本稳定院校业务标识，映射须有审核证据。',
  `official_code` VARCHAR(32) NULL DEFAULT NULL COMMENT '来源所列院校代码，保留前导零；不假定各年招生码相同。',
  `name` VARCHAR(200) NOT NULL COMMENT '来源所列院校名称。',
  `province_code` VARCHAR(12) NULL DEFAULT NULL COMMENT '院校所在地省份代码，非报考省份。',
  `city_code` VARCHAR(24) NULL DEFAULT NULL COMMENT '有可靠来源的所在地市代码。',
  `institution_type` VARCHAR(32) NULL DEFAULT NULL COMMENT '院校类别或性质代码，按来源核验。',
  `ownership_code` VARCHAR(32) NULL DEFAULT NULL COMMENT '公办、民办等属性，无来源时留空。',
  `summary` TEXT NULL DEFAULT NULL COMMENT '经核验概况摘要，和官方原文区分。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '原始来源证据。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '所属不可变数据版本。',
  `verification_state` VARCHAR(24) NOT NULL DEFAULT 'PENDING' COMMENT '待核验、已核验或失效状态；未核验不能冒充官方确认。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '版本行入库时间，不代替来源首次可用时间。',
  PRIMARY KEY (`institution_id`),
  UNIQUE KEY `uk_06_01` (`institution_key`,`data_version_id`),
  UNIQUE KEY `uk_06_02` (`institution_id`,`data_version_id`),
  KEY `ix_06_01` (`name`),
  KEY `ix_06_02` (`source_id`),
  KEY `ix_06_03` (`data_version_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='院校版本';

-- 专业版本
CREATE TABLE `major` (
  `major_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '专业版本行标识。',
  `major_key` VARCHAR(64) NOT NULL COMMENT '跨版本稳定专业业务标识，未确认映射时不得串联历史。',
  `official_code` VARCHAR(32) NULL DEFAULT NULL COMMENT '来源专业代码，按字符串保存前导零。',
  `name` VARCHAR(200) NOT NULL COMMENT '来源专业名称。',
  `level_code` VARCHAR(24) NULL DEFAULT NULL COMMENT '本科或专科等适用层次，依来源配置。',
  `category_code` VARCHAR(32) NULL DEFAULT NULL COMMENT '有来源的专业目录类别。',
  `direction_code` VARCHAR(64) NULL DEFAULT NULL COMMENT '专业方向代码，不能凭缺省值合并方向。',
  `original_name` VARCHAR(200) NULL DEFAULT NULL COMMENT '历史或原文件名称，保留映射前原值。',
  `mapping_state` VARCHAR(24) NOT NULL DEFAULT 'PENDING' COMMENT '待映射、已核验或不可映射等状态。',
  `summary` TEXT NULL DEFAULT NULL COMMENT '专业说明摘要，不由模型补造招生事实。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '专业资料来源。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '所属不可变版本。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '版本行创建时间，统一UTC。',
  PRIMARY KEY (`major_id`),
  UNIQUE KEY `uk_07_01` (`major_key`,`data_version_id`),
  UNIQUE KEY `uk_07_02` (`major_id`,`data_version_id`),
  KEY `ix_07_01` (`name`),
  KEY `ix_07_02` (`source_id`),
  KEY `ix_07_03` (`data_version_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='专业版本';

-- 年度招生路径
CREATE TABLE `admission_path` (
  `path_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '某个版本内的完整招生路径标识。',
  `province_code` VARCHAR(12) NOT NULL COMMENT '招生适用省份代码。',
  `admission_year` SMALLINT UNSIGNED NOT NULL COMMENT '适用招生年，不取来源发布日期年份代替。',
  `admission_category` VARCHAR(24) NOT NULL COMMENT '经该年配置核验的普通、艺术、体育等类别。',
  `level_code` VARCHAR(24) NOT NULL COMMENT '本科、高职专科等层次代码。',
  `subject_category` VARCHAR(24) NOT NULL COMMENT '物理、历史或对应制度下的科类代码，不跨类自动兼报。',
  `batch_code` VARCHAR(32) NOT NULL COMMENT '年度批次代码，不以名称作为跨年稳定键。',
  `round_code` VARCHAR(32) NOT NULL COMMENT '首轮或某次征集的独立轮次代码，不默认所有路径均为首轮。',
  `admission_type` VARCHAR(32) NOT NULL COMMENT '普通、专项或其他已核验招生类型。',
  `direction_code` VARCHAR(64) NULL DEFAULT NULL COMMENT '艺术体育等需区分的专业方向，不适用时为空。',
  `score_model_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '该路径允许使用的分数模型版本，缺失时不能伪装计算就绪。',
  `policy_rule_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '主要志愿结构及准入规则版本，额外规则由版本清单关联。',
  `window_start` DATETIME(3) NULL DEFAULT NULL COMMENT '官方填报窗口起点，统一UTC并按来源时区转换；未知不猜测。',
  `window_end` DATETIME(3) NULL DEFAULT NULL COMMENT '该轮窗口终点，边界包含性由规则明确。',
  `capability_state` VARCHAR(24) NOT NULL DEFAULT 'PENDING' COMMENT '待资料、可查询、可校验、可推荐等能力状态，非全省笼统开关。',
  `missing_requirements` JSON NULL DEFAULT NULL COMMENT '该路径尚缺数据、规则或验收证据清单。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '路径存在、时间及适用范围的官方来源。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '发布版本；完整路径上下文在版本内联合唯一。',
  `direction_key` VARCHAR(64) GENERATED ALWAYS AS (COALESCE(direction_code,'')) STORED COMMENT '方向为空时参与完整招生路径唯一键。',
  PRIMARY KEY (`path_id`),
  UNIQUE KEY `uk_08_01` (`data_version_id`,`province_code`,`admission_year`,`admission_category`,`level_code`,`subject_category`,`batch_code`,`round_code`,`admission_type`,`direction_key`),
  UNIQUE KEY `uk_08_02` (`path_id`,`data_version_id`),
  KEY `ix_08_01` (`admission_year`,`province_code`,`admission_category`,`subject_category`,`batch_code`,`round_code`),
  KEY `ix_08_02` (`score_model_id`),
  KEY `ix_08_03` (`policy_rule_id`),
  KEY `ix_08_04` (`source_id`),
  CONSTRAINT `ck_08_01` CHECK (window_start IS NULL OR window_end IS NULL OR window_end>window_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='年度招生路径';

-- 年度实际招生选项
CREATE TABLE `admission_option` (
  `option_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '年度招生选项标识，API按字符串传输。',
  `path_id` BIGINT UNSIGNED NOT NULL COMMENT '完整年度类别批次及轮次上下文。',
  `institution_id` BIGINT UNSIGNED NOT NULL COMMENT '对应已核验院校版本。',
  `major_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '专业类选项必填；允许的院校父项可为空。',
  `raw_school_code` VARCHAR(32) NULL DEFAULT NULL COMMENT '该年该路径原始院校招生码，保留前导零。',
  `raw_major_code` VARCHAR(32) NULL DEFAULT NULL COMMENT '该年该路径原始专业招生码，保留前导零。',
  `original_name` VARCHAR(300) NOT NULL COMMENT '招生原表中可定位的名称，不用归一化名替代原文。',
  `campus_code` VARCHAR(64) NULL DEFAULT NULL COMMENT '明确的校区标识，无来源不推定为主校区。',
  `direction_code` VARCHAR(64) NULL DEFAULT NULL COMMENT '该选项的具体专业或考试方向。',
  `cooperation_type` VARCHAR(32) NULL DEFAULT NULL COMMENT '中外合作等区别条件，未知时显式保留空值。',
  `unit_type` VARCHAR(24) NOT NULL COMMENT '院校父项、专业子项或专业加学校单层单元，须符合路径结构。',
  `subject_rule_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '必须指向SUBJECT类型且上下文匹配的选科规则版本。',
  `other_conditions` TEXT NULL DEFAULT NULL COMMENT '章程中的必要报考限制，机器可核与人工核验条件分开解释。',
  `verification_state` VARCHAR(24) NOT NULL DEFAULT 'PENDING' COMMENT '当年招生确认状态；仅有选科要求不标为实际招生已确认。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '当年实际选项的来源。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '所属不可变数据版本，选项联合业务键在版本内唯一。',
  `school_code_key` VARCHAR(32) GENERATED ALWAYS AS (COALESCE(raw_school_code,'')) STORED COMMENT '规范空值组成招生选项唯一业务键，不修改原始代码。',
  `major_code_key` VARCHAR(32) GENERATED ALWAYS AS (COALESCE(raw_major_code,'')) STORED COMMENT '规范空值组成招生选项唯一业务键，不修改原始代码。',
  `campus_key` VARCHAR(64) GENERATED ALWAYS AS (COALESCE(campus_code,'')) STORED COMMENT '规范空值组成招生选项唯一业务键，不修改原始代码。',
  `direction_key` VARCHAR(64) GENERATED ALWAYS AS (COALESCE(direction_code,'')) STORED COMMENT '规范空值组成招生选项唯一业务键，不修改原始代码。',
  `cooperation_key` VARCHAR(32) GENERATED ALWAYS AS (COALESCE(cooperation_type,'')) STORED COMMENT '规范空值组成招生选项唯一业务键，不修改原始代码。',
  PRIMARY KEY (`option_id`),
  UNIQUE KEY `uk_09_01` (`path_id`,`institution_id`,`school_code_key`,`major_code_key`,`campus_key`,`direction_key`,`cooperation_key`,`unit_type`),
  UNIQUE KEY `uk_09_02` (`option_id`,`path_id`,`data_version_id`),
  KEY `ix_09_01` (`institution_id`,`path_id`),
  KEY `ix_09_02` (`major_id`,`path_id`),
  KEY `ix_09_03` (`subject_rule_id`),
  KEY `ix_09_04` (`source_id`),
  KEY `ix_09_05` (`data_version_id`),
  KEY `ix_09_06` (`path_id`,`data_version_id`),
  KEY `ix_09_07` (`institution_id`,`data_version_id`),
  KEY `ix_09_08` (`major_id`,`data_version_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='年度实际招生选项';

-- 年度与征集招生计划
CREATE TABLE `enrollment_plan` (
  `enrollment_plan_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '计划版本行标识。',
  `option_id` BIGINT UNSIGNED NOT NULL COMMENT '实际招生选项。',
  `path_id` BIGINT UNSIGNED NOT NULL COMMENT '本计划所属独立轮次，必须与选项上下文一致。',
  `plan_kind` VARCHAR(24) NOT NULL COMMENT '首轮计划、征集剩余或调整计划，不混同口径。',
  `planned_count` INT UNSIGNED NULL DEFAULT NULL COMMENT '来源明确的该口径计划数；未知不补0。',
  `remaining_count` INT UNSIGNED NULL DEFAULT NULL COMMENT '本轮实际剩余计划，仅来源明确提供时填写。REMAINING类型形成征集候选时必须有本字段及本轮来源证据，不借用首轮planned_count。',
  `tuition` DECIMAL(12,2) NULL DEFAULT NULL COMMENT '来源明确的费用数值；不同收费单位通过tuition_unit区分。',
  `tuition_unit` VARCHAR(32) NULL DEFAULT NULL COMMENT '每学年等原文收费单位，不假定所有数据同单位。',
  `duration_years` DECIMAL(4,1) NULL DEFAULT NULL COMMENT '明确的学制，未提供时留空。',
  `language_requirement` VARCHAR(200) NULL DEFAULT NULL COMMENT '来源原文语种条件，不能将空值解释为不限。',
  `other_conditions` TEXT NULL DEFAULT NULL COMMENT '该计划附带限制与备注，留存原意。',
  `missing_reason` VARCHAR(500) NULL DEFAULT NULL COMMENT '计划、费用等字段缺失或未发布原因。',
  `available_at` DATETIME(3) NULL DEFAULT NULL COMMENT '这份计划首次可公开取得的时点；未知时不能用于严格历史回放。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '对应轮次计划公告或原表来源。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '发布版本；同选项、路径与计划口径在版本内唯一。',
  PRIMARY KEY (`enrollment_plan_id`),
  UNIQUE KEY `uk_10_01` (`option_id`,`path_id`,`plan_kind`,`data_version_id`),
  KEY `ix_10_01` (`path_id`),
  KEY `ix_10_02` (`source_id`),
  KEY `ix_10_03` (`data_version_id`),
  KEY `ix_10_04` (`option_id`,`path_id`,`data_version_id`),
  CONSTRAINT `ck_10_01` CHECK (`plan_kind` IN ('INITIAL','REMAINING','REVISION')),
  CONSTRAINT `ck_10_02` CHECK (`tuition` >= 0),
  CONSTRAINT `ck_10_03` CHECK (`duration_years` > 0),
  CONSTRAINT `ck_10_04` CHECK (plan_kind <> 'REMAINING' OR remaining_count IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='年度与征集招生计划';

-- 历史投档与录取记录
CREATE TABLE `admission_record` (
  `record_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '历史结果版本行标识。',
  `path_id` BIGINT UNSIGNED NOT NULL COMMENT '结果所属年份、类别、层次、科类、批次和轮次。',
  `institution_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '已核验的院校版本映射，未映射不强行补齐。',
  `major_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '专业级结果的已核验映射，院校级可不适用。',
  `raw_school_code` VARCHAR(32) NULL DEFAULT NULL COMMENT '原文件院校码，前导零保留。',
  `raw_major_code` VARCHAR(32) NULL DEFAULT NULL COMMENT '原文件专业码，前导零保留。',
  `original_name` VARCHAR(300) NOT NULL COMMENT '原表院校、专业或单元名称，便于追溯行记录。',
  `result_metric_type` VARCHAR(32) NOT NULL COMMENT '控制线、院校投档、专业录取或征集结果等已批准口径。',
  `record_granularity` VARCHAR(24) NOT NULL COMMENT '院校、专业、专业组或其他原表粒度，计算前必须匹配。',
  `score_model_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '结果使用的文化或综合分模型；不可用时不跨模型比较。',
  `min_score` DECIMAL(10,4) NULL DEFAULT NULL COMMENT '该口径最低成绩，空值原因单列。',
  `avg_score` DECIMAL(10,4) NULL DEFAULT NULL COMMENT '仅原来源明确提供时使用的平均分。',
  `cutoff_rank_exact` INT UNSIGNED NULL DEFAULT NULL COMMENT '最低成绩对应的精确位次，通常数值较大；不是最好名次。若与原表或换算区间冲突须进入复核，不能静默择一。',
  `cutoff_rank_min` INT UNSIGNED NULL DEFAULT NULL COMMENT '最低成绩换算位次区间下界，不冒充精确名次。',
  `cutoff_rank_max` INT UNSIGNED NULL DEFAULT NULL COMMENT '位次区间上界；上下界须同时存在，不能以中点替代精确位次。',
  `rank_basis_source_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '位次换算所用同年同模型的一分一段或其他可靠原表。',
  `admitted_count` INT UNSIGNED NULL DEFAULT NULL COMMENT '该口径实际人数，未提供时不补0。',
  `comparability_state` VARCHAR(24) NOT NULL DEFAULT 'PENDING' COMMENT '待审核、可比、不可比等状态，不依据名称相同直接认定可比。',
  `missing_reason` VARCHAR(500) NULL DEFAULT NULL COMMENT '无实际结果、缺失、口径冲突或不可比较原因。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '历史结果原来源。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '不可变结果版本；完整上下文及原单元联合去重。',
  `record_key` CHAR(64) NOT NULL COMMENT '完整结果上下文和原始单元规范串的SHA-256，包含路径、原院校专业代码、原名称、结果口径、粒度及模型；用于同版本去重。',
  PRIMARY KEY (`record_id`),
  UNIQUE KEY `uk_11_01` (`data_version_id`,`record_key`),
  KEY `ix_11_01` (`path_id`,`institution_id`,`major_id`,`result_metric_type`),
  KEY `ix_11_02` (`institution_id`),
  KEY `ix_11_03` (`major_id`),
  KEY `ix_11_04` (`score_model_id`),
  KEY `ix_11_05` (`rank_basis_source_id`),
  KEY `ix_11_06` (`source_id`),
  CONSTRAINT `ck_11_01` CHECK (`min_score` >= 0),
  CONSTRAINT `ck_11_02` CHECK (`avg_score` >= 0),
  CONSTRAINT `ck_11_03` CHECK (`cutoff_rank_exact` > 0),
  CONSTRAINT `ck_11_04` CHECK (`cutoff_rank_min` > 0),
  CONSTRAINT `ck_11_05` CHECK ((cutoff_rank_min IS NULL AND cutoff_rank_max IS NULL) OR (cutoff_rank_min IS NOT NULL AND cutoff_rank_max IS NOT NULL AND cutoff_rank_min>0 AND cutoff_rank_max>=cutoff_rank_min))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='历史投档与录取记录';

-- 一分一段与位次区间
CREATE TABLE `score_segment` (
  `segment_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '分段版本行标识。',
  `province_code` VARCHAR(12) NOT NULL COMMENT '该表适用省份。',
  `admission_year` SMALLINT UNSIGNED NOT NULL COMMENT '原表适用招生年。',
  `admission_category` VARCHAR(24) NOT NULL COMMENT '原表招生类别，不混用普通、艺术及体育。',
  `subject_category` VARCHAR(24) NOT NULL COMMENT '原表科类或排序类别。',
  `direction_code` VARCHAR(64) NULL DEFAULT NULL COMMENT '表中需要细分的专业方向，未知不认定通用。',
  `score_model_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '对应文化分或综合分模型，按来源明确适用范围。',
  `segment_score` DECIMAL(10,4) NOT NULL COMMENT '分数段值，精度与原表一致。',
  `segment_count` INT UNSIGNED NULL DEFAULT NULL COMMENT '该分数段人数，缺失与真实0区分。',
  `cumulative_count` INT UNSIGNED NULL DEFAULT NULL COMMENT '累计人数；按原表方向检查单调性。',
  `rank_min` INT UNSIGNED NULL DEFAULT NULL COMMENT '可可靠推导时的位次区间下界。',
  `rank_max` INT UNSIGNED NULL DEFAULT NULL COMMENT '同分位次区间上界；不跨表、跨年或跨模型转换。',
  `calculation_basis` VARCHAR(500) NULL DEFAULT NULL COMMENT '累计人数口径及区间推导说明，不用未经核验中点。',
  `missing_reason` VARCHAR(500) NULL DEFAULT NULL COMMENT '分段人数或区间不可用的具体原因。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '对应原表来源。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '同版本内完整上下文与分数段联合唯一。',
  `direction_key` VARCHAR(64) GENERATED ALWAYS AS (COALESCE(direction_code,'')) STORED COMMENT '空方向规范键，仅用于去重。',
  `model_key` BIGINT UNSIGNED GENERATED ALWAYS AS (COALESCE(score_model_id,0)) STORED COMMENT '缺少模型时使用0构成唯一键，不表示真实分数模型。',
  PRIMARY KEY (`segment_id`),
  UNIQUE KEY `uk_12_01` (`data_version_id`,`province_code`,`admission_year`,`admission_category`,`subject_category`,`direction_key`,`model_key`,`segment_score`),
  KEY `ix_12_01` (`admission_year`,`subject_category`,`segment_score`),
  KEY `ix_12_02` (`score_model_id`),
  KEY `ix_12_03` (`source_id`),
  CONSTRAINT `ck_12_01` CHECK (`segment_score` >= 0),
  CONSTRAINT `ck_12_02` CHECK (`rank_min` > 0),
  CONSTRAINT `ck_12_03` CHECK ((rank_min IS NULL AND rank_max IS NULL) OR (rank_min IS NOT NULL AND rank_max IS NOT NULL AND rank_min>0 AND rank_max>=rank_min)),
  CONSTRAINT `ck_12_04` CHECK (segment_count IS NULL OR cumulative_count IS NULL OR cumulative_count>=segment_count),
  CONSTRAINT `ck_12_05` CHECK (rank_max IS NULL OR cumulative_count IS NULL OR rank_max<=cumulative_count)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='一分一段与位次区间';

-- 选科与年度政策规则
CREATE TABLE `policy_rule` (
  `rule_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '不可变规则版本行标识。',
  `rule_key` VARCHAR(64) NOT NULL COMMENT '同一逻辑规则跨版本业务标识。',
  `rule_version` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '审核发布后不可原位改写。',
  `rule_type` VARCHAR(24) NOT NULL COMMENT '选科要求、志愿结构、准入或时间等明确规则类型。',
  `province_code` VARCHAR(12) NOT NULL COMMENT '规则适用省份。',
  `effective_from_year` SMALLINT UNSIGNED NOT NULL COMMENT '规则起始适用招生年，不以发布时间替代。',
  `effective_to_year` SMALLINT UNSIGNED NULL DEFAULT NULL COMMENT '仅来源明确连续适用时填写；为空不代表对未来年自动生效。',
  `scope_expression` JSON NOT NULL COMMENT '限定类别、层次、科类、批次、轮次、方向和招生类型的明确适用表达式。',
  `original_text` TEXT NOT NULL COMMENT '官方原文关键规则，摘要不得覆盖原文。',
  `subject_expression` JSON NULL DEFAULT NULL COMMENT '解析后的科目且、或及数量逻辑；无法可靠解析时保持待核验。',
  `unit_type` VARCHAR(24) NULL DEFAULT NULL COMMENT 'STRUCTURE类型的志愿单元和父子层级定义。',
  `max_items` INT UNSIGNED NULL DEFAULT NULL COMMENT '当前层级数量上限；不写固定辽宁数量作为全局默认。',
  `adjustment_rule` JSON NULL DEFAULT NULL COMMENT '允许调剂的路径、层级和选项，专业平行单层不得出现无效调剂。',
  `status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT' COMMENT '同一上下文冲突规则不得同时发布。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '规则官方来源及发布日期、首次可用时间。',
  `reviewer_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '业务审核操作者；发布前必须完成授权审核。',
  `reviewed_at` DATETIME(3) NULL DEFAULT NULL COMMENT '最近审核时间，统一UTC。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '规则所属不可变发布版本。',
  PRIMARY KEY (`rule_id`),
  UNIQUE KEY `uk_13_01` (`rule_key`,`rule_version`),
  KEY `ix_13_01` (`source_id`),
  KEY `ix_13_02` (`reviewer_id`),
  KEY `ix_13_03` (`data_version_id`),
  CONSTRAINT `ck_13_01` CHECK (`rule_version` > 0),
  CONSTRAINT `ck_13_02` CHECK (`rule_type` IN ('SUBJECT','STRUCTURE','ELIGIBILITY','WINDOW')),
  CONSTRAINT `ck_13_03` CHECK (`max_items` > 0),
  CONSTRAINT `ck_13_04` CHECK (`status` IN ('DRAFT','VALIDATED','PUBLISHED','DISABLED')),
  CONSTRAINT `ck_13_05` CHECK (rule_type <> 'SUBJECT' OR subject_expression IS NOT NULL),
  CONSTRAINT `ck_13_06` CHECK (rule_type <> 'STRUCTURE' OR (unit_type IS NOT NULL AND max_items IS NOT NULL)),
  CONSTRAINT `ck_13_07` CHECK (effective_to_year IS NULL OR effective_to_year>=effective_from_year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='选科与年度政策规则';

-- 分数公式与排序模型
CREATE TABLE `score_model` (
  `score_model_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '模型版本行标识。',
  `model_key` VARCHAR(64) NOT NULL COMMENT '同模型跨版本业务标识。',
  `model_version` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '公式、舍入或同分规则变更后增加版本。',
  `model_name` VARCHAR(200) NOT NULL COMMENT '可供用户理解的计分模型名称，不暗示录取保证。',
  `province_code` VARCHAR(12) NOT NULL COMMENT '适用省份。',
  `admission_year` SMALLINT UNSIGNED NOT NULL COMMENT '核验适用招生年。',
  `scope_expression` JSON NOT NULL COMMENT '明确类别、层次、科类、批次、轮次、考试类型与方向范围。',
  `formula_expression` TEXT NULL DEFAULT NULL COMMENT '受限、可审计的确定性公式，不执行客户端代码或任意脚本。',
  `input_schema` JSON NOT NULL COMMENT '逐项定义文化分、加分、专业分、满分及必需同分字段的名称、类型和单位。',
  `bonus_policy` JSON NULL DEFAULT NULL COMMENT '加分计入范围和来源条件，未知不擅自采用。',
  `rounding_mode` VARCHAR(32) NOT NULL DEFAULT 'UNCONFIRMED' COMMENT '舍入、截断或其他官方规则；未确认时不能擅自解释保留小数位。',
  `decimal_places` TINYINT UNSIGNED NULL DEFAULT NULL COMMENT '经核验的显示或计算精度，不设固定生产政策默认值。',
  `tie_break_fields` JSON NULL DEFAULT NULL COMMENT '有顺序和升降方向的同分比较字段数组，缺字段时提示排序未完整。',
  `test_result` JSON NULL DEFAULT NULL COMMENT '批准夹具、边界与适用范围测试结果及证据标识。',
  `status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT' COMMENT '草稿、已核验、已发布或停用状态。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '公式及排序规则来源。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '不可变模型版本所属数据版本。',
  PRIMARY KEY (`score_model_id`),
  UNIQUE KEY `uk_14_01` (`model_key`,`model_version`),
  KEY `ix_14_01` (`source_id`),
  KEY `ix_14_02` (`data_version_id`),
  CONSTRAINT `ck_14_01` CHECK (`model_version` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='分数公式与排序模型';

-- 跨路径兼报规则
CREATE TABLE `compatibility_rule` (
  `compatibility_rule_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '兼报规则版本行标识。',
  `rule_key` VARCHAR(64) NOT NULL COMMENT '同一兼报规则的稳定业务标识。',
  `rule_version` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '变更后生成新版本，不原位覆盖旧快照引用。',
  `province_code` VARCHAR(12) NOT NULL COMMENT '适用省份。',
  `admission_year` SMALLINT UNSIGNED NOT NULL COMMENT '适用招生年。',
  `left_path_expression` JSON NOT NULL COMMENT '左侧路径或互斥组选择条件，含必要轮次。',
  `right_path_expression` JSON NOT NULL COMMENT '右侧完整路径条件，不只比较批次名称。',
  `relation_type` VARCHAR(24) NOT NULL COMMENT '允许兼报、互斥或条件式关系。',
  `condition_expression` JSON NULL DEFAULT NULL COMMENT '条件式关系中的科类、首选科目、资格或已录取限制。',
  `verification_requirement` VARCHAR(200) NULL DEFAULT NULL COMMENT '状态须官方核验或允许明确自报的依据要求。',
  `original_text` TEXT NOT NULL COMMENT '官方关系原文及例外说明。',
  `status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT' COMMENT '未核验规则不能发布为确定关系。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '官方互斥或兼报关系依据。',
  `reviewer_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '授权审核者。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '所属不可变版本。',
  PRIMARY KEY (`compatibility_rule_id`),
  UNIQUE KEY `uk_15_01` (`rule_key`,`rule_version`),
  KEY `ix_15_01` (`source_id`),
  KEY `ix_15_02` (`reviewer_id`),
  KEY `ix_15_03` (`data_version_id`),
  CONSTRAINT `ck_15_01` CHECK (`rule_version` > 0),
  CONSTRAINT `ck_15_02` CHECK (`relation_type` IN ('COMPATIBLE','EXCLUSIVE','CONDITIONAL')),
  CONSTRAINT `ck_15_03` CHECK (relation_type <> 'CONDITIONAL' OR condition_expression IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='跨路径兼报规则';

-- 推荐与草案生成参数
CREATE TABLE `recommendation_parameter` (
  `parameter_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '参数版本行标识。',
  `parameter_key` VARCHAR(64) NOT NULL COMMENT '同一参数集跨版本业务标识。',
  `parameter_version` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '阈值、样本或分配规则变化后递增。',
  `province_code` VARCHAR(12) NOT NULL COMMENT '参数适用省份。',
  `admission_year` SMALLINT UNSIGNED NOT NULL COMMENT '参数适用年，不自动沿用到未来年。',
  `scope_expression` JSON NOT NULL COMMENT '类别、层次、方向、模型与路径适用范围。',
  `basis_method` VARCHAR(64) NOT NULL COMMENT '经批准的确定性基准方法及指标语义。',
  `history_window` JSON NOT NULL COMMENT '可用历史年份及异常、计划变化和不可比记录处理规则。',
  `minimum_valid_years` TINYINT UNSIGNED NULL DEFAULT NULL COMMENT '最少可比样本年数，未经批准不得擅设生产阈值。',
  `threshold_config` JSON NULL DEFAULT NULL COMMENT '各风险层级边界、等号归属、位次数值方向及区间跨档处理。',
  `draft_strategy` JSON NULL DEFAULT NULL COMMENT '按风险倾向的目标配比、整数分配、缺口及稳定排序策略。',
  `unit_count_rule` JSON NOT NULL COMMENT '目标数量按路径志愿单元和父子层级计算的规则。',
  `test_result` JSON NULL DEFAULT NULL COMMENT '合成夹具、边界与批准证据；不把合成结果当真实录取效果。',
  `status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT' COMMENT '草稿、验证、发布和停用状态。',
  `reviewer_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '批准业务参数的授权操作者。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '所属不可变参数版本。',
  PRIMARY KEY (`parameter_id`),
  UNIQUE KEY `uk_16_01` (`parameter_key`,`parameter_version`),
  KEY `ix_16_01` (`reviewer_id`),
  KEY `ix_16_02` (`data_version_id`),
  CONSTRAINT `ck_16_01` CHECK (`parameter_version` > 0),
  CONSTRAINT `ck_16_02` CHECK (`minimum_valid_years` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='推荐与草案生成参数';

-- 来源证据与原始文件
CREATE TABLE `source_record` (
  `source_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '来源证据标识。',
  `publisher` VARCHAR(200) NOT NULL COMMENT '原发布机构或可核验主体。',
  `title` VARCHAR(300) NOT NULL COMMENT '原网页或原表标题。',
  `source_kind` VARCHAR(24) NOT NULL COMMENT '官方原发、核验转载或其他来源类型，不以域名后缀自动认证。',
  `verified_url` VARCHAR(2048) NULL DEFAULT NULL COMMENT '经主体及重定向核验的官方入口；没有网址不构造链接。',
  `publish_date` DATE NULL DEFAULT NULL COMMENT '来源实际发布日期，未知不得伪造。',
  `effective_year` SMALLINT UNSIGNED NULL DEFAULT NULL COMMENT '原文适用招生年；多年度范围由适用说明明确。',
  `available_at` DATETIME(3) NULL DEFAULT NULL COMMENT '资料首次可取得的证据时点；缺失时严格历史回放应排除或注明不足。',
  `fetched_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '系统实际获取时间，统一UTC，不代替首次可用时间。',
  `verified_at` DATETIME(3) NULL DEFAULT NULL COMMENT '来源主体及内容最近核验时间。',
  `verification_state` VARCHAR(24) NOT NULL DEFAULT 'PENDING' COMMENT '待核验、已核验、失效或已撤回等状态。',
  `original_filename` VARCHAR(255) NULL DEFAULT NULL COMMENT '留存文件原名，不依据文件名假定省份或覆盖范围。',
  `file_storage_key` VARCHAR(500) NULL DEFAULT NULL COMMENT '受控存储对象标识，不直接暴露内部路径或长期下载凭证。',
  `file_hash` CHAR(64) NULL DEFAULT NULL COMMENT '原件SHA-256摘要，用于核对文件身份。',
  `content_hash` CHAR(64) NULL DEFAULT NULL COMMENT '留存网页或结构化正文摘要，辅助发现来源变更。',
  `provenance_note` TEXT NULL DEFAULT NULL COMMENT '适用地区、字段口径、备注、授权范围和首次可用证据说明。',
  `withdrawal_state` VARCHAR(24) NOT NULL DEFAULT 'NORMAL' COMMENT '正常、一般纠错或严重撤回；严重撤回影响存量方案使用提示。',
  PRIMARY KEY (`source_id`),
  KEY `ix_17_01` (`file_hash`),
  KEY `ix_17_02` (`effective_year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='来源证据与原始文件';

-- 院校与院系官方站点
CREATE TABLE `official_site` (
  `site_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '官方导航条目标识。',
  `institution_id` BIGINT UNSIGNED NOT NULL COMMENT '有证据关联的院校版本。',
  `department_name` VARCHAR(200) NULL DEFAULT NULL COMMENT '院系名称；校级站点可不适用。',
  `site_title` VARCHAR(200) NOT NULL COMMENT '用户可辨识的站点或招生入口名称。',
  `url` VARCHAR(2048) NOT NULL COMMENT '待核验或已核验地址，不允许由模型编造。',
  `site_kind` VARCHAR(24) NOT NULL COMMENT '学校、招生或院系入口类型。',
  `verification_state` VARCHAR(24) NOT NULL DEFAULT 'PENDING' COMMENT '待核验、已核验或失效状态。',
  `evidence_source_id` BIGINT UNSIGNED NOT NULL COMMENT '学校或院系主体关系与官方性证据。',
  `verified_by` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '授权核验操作者。',
  `verified_at` DATETIME(3) NULL DEFAULT NULL COMMENT '最近核验时间，统一UTC。',
  `last_checked_at` DATETIME(3) NULL DEFAULT NULL COMMENT '最近可达性检查时间，不等同官方主体核验。',
  `redirect_note` VARCHAR(500) NULL DEFAULT NULL COMMENT '主体变化、异常跳转和复核结果。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '导航条目版本，保持历史引用可追溯。',
  PRIMARY KEY (`site_id`),
  KEY `ix_18_01` (`institution_id`,`site_kind`),
  KEY `ix_18_02` (`evidence_source_id`),
  KEY `ix_18_03` (`verified_by`),
  KEY `ix_18_04` (`data_version_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='院校与院系官方站点';

-- 历史实体与口径映射
CREATE TABLE `entity_mapping` (
  `mapping_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '映射版本行标识。',
  `mapping_type` VARCHAR(24) NOT NULL COMMENT '说明映射对象类型，不能仅凭名称自动映射。根据类型强制检查对应目标字段非空，其他不适用目标字段不得错填。',
  `source_path_id` BIGINT UNSIGNED NOT NULL COMMENT '原记录完整年度类别与轮次口径。',
  `raw_school_code` VARCHAR(32) NULL DEFAULT NULL COMMENT '原始院校招生码，保留前导零。',
  `raw_major_code` VARCHAR(32) NULL DEFAULT NULL COMMENT '原始专业招生码，保留前导零。',
  `original_name` VARCHAR(300) NOT NULL COMMENT '映射前的原表名称。',
  `target_institution_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '院校映射目标版本，类型及存在性须校验。',
  `target_major_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '专业映射目标版本，不适用时为空。',
  `target_option_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '实际招生选项映射目标，需匹配校区、方向和类型。',
  `comparability_state` VARCHAR(24) NOT NULL DEFAULT 'PENDING' COMMENT '可比、不可比或待核验，不确认时不拼接趋势。',
  `change_reason` VARCHAR(500) NOT NULL COMMENT '更名、合并、代码变化或不准予合并的原因。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '映射证据来源。',
  `reviewer_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '人工审核操作者，发布前需有授权审核证据。',
  `reviewed_at` DATETIME(3) NULL DEFAULT NULL COMMENT '审核时间，统一UTC。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '映射版本；历史重现使用冻结版本而非最新映射。',
  PRIMARY KEY (`mapping_id`),
  KEY `ix_19_01` (`source_path_id`),
  KEY `ix_19_02` (`target_institution_id`),
  KEY `ix_19_03` (`target_major_id`),
  KEY `ix_19_04` (`target_option_id`),
  KEY `ix_19_05` (`source_id`),
  KEY `ix_19_06` (`reviewer_id`),
  KEY `ix_19_07` (`data_version_id`),
  CONSTRAINT `ck_19_01` CHECK (`mapping_type` IN ('INSTITUTION','MAJOR','OPTION')),
  CONSTRAINT `ck_19_02` CHECK ((mapping_type='INSTITUTION' AND target_institution_id IS NOT NULL AND target_major_id IS NULL AND target_option_id IS NULL) OR (mapping_type='MAJOR' AND target_institution_id IS NULL AND target_major_id IS NOT NULL AND target_option_id IS NULL) OR (mapping_type='OPTION' AND target_institution_id IS NULL AND target_major_id IS NULL AND target_option_id IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='历史实体与口径映射';

-- 数据导入批次
CREATE TABLE `import_batch` (
  `import_batch_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '导入批次标识。',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '本批原文件及来源，文件标识和哈希存于来源实体。',
  `operator_id` BIGINT UNSIGNED NOT NULL COMMENT '授权导入管理员。',
  `request_id` VARCHAR(64) NOT NULL COMMENT '导入幂等请求标识，重试不重复创建有效批次。',
  `status` VARCHAR(24) NOT NULL DEFAULT 'UPLOADED' COMMENT '已上传、解析、待处理、校验通过、失败或已发布等状态。',
  `mapping_config` JSON NOT NULL COMMENT '逐列映射、类型转换和空值处理配置。',
  `mapping_version` VARCHAR(32) NOT NULL COMMENT '字段映射配置版本，不随重用而失去来源。',
  `row_count` INT UNSIGNED NULL DEFAULT NULL COMMENT '完成解析后原始行数，解析前未知不补0。',
  `valid_count` INT UNSIGNED NULL DEFAULT NULL COMMENT '通过校验的有效行数。',
  `error_count` INT UNSIGNED NULL DEFAULT NULL COMMENT '错误行或错误项数量，报告应注明计数口径。',
  `quality_report_key` VARCHAR(500) NULL DEFAULT NULL COMMENT '受控错误及质量报告存储标识，可定位原行和字段。',
  `coverage_report` JSON NULL DEFAULT NULL COMMENT '按年份、类别、批次、数据类型及字段的实际覆盖统计。',
  `failure_reason` VARCHAR(1000) NULL DEFAULT NULL COMMENT '脱敏失败原因，不泄露数据库连接信息或密钥。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '批次创建时间，统一UTC。',
  `completed_at` DATETIME(3) NULL DEFAULT NULL COMMENT '解析校验完成时间，失败也须明确终态。',
  PRIMARY KEY (`import_batch_id`),
  UNIQUE KEY `uk_20_01` (`request_id`),
  KEY `ix_20_01` (`source_id`),
  KEY `ix_20_02` (`operator_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='数据导入批次';

-- 数据发布版本
CREATE TABLE `data_version` (
  `version_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '发布包内部标识。',
  `version_code` VARCHAR(64) NOT NULL COMMENT '可展示、可追踪的发布版本号。',
  `parent_version_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '前序或派生版本，初始包可为空。',
  `scope_key` VARCHAR(500) NOT NULL COMMENT '发布范围规范键，含必要地区、年份、类别、层次、批次、轮次与方向。同范围活动包唯一性须在数据库约束或受控锁与事务中可靠保证，不能仅依赖界面检查。',
  `status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT' COMMENT '草稿、已验证、已发布或已撤回等状态。',
  `is_active` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '同发布范围仅一个活动包；切换在事务中与状态校验完成。',
  `schema_version` VARCHAR(32) NOT NULL COMMENT '本包字段结构和解释契约版本，供迁移及重现审计。',
  `version_manifest` JSON NOT NULL COMMENT '不可变清单，列出各数据实体、规则、映射、模型及参数的版本行标识和摘要。',
  `content_hash` CHAR(64) NOT NULL COMMENT '发布包或规范清单的SHA-256摘要，发布后不可变。',
  `quality_result` JSON NOT NULL COMMENT '质量门禁、覆盖范围及未解决但获准接受的问题证据。',
  `published_by` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '授权发布操作者，正式发布时必填。',
  `published_at` DATETIME(3) NULL DEFAULT NULL COMMENT '实际系统发布时间，不能倒填为资料首次公开时间。',
  `change_reason` VARCHAR(1000) NOT NULL COMMENT '发布、纠错或回滚理由；操作事件另入审计。',
  `withdrawal_state` VARCHAR(24) NOT NULL DEFAULT 'NORMAL' COMMENT '一般纠错与严重撤回分开，影响旧快照展示和导出。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '包建立时间，统一UTC。',
  `active_scope_key` VARCHAR(500) GENERATED ALWAYS AS (CASE WHEN is_active=1 THEN scope_key ELSE NULL END) STORED COMMENT '仅活动包生成范围键，用唯一索引保证同一发布范围只有一个活动包。',
  PRIMARY KEY (`version_id`),
  UNIQUE KEY `uk_21_01` (`version_code`),
  UNIQUE KEY `uk_21_02` (`active_scope_key`),
  KEY `ix_21_01` (`parent_version_id`),
  KEY `ix_21_02` (`published_by`),
  CONSTRAINT `ck_21_01` CHECK (`is_active` IN (0,1)),
  CONSTRAINT `ck_21_02` CHECK (is_active=0 OR (status='PUBLISHED' AND published_by IS NOT NULL AND published_at IS NOT NULL AND withdrawal_state='NORMAL')),
  CONSTRAINT `ck_21_03` CHECK (status <> 'PUBLISHED' OR (published_by IS NOT NULL AND published_at IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='数据发布版本';

-- 推荐与方案冻结快照
CREATE TABLE `recommendation_snapshot` (
  `snapshot_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '不可变推荐或保存快照标识。',
  `owner_id` BIGINT UNSIGNED NOT NULL COMMENT '私有快照所属用户。',
  `profile_id` BIGINT UNSIGNED NOT NULL COMMENT '使用的档案版本，必须属于该用户。',
  `path_id` BIGINT UNSIGNED NOT NULL COMMENT '使用的完整年度路径。',
  `recommendation_as_of` DATETIME(3) NOT NULL COMMENT '推荐资料截止时点，统一UTC；排除当时未知的最终结果和事后修订。',
  `playback_mode` VARCHAR(24) NOT NULL COMMENT '当前推荐、严格历史回放及事后资料复盘分开标识。',
  `data_version_id` BIGINT UNSIGNED NOT NULL COMMENT '所用主数据发布包，不读取未冻结的最新数据。',
  `parameter_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '已批准推荐及草案参数；缺失时不得伪造风险分层。',
  `algorithm_version` VARCHAR(64) NOT NULL COMMENT '确定性筛选、计算及排序实现版本。',
  `schema_version` VARCHAR(32) NOT NULL COMMENT '快照结构和计算契约版本。',
  `version_manifest` JSON NOT NULL COMMENT '冻结数据、规则、映射、分数模型、兼报规则、参数及代码版本与摘要。',
  `input_snapshot` JSON NOT NULL COMMENT '冻结成绩、位次输入及冲突状态、选科、资格、偏好、目标数量、两种锁定状态及对应父级内位置的最小必要输入，不包含密码或密钥；未解决的冲突位次不得参与基于该位次的有效推荐计算。',
  `result_snapshot` JSON NOT NULL COMMENT '冻结有序候选或方案条目、三态资格、风险指标、使用年份、来源及缺口，引用现有实体并保存历史值。',
  `time_filter_evidence` JSON NOT NULL COMMENT '列出采用和排除的资料、首次可用证据及排除理由，缺时间证据不声称严格回放。',
  `request_id` VARCHAR(64) NOT NULL COMMENT '生成幂等与审计关联标识。',
  `usability_state` VARCHAR(24) NOT NULL DEFAULT 'REVIEW_REQUIRED' COMMENT '待复核、可用、历史审计或严重撤回影响状态，不等于官方可填报认定。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '实际生成时刻，与历史推荐时点分别保存。',
  PRIMARY KEY (`snapshot_id`),
  UNIQUE KEY `uk_22_01` (`owner_id`,`request_id`),
  UNIQUE KEY `uk_22_02` (`snapshot_id`,`owner_id`,`profile_id`,`path_id`),
  KEY `ix_22_01` (`path_id`),
  KEY `ix_22_02` (`data_version_id`),
  KEY `ix_22_03` (`parameter_id`),
  KEY `ix_22_04` (`profile_id`,`owner_id`),
  CONSTRAINT `ck_22_01` CHECK (`playback_mode` IN ('CURRENT','STRICT_REPLAY','REVIEW_ONLY'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='推荐与方案冻结快照';

-- 志愿方案与生成状态
CREATE TABLE `volunteer_plan` (
  `plan_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '方案标识，API按字符串传输。',
  `owner_id` BIGINT UNSIGNED NOT NULL COMMENT '私有方案所属考生。',
  `title` VARCHAR(200) NOT NULL COMMENT '方案名称，须做输入与输出安全处理。',
  `path_id` BIGINT UNSIGNED NOT NULL COMMENT '固定年度、类别、层次、科类、批次及轮次，不混排其他路径。',
  `profile_id` BIGINT UNSIGNED NOT NULL COMMENT '方案绑定的档案版本。',
  `scenario_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '本次报考场景根节点，同一用户及目标年。',
  `plan_set_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '同时采用或互斥备选集合节点，必须位于上述场景下。',
  `plan_version` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '保存时比较客户端旧版本并在事务中递增，拒绝陈旧写入。',
  `current_snapshot_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '当前已确认保存的冻结快照。非空时快照必须与方案所有者、档案和路径一致。',
  `preview_snapshot_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '待用户复核的生成预览，取消不改变当前快照。只允许同用户、同档案和同路径预览。',
  `status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT' COMMENT '草稿、校验通过、需复核或已归档，不表示已向官方提交。',
  `target_count` INT UNSIGNED NULL DEFAULT NULL COMMENT '按该路径志愿单元计算的目标数量，不得超过已批准上限。',
  `risk_preference` VARCHAR(32) NULL DEFAULT NULL COMMENT '考生选择的风险倾向，实际配比由已版本化参数解释。',
  `parameter_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '本次草案策略、整数分配及去重规则版本。',
  `generation_version` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '每次新预览任务递增，取消或失败不当作已确认保存。',
  `generation_status` VARCHAR(24) NOT NULL DEFAULT 'NOT_STARTED' COMMENT '未开始、生成中、预览就绪、部分生成、冲突、失败、已确认或已取消。',
  `generation_request_id` VARCHAR(64) NULL DEFAULT NULL COMMENT '生成任务幂等标识，超时后可查询处理结果。',
  `generation_issues` JSON NULL DEFAULT NULL COMMENT '缺口、失效锁定、互斥及候选不足原因，不能为凑数加入不合格项。',
  `last_save_request_id` VARCHAR(64) NULL DEFAULT NULL COMMENT '最近保存请求标识；历史处理结果通过受控幂等记录或审计保持可查询。',
  `copy_from_plan_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '复制来源，复制创建新方案且需重新检查路径适用性。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间，统一UTC。',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '最近成功提交时间，未确认保存不得更新为成功状态。',
  PRIMARY KEY (`plan_id`),
  UNIQUE KEY `uk_23_01` (`owner_id`,`generation_request_id`),
  UNIQUE KEY `uk_23_02` (`owner_id`,`last_save_request_id`),
  UNIQUE KEY `uk_23_03` (`plan_id`,`owner_id`),
  KEY `ix_23_01` (`owner_id`,`updated_at`),
  KEY `ix_23_02` (`path_id`),
  KEY `ix_23_03` (`parameter_id`),
  KEY `ix_23_04` (`profile_id`,`owner_id`),
  KEY `ix_23_05` (`current_snapshot_id`,`owner_id`,`profile_id`,`path_id`),
  KEY `ix_23_06` (`preview_snapshot_id`,`owner_id`,`profile_id`,`path_id`),
  KEY `ix_23_07` (`scenario_id`,`owner_id`),
  KEY `ix_23_08` (`plan_set_id`,`scenario_id`),
  KEY `ix_23_09` (`copy_from_plan_id`,`owner_id`),
  CONSTRAINT `ck_23_01` CHECK (`plan_version` > 0),
  CONSTRAINT `ck_23_02` CHECK (`target_count` > 0),
  CONSTRAINT `ck_23_03` CHECK (plan_set_id IS NULL OR scenario_id IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='志愿方案与生成状态';

-- 父子方案条目与锁定
CREATE TABLE `plan_item` (
  `item_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '方案条目标识。',
  `plan_id` BIGINT UNSIGNED NOT NULL COMMENT '所属方案，必须校验所有者及并发版本。',
  `parent_item_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '院校父项下的专业子项；同方案、无环且层级符合规则。',
  `item_level` VARCHAR(24) NOT NULL COMMENT '院校父项、专业子项或单层专业加学校项。',
  `option_id` BIGINT UNSIGNED NOT NULL COMMENT '实际招生选项，需与方案完整路径一致。',
  `within_parent_order` INT UNSIGNED NOT NULL COMMENT '同方案、同父项序号唯一连续；根层空父键同样执行服务端唯一校验。is_position_locked=1时保留当前父级及其当前位置；无法同时维持固定位置、合法容量和连续序号时报告冲突，不静默挪位。',
  `adjustment_choice` VARCHAR(24) NULL DEFAULT NULL COMMENT '仅规则允许的父级或相应层级保存服从或不服从，禁止以默认值代替考生选择。',
  `eligibility_state` VARCHAR(24) NOT NULL DEFAULT 'UNKNOWN' COMMENT '系统可核条件三态，不替代官方资格认定。',
  `qualification_evidence` JSON NULL DEFAULT NULL COMMENT '关联applicant_qualification的标识、所用规则及核验级别，逐项校验引用。',
  `risk_group` VARCHAR(24) NOT NULL DEFAULT 'INSUFFICIENT_DATA' COMMENT '冲、稳、保、区间跨档或资料不足；无验证不输出录取概率。',
  `evidence_years` JSON NULL DEFAULT NULL COMMENT '实际参与可比统计的年份数组，缺年不补0。',
  `computed_metrics` JSON NULL DEFAULT NULL COMMENT '确定性计算指标及单位、位次区间与不确定性，不存模型编造数字。',
  `is_locked` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '锁定志愿：保留条目对应的学校和专业，不被自动替换或删除，但允许调整顺序；失效锁定须提示并阻止非法确认。',
  `is_position_locked` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '锁定位置：同时保留该志愿与当前父级内的位置；生成及增删排序不得静默改写。位置超出目标容量或与规则冲突时要求处理，不自动解除锁定或挪位。',
  `validation_issues` JSON NULL DEFAULT NULL COMMENT '条目级硬错误和建议提示，分别标识严重性与来源。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '条目创建时间，统一UTC。',
  `parent_order_key` BIGINT UNSIGNED GENERATED ALWAYS AS (COALESCE(parent_item_id,0)) STORED COMMENT '根层使用0组成位置唯一键，保证根条目也不能重复占位。',
  PRIMARY KEY (`item_id`),
  UNIQUE KEY `uk_24_01` (`item_id`,`plan_id`),
  UNIQUE KEY `uk_24_02` (`plan_id`,`option_id`),
  UNIQUE KEY `uk_24_03` (`plan_id`,`parent_order_key`,`within_parent_order`),
  KEY `ix_24_01` (`option_id`),
  KEY `ix_24_02` (`parent_item_id`,`plan_id`),
  CONSTRAINT `ck_24_01` CHECK (`within_parent_order` > 0),
  CONSTRAINT `ck_24_02` CHECK (`eligibility_state` IN ('ELIGIBLE','INELIGIBLE','UNKNOWN')),
  CONSTRAINT `ck_24_03` CHECK (`is_locked` IN (0,1)),
  CONSTRAINT `ck_24_04` CHECK (`is_position_locked` IN (0,1)),
  CONSTRAINT `ck_24_05` CHECK (is_position_locked=0 OR is_locked=1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='父子方案条目与锁定';

-- 报考场景与方案集合
CREATE TABLE `plan_scenario` (
  `scenario_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '场景或集合节点标识。',
  `owner_id` BIGINT UNSIGNED NOT NULL COMMENT '所属考生。',
  `parent_scenario_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '根场景为空，集合指向同用户同年的场景，禁止成环。',
  `node_type` VARCHAR(24) NOT NULL COMMENT '区分场景根、同时采用集合及互斥备选集合。',
  `title` VARCHAR(200) NOT NULL COMMENT '场景或集合名称。',
  `province_code` VARCHAR(12) NOT NULL COMMENT '适用省份。',
  `admission_year` SMALLINT UNSIGNED NOT NULL COMMENT '该场景目标招生年，子节点和关联方案须一致。',
  `compatibility_state` VARCHAR(24) NOT NULL DEFAULT 'UNKNOWN' COMMENT '当前兼报校验无冲突、存在冲突或待核验，不等于官方批准。',
  `conflict_detail` JSON NULL DEFAULT NULL COMMENT '冲突方案、路径、轮次及官方规则原因，不擅自删除方案。',
  `scenario_version` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '方案集合成员或状态变化的并发版本。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间，统一UTC。',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '最近成功更新时间，统一UTC。',
  PRIMARY KEY (`scenario_id`),
  UNIQUE KEY `uk_25_01` (`scenario_id`,`owner_id`),
  UNIQUE KEY `uk_25_02` (`scenario_id`,`parent_scenario_id`),
  UNIQUE KEY `uk_25_03` (`scenario_id`,`owner_id`,`province_code`,`admission_year`),
  KEY `ix_25_01` (`owner_id`),
  KEY `ix_25_02` (`parent_scenario_id`,`owner_id`,`province_code`,`admission_year`),
  CONSTRAINT `ck_25_01` CHECK (`node_type` IN ('SCENARIO','SIMULTANEOUS_SET','ALTERNATIVE_SET')),
  CONSTRAINT `ck_25_02` CHECK (`compatibility_state` IN ('CLEAR','CONFLICT','UNKNOWN')),
  CONSTRAINT `ck_25_03` CHECK (`scenario_version` > 0),
  CONSTRAINT `ck_25_04` CHECK ((node_type='SCENARIO' AND parent_scenario_id IS NULL) OR (node_type<>'SCENARIO' AND parent_scenario_id IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='报考场景与方案集合';

-- 智能问答与来源引用
CREATE TABLE `qa_record` (
  `qa_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '问答记录标识。',
  `owner_id` BIGINT UNSIGNED NOT NULL COMMENT '私有问答所属用户。',
  `path_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '问题适用年份及类别路径，不明确时不能冒充当前政策结论。',
  `question_minimized` TEXT NOT NULL COMMENT '第三方调用前最小化并脱敏的问题，不默认发送姓名或联系方式。',
  `answer` TEXT NULL DEFAULT NULL COMMENT '回答文本，区分来源事实、规则解释与一般说明。',
  `answer_origin` VARCHAR(24) NOT NULL COMMENT '模型辅助、本地资料或降级答复，非数字推荐算法标识。',
  `provider_request_id` VARCHAR(128) NULL DEFAULT NULL COMMENT '模型服务返回的追踪号，不含密钥。',
  `provider_model` VARCHAR(100) NULL DEFAULT NULL COMMENT '实际调用的模型标识及版本，不在客户端硬编码为永久事实。',
  `duration_ms` INT UNSIGNED NULL DEFAULT NULL COMMENT '本次后端调用实际耗时，用于观察建议超时基线。',
  `quota_usage` JSON NULL DEFAULT NULL COMMENT '提供方实际返回的必要用量，不虚构费用或长期价格。',
  `status` VARCHAR(24) NOT NULL DEFAULT 'PENDING' COMMENT '进行中、成功、证据不足、超时、限额或失败等终态。',
  `failure_code` VARCHAR(64) NULL DEFAULT NULL COMMENT '可对用户解释的脱敏错误码，不返回内部堆栈。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '问答创建时间，统一UTC。',
  `retention_until` DATETIME(3) NULL DEFAULT NULL COMMENT '按批准保留策略计算；期限未确认不臆定固定数值。',
  PRIMARY KEY (`qa_id`),
  KEY `ix_26_01` (`owner_id`,`created_at`),
  KEY `ix_26_02` (`path_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='智能问答与来源引用';

-- 操作审计日志
CREATE TABLE `audit_log` (
  `audit_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '审计事件标识。',
  `actor_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '操作者；系统自动任务可为空并由actor_type标识。',
  `actor_type` VARCHAR(24) NOT NULL COMMENT '明确人工与系统事件，不虚构系统用户身份。',
  `operation_code` VARCHAR(64) NOT NULL COMMENT '登录安全、发布、回滚、改权或方案写入等操作代码。',
  `object_type` VARCHAR(64) NOT NULL COMMENT '被操作实体表名，取本数据字典批准集合或受控身份组件对象类型。',
  `object_id` VARCHAR(64) NULL DEFAULT NULL COMMENT '多态逻辑引用：按object_type解析对应主键；不是跨表物理外键，必要时记录已删除对象的历史标识。',
  `request_id` VARCHAR(64) NOT NULL COMMENT '后端请求、导入或模型调用追踪标识。',
  `version_before` VARCHAR(64) NULL DEFAULT NULL COMMENT '操作前业务或发布版本号。',
  `version_after` VARCHAR(64) NULL DEFAULT NULL COMMENT '操作后版本号，失败不得伪造成功版本。',
  `version_diff` JSON NULL DEFAULT NULL COMMENT '最小必要且脱敏的差异摘要，不保存密码哈希、密钥或完整敏感正文。',
  `result_code` VARCHAR(32) NOT NULL COMMENT '成功、拒绝或失败结果代码。',
  `reason` VARCHAR(1000) NULL DEFAULT NULL COMMENT '授权依据、变更理由或脱敏失败摘要。',
  `occurred_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '服务器事件时刻，统一UTC。',
  `retention_until` DATETIME(3) NULL DEFAULT NULL COMMENT '按已批准安全审计保留策略计算，普通用户不能自行清理。',
  PRIMARY KEY (`audit_id`),
  KEY `ix_27_01` (`actor_id`,`occurred_at`),
  KEY `ix_27_02` (`request_id`),
  KEY `ix_27_03` (`object_type`,`object_id`),
  CONSTRAINT `ck_27_01` CHECK (`actor_type` IN ('USER','SYSTEM')),
  CONSTRAINT `ck_27_02` CHECK ((actor_type='USER' AND actor_id IS NOT NULL) OR (actor_type='SYSTEM' AND actor_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='操作审计日志';

-- 政策与系统公告
CREATE TABLE `announcement` (
  `announcement_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '公告标识。',
  `title` VARCHAR(300) NOT NULL COMMENT '公告标题，不增加无来源的官方结论。',
  `summary` TEXT NOT NULL COMMENT '本系统编辑摘要，明确区别于原始官方正文。',
  `announcement_type` VARCHAR(24) NOT NULL COMMENT '政策、数据更新或系统公告类型。',
  `source_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '政策公告必填官方来源；纯系统维护公告可不适用。',
  `path_id` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '只对明确路径生效时关联，不明确不能推定所有路径适用。',
  `effective_year` SMALLINT UNSIGNED NULL DEFAULT NULL COMMENT '政策适用招生年，非公告发布年默认替代。',
  `status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT' COMMENT '草稿、已发布、已撤下或已过期状态。',
  `valid_from` DATETIME(3) NULL DEFAULT NULL COMMENT '公告显示或生效起点，按来源与批准策略区分说明。',
  `valid_until` DATETIME(3) NULL DEFAULT NULL COMMENT '失效或停止当前提示的时点，未知不表示政策永远适用。',
  `published_by` BIGINT UNSIGNED NULL DEFAULT NULL COMMENT '授权发布者，正式发布时必填。',
  `published_at` DATETIME(3) NULL DEFAULT NULL COMMENT '本系统实际发布时间，与来源发布日期分开。',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '创建时间，统一UTC。',
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '最后编辑时间；历史修订及操作者进入审计。',
  PRIMARY KEY (`announcement_id`),
  KEY `ix_28_01` (`status`,`effective_year`,`valid_from`),
  KEY `ix_28_02` (`source_id`),
  KEY `ix_28_03` (`path_id`),
  KEY `ix_28_04` (`published_by`),
  CONSTRAINT `ck_28_01` CHECK (`announcement_type` IN ('POLICY','DATA_UPDATE','SYSTEM')),
  CONSTRAINT `ck_28_02` CHECK (announcement_type <> 'POLICY' OR source_id IS NOT NULL),
  CONSTRAINT `ck_28_03` CHECK (status <> 'PUBLISHED' OR (published_by IS NOT NULL AND published_at IS NOT NULL)),
  CONSTRAINT `ck_28_04` CHECK (valid_from IS NULL OR valid_until IS NULL OR valid_until>=valid_from)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='政策与系统公告';

-- 档案再选科目
CREATE TABLE `applicant_subject` (
  `profile_id` BIGINT UNSIGNED NOT NULL COMMENT '所属不可变档案版本',
  `subject_code` VARCHAR(24) NOT NULL COMMENT '单个再选科目代码',
  PRIMARY KEY (`profile_id`,`subject_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='档案再选科目';

-- 偏好地区
CREATE TABLE `preference_region` (
  `preference_id` BIGINT UNSIGNED NOT NULL COMMENT '所属偏好配置',
  `region_code` VARCHAR(24) NOT NULL COMMENT '偏好地区的单个值',
  PRIMARY KEY (`preference_id`,`region_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='偏好地区';

-- 偏好专业关键词
CREATE TABLE `preference_major` (
  `preference_id` BIGINT UNSIGNED NOT NULL COMMENT '所属偏好配置',
  `major_keyword` VARCHAR(200) NOT NULL COMMENT '偏好专业关键词的单个值',
  PRIMARY KEY (`preference_id`,`major_keyword`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='偏好专业关键词';

-- 偏好排除选项
CREATE TABLE `preference_exclusion` (
  `preference_id` BIGINT UNSIGNED NOT NULL COMMENT '所属偏好配置',
  `option_id` BIGINT UNSIGNED NOT NULL COMMENT '偏好排除选项的单个值',
  PRIMARY KEY (`preference_id`,`option_id`),
  KEY `ix_32_01` (`option_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='偏好排除选项';

-- 偏好院校属性
CREATE TABLE `preference_attribute` (
  `preference_id` BIGINT UNSIGNED NOT NULL COMMENT '所属偏好配置',
  `attribute_code` VARCHAR(32) NOT NULL COMMENT '批准的属性键，如OWNERSHIP',
  `attribute_value` VARCHAR(100) NOT NULL COMMENT '该属性的单个目标值，如PUBLIC',
  PRIMARY KEY (`preference_id`,`attribute_code`,`attribute_value`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='偏好院校属性';

-- 院校历史名与别名
CREATE TABLE `institution_alias` (
  `institution_id` BIGINT UNSIGNED NOT NULL COMMENT '所属院校版本',
  `alias_name` VARCHAR(200) NOT NULL COMMENT '单个有依据的院校别名',
  PRIMARY KEY (`institution_id`,`alias_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='院校历史名与别名';

-- 发布版本导入批次
CREATE TABLE `data_version_import` (
  `version_id` BIGINT UNSIGNED NOT NULL COMMENT '所属数据发布版本',
  `import_batch_id` BIGINT UNSIGNED NOT NULL COMMENT '关联数据导入批次',
  PRIMARY KEY (`version_id`,`import_batch_id`),
  KEY `ix_35_01` (`import_batch_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='发布版本导入批次';

-- 发布版本来源
CREATE TABLE `data_version_source` (
  `version_id` BIGINT UNSIGNED NOT NULL COMMENT '所属数据发布版本',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '关联来源证据与原始文件',
  PRIMARY KEY (`version_id`,`source_id`),
  KEY `ix_36_01` (`source_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='发布版本来源';

-- 报考场景兼报依据
CREATE TABLE `plan_scenario_rule` (
  `scenario_id` BIGINT UNSIGNED NOT NULL COMMENT '所属报考场景与方案集合',
  `compatibility_rule_id` BIGINT UNSIGNED NOT NULL COMMENT '关联跨路径兼报规则',
  PRIMARY KEY (`scenario_id`,`compatibility_rule_id`),
  KEY `ix_37_01` (`compatibility_rule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='报考场景兼报依据';

-- 问答引用来源
CREATE TABLE `qa_source` (
  `qa_id` BIGINT UNSIGNED NOT NULL COMMENT '所属智能问答与来源引用',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '关联来源证据与原始文件',
  PRIMARY KEY (`qa_id`,`source_id`),
  KEY `ix_38_01` (`source_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='问答引用来源';

-- 来源文件位置
CREATE TABLE `source_location` (
  `location_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '位置记录标识',
  `source_id` BIGINT UNSIGNED NOT NULL COMMENT '原件来源',
  `storage_key` VARCHAR(500) NOT NULL COMMENT '受控文件或存储位置标识',
  `location_hash` CHAR(64) NOT NULL COMMENT '规范位置标识的SHA-256',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '登记时间，UTC',
  PRIMARY KEY (`location_id`),
  UNIQUE KEY `uk_39_01` (`location_hash`),
  KEY `ix_39_01` (`source_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='来源文件位置';

-- 导入原始行暂存
CREATE TABLE `staging_record` (
  `staging_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '暂存行标识',
  `import_batch_id` BIGINT UNSIGNED NOT NULL COMMENT '所属导入批次',
  `sheet_name` VARCHAR(100) NOT NULL COMMENT '原工作表或附件分区',
  `source_row` INT UNSIGNED NOT NULL COMMENT '原表行号',
  `admission_year` SMALLINT UNSIGNED NULL DEFAULT NULL COMMENT '识别的招生年',
  `subject_category` VARCHAR(40) NULL DEFAULT NULL COMMENT '识别的科类',
  `school_code` VARCHAR(40) NULL DEFAULT NULL COMMENT '原院校代码，保留前导零',
  `major_code` VARCHAR(80) NULL DEFAULT NULL COMMENT '原专业代码，保留前导零',
  `raw_payload` JSON NOT NULL COMMENT '不可覆盖的原行字段对象',
  `issue_code` VARCHAR(64) NULL DEFAULT NULL COMMENT '解析或校验问题码',
  `issue_message` VARCHAR(1000) NULL DEFAULT NULL COMMENT '问题定位与说明',
  PRIMARY KEY (`staging_id`),
  UNIQUE KEY `uk_40_01` (`import_batch_id`,`sheet_name`,`source_row`),
  KEY `ix_40_01` (`import_batch_id`,`admission_year`,`subject_category`),
  CONSTRAINT `ck_40_01` CHECK (source_row > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='导入原始行暂存';

-- 方案保存版本
CREATE TABLE `plan_revision` (
  `plan_id` BIGINT UNSIGNED NOT NULL COMMENT '所属方案',
  `plan_version` INT UNSIGNED NOT NULL COMMENT '本次成功保存的版本号',
  `snapshot_id` BIGINT UNSIGNED NOT NULL COMMENT '该版本的不可变快照',
  `save_request_id` VARCHAR(64) NOT NULL COMMENT '保存幂等标识',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) COMMENT '保存完成时间，UTC',
  PRIMARY KEY (`plan_id`,`plan_version`),
  UNIQUE KEY `uk_41_01` (`plan_id`,`save_request_id`),
  KEY `ix_41_01` (`snapshot_id`),
  CONSTRAINT `ck_41_01` CHECK (plan_version > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='方案保存版本';

-- 所有表建立后添加外键，处理版本与规则之间的相互引用。
ALTER TABLE `applicant_profile` ADD CONSTRAINT `fk_02_01` FOREIGN KEY (`user_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_exam_score` ADD CONSTRAINT `fk_03_01` FOREIGN KEY (`profile_id`) REFERENCES `applicant_profile` (`profile_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_exam_score` ADD CONSTRAINT `fk_03_02` FOREIGN KEY (`score_model_id`) REFERENCES `score_model` (`score_model_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_exam_score` ADD CONSTRAINT `fk_03_03` FOREIGN KEY (`rank_source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_qualification` ADD CONSTRAINT `fk_04_01` FOREIGN KEY (`profile_id`) REFERENCES `applicant_profile` (`profile_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_qualification` ADD CONSTRAINT `fk_04_02` FOREIGN KEY (`path_id`) REFERENCES `admission_path` (`path_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_qualification` ADD CONSTRAINT `fk_04_03` FOREIGN KEY (`policy_rule_id`) REFERENCES `policy_rule` (`rule_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_qualification` ADD CONSTRAINT `fk_04_04` FOREIGN KEY (`evidence_source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_qualification` ADD CONSTRAINT `fk_04_05` FOREIGN KEY (`verified_by`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_qualification` ADD CONSTRAINT `fk_04_06` FOREIGN KEY (`related_score_id`,`profile_id`) REFERENCES `applicant_exam_score` (`score_id`,`profile_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_preference` ADD CONSTRAINT `fk_05_01` FOREIGN KEY (`user_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_preference` ADD CONSTRAINT `fk_05_02` FOREIGN KEY (`option_id`) REFERENCES `admission_option` (`option_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_preference` ADD CONSTRAINT `fk_05_03` FOREIGN KEY (`profile_id`,`user_id`) REFERENCES `applicant_profile` (`profile_id`,`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `institution` ADD CONSTRAINT `fk_06_01` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `institution` ADD CONSTRAINT `fk_06_02` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `major` ADD CONSTRAINT `fk_07_01` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `major` ADD CONSTRAINT `fk_07_02` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_path` ADD CONSTRAINT `fk_08_01` FOREIGN KEY (`score_model_id`) REFERENCES `score_model` (`score_model_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_path` ADD CONSTRAINT `fk_08_02` FOREIGN KEY (`policy_rule_id`) REFERENCES `policy_rule` (`rule_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_path` ADD CONSTRAINT `fk_08_03` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_path` ADD CONSTRAINT `fk_08_04` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_option` ADD CONSTRAINT `fk_09_01` FOREIGN KEY (`subject_rule_id`) REFERENCES `policy_rule` (`rule_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_option` ADD CONSTRAINT `fk_09_02` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_option` ADD CONSTRAINT `fk_09_03` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_option` ADD CONSTRAINT `fk_09_04` FOREIGN KEY (`path_id`,`data_version_id`) REFERENCES `admission_path` (`path_id`,`data_version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_option` ADD CONSTRAINT `fk_09_05` FOREIGN KEY (`institution_id`,`data_version_id`) REFERENCES `institution` (`institution_id`,`data_version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_option` ADD CONSTRAINT `fk_09_06` FOREIGN KEY (`major_id`,`data_version_id`) REFERENCES `major` (`major_id`,`data_version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `enrollment_plan` ADD CONSTRAINT `fk_10_01` FOREIGN KEY (`path_id`) REFERENCES `admission_path` (`path_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `enrollment_plan` ADD CONSTRAINT `fk_10_02` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `enrollment_plan` ADD CONSTRAINT `fk_10_03` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `enrollment_plan` ADD CONSTRAINT `fk_10_04` FOREIGN KEY (`option_id`,`path_id`,`data_version_id`) REFERENCES `admission_option` (`option_id`,`path_id`,`data_version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_record` ADD CONSTRAINT `fk_11_01` FOREIGN KEY (`path_id`) REFERENCES `admission_path` (`path_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_record` ADD CONSTRAINT `fk_11_02` FOREIGN KEY (`institution_id`) REFERENCES `institution` (`institution_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_record` ADD CONSTRAINT `fk_11_03` FOREIGN KEY (`major_id`) REFERENCES `major` (`major_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_record` ADD CONSTRAINT `fk_11_04` FOREIGN KEY (`score_model_id`) REFERENCES `score_model` (`score_model_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_record` ADD CONSTRAINT `fk_11_05` FOREIGN KEY (`rank_basis_source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_record` ADD CONSTRAINT `fk_11_06` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `admission_record` ADD CONSTRAINT `fk_11_07` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `score_segment` ADD CONSTRAINT `fk_12_01` FOREIGN KEY (`score_model_id`) REFERENCES `score_model` (`score_model_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `score_segment` ADD CONSTRAINT `fk_12_02` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `score_segment` ADD CONSTRAINT `fk_12_03` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `policy_rule` ADD CONSTRAINT `fk_13_01` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `policy_rule` ADD CONSTRAINT `fk_13_02` FOREIGN KEY (`reviewer_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `policy_rule` ADD CONSTRAINT `fk_13_03` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `score_model` ADD CONSTRAINT `fk_14_01` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `score_model` ADD CONSTRAINT `fk_14_02` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `compatibility_rule` ADD CONSTRAINT `fk_15_01` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `compatibility_rule` ADD CONSTRAINT `fk_15_02` FOREIGN KEY (`reviewer_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `compatibility_rule` ADD CONSTRAINT `fk_15_03` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `recommendation_parameter` ADD CONSTRAINT `fk_16_01` FOREIGN KEY (`reviewer_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `recommendation_parameter` ADD CONSTRAINT `fk_16_02` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `official_site` ADD CONSTRAINT `fk_18_01` FOREIGN KEY (`institution_id`) REFERENCES `institution` (`institution_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `official_site` ADD CONSTRAINT `fk_18_02` FOREIGN KEY (`evidence_source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `official_site` ADD CONSTRAINT `fk_18_03` FOREIGN KEY (`verified_by`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `official_site` ADD CONSTRAINT `fk_18_04` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `entity_mapping` ADD CONSTRAINT `fk_19_01` FOREIGN KEY (`source_path_id`) REFERENCES `admission_path` (`path_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `entity_mapping` ADD CONSTRAINT `fk_19_02` FOREIGN KEY (`target_institution_id`) REFERENCES `institution` (`institution_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `entity_mapping` ADD CONSTRAINT `fk_19_03` FOREIGN KEY (`target_major_id`) REFERENCES `major` (`major_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `entity_mapping` ADD CONSTRAINT `fk_19_04` FOREIGN KEY (`target_option_id`) REFERENCES `admission_option` (`option_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `entity_mapping` ADD CONSTRAINT `fk_19_05` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `entity_mapping` ADD CONSTRAINT `fk_19_06` FOREIGN KEY (`reviewer_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `entity_mapping` ADD CONSTRAINT `fk_19_07` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `import_batch` ADD CONSTRAINT `fk_20_01` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `import_batch` ADD CONSTRAINT `fk_20_02` FOREIGN KEY (`operator_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `data_version` ADD CONSTRAINT `fk_21_01` FOREIGN KEY (`parent_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `data_version` ADD CONSTRAINT `fk_21_02` FOREIGN KEY (`published_by`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `recommendation_snapshot` ADD CONSTRAINT `fk_22_01` FOREIGN KEY (`owner_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `recommendation_snapshot` ADD CONSTRAINT `fk_22_02` FOREIGN KEY (`path_id`) REFERENCES `admission_path` (`path_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `recommendation_snapshot` ADD CONSTRAINT `fk_22_03` FOREIGN KEY (`data_version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `recommendation_snapshot` ADD CONSTRAINT `fk_22_04` FOREIGN KEY (`parameter_id`) REFERENCES `recommendation_parameter` (`parameter_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `recommendation_snapshot` ADD CONSTRAINT `fk_22_05` FOREIGN KEY (`profile_id`,`owner_id`) REFERENCES `applicant_profile` (`profile_id`,`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `volunteer_plan` ADD CONSTRAINT `fk_23_01` FOREIGN KEY (`owner_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `volunteer_plan` ADD CONSTRAINT `fk_23_02` FOREIGN KEY (`path_id`) REFERENCES `admission_path` (`path_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `volunteer_plan` ADD CONSTRAINT `fk_23_03` FOREIGN KEY (`parameter_id`) REFERENCES `recommendation_parameter` (`parameter_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `volunteer_plan` ADD CONSTRAINT `fk_23_04` FOREIGN KEY (`profile_id`,`owner_id`) REFERENCES `applicant_profile` (`profile_id`,`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `volunteer_plan` ADD CONSTRAINT `fk_23_05` FOREIGN KEY (`current_snapshot_id`,`owner_id`,`profile_id`,`path_id`) REFERENCES `recommendation_snapshot` (`snapshot_id`,`owner_id`,`profile_id`,`path_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `volunteer_plan` ADD CONSTRAINT `fk_23_06` FOREIGN KEY (`preview_snapshot_id`,`owner_id`,`profile_id`,`path_id`) REFERENCES `recommendation_snapshot` (`snapshot_id`,`owner_id`,`profile_id`,`path_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `volunteer_plan` ADD CONSTRAINT `fk_23_07` FOREIGN KEY (`scenario_id`,`owner_id`) REFERENCES `plan_scenario` (`scenario_id`,`owner_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `volunteer_plan` ADD CONSTRAINT `fk_23_08` FOREIGN KEY (`plan_set_id`,`scenario_id`) REFERENCES `plan_scenario` (`scenario_id`,`parent_scenario_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `volunteer_plan` ADD CONSTRAINT `fk_23_09` FOREIGN KEY (`copy_from_plan_id`,`owner_id`) REFERENCES `volunteer_plan` (`plan_id`,`owner_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `plan_item` ADD CONSTRAINT `fk_24_01` FOREIGN KEY (`plan_id`) REFERENCES `volunteer_plan` (`plan_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `plan_item` ADD CONSTRAINT `fk_24_02` FOREIGN KEY (`option_id`) REFERENCES `admission_option` (`option_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `plan_item` ADD CONSTRAINT `fk_24_03` FOREIGN KEY (`parent_item_id`,`plan_id`) REFERENCES `plan_item` (`item_id`,`plan_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `plan_scenario` ADD CONSTRAINT `fk_25_01` FOREIGN KEY (`owner_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `plan_scenario` ADD CONSTRAINT `fk_25_02` FOREIGN KEY (`parent_scenario_id`,`owner_id`,`province_code`,`admission_year`) REFERENCES `plan_scenario` (`scenario_id`,`owner_id`,`province_code`,`admission_year`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `qa_record` ADD CONSTRAINT `fk_26_01` FOREIGN KEY (`owner_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `qa_record` ADD CONSTRAINT `fk_26_02` FOREIGN KEY (`path_id`) REFERENCES `admission_path` (`path_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `audit_log` ADD CONSTRAINT `fk_27_01` FOREIGN KEY (`actor_id`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `announcement` ADD CONSTRAINT `fk_28_01` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `announcement` ADD CONSTRAINT `fk_28_02` FOREIGN KEY (`path_id`) REFERENCES `admission_path` (`path_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `announcement` ADD CONSTRAINT `fk_28_03` FOREIGN KEY (`published_by`) REFERENCES `sys_user` (`user_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `applicant_subject` ADD CONSTRAINT `fk_29_01` FOREIGN KEY (`profile_id`) REFERENCES `applicant_profile` (`profile_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `preference_region` ADD CONSTRAINT `fk_30_01` FOREIGN KEY (`preference_id`) REFERENCES `applicant_preference` (`preference_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `preference_major` ADD CONSTRAINT `fk_31_01` FOREIGN KEY (`preference_id`) REFERENCES `applicant_preference` (`preference_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `preference_exclusion` ADD CONSTRAINT `fk_32_01` FOREIGN KEY (`preference_id`) REFERENCES `applicant_preference` (`preference_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `preference_exclusion` ADD CONSTRAINT `fk_32_02` FOREIGN KEY (`option_id`) REFERENCES `admission_option` (`option_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `preference_attribute` ADD CONSTRAINT `fk_33_01` FOREIGN KEY (`preference_id`) REFERENCES `applicant_preference` (`preference_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `institution_alias` ADD CONSTRAINT `fk_34_01` FOREIGN KEY (`institution_id`) REFERENCES `institution` (`institution_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `data_version_import` ADD CONSTRAINT `fk_35_01` FOREIGN KEY (`version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `data_version_import` ADD CONSTRAINT `fk_35_02` FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch` (`import_batch_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `data_version_source` ADD CONSTRAINT `fk_36_01` FOREIGN KEY (`version_id`) REFERENCES `data_version` (`version_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `data_version_source` ADD CONSTRAINT `fk_36_02` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `plan_scenario_rule` ADD CONSTRAINT `fk_37_01` FOREIGN KEY (`scenario_id`) REFERENCES `plan_scenario` (`scenario_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `plan_scenario_rule` ADD CONSTRAINT `fk_37_02` FOREIGN KEY (`compatibility_rule_id`) REFERENCES `compatibility_rule` (`compatibility_rule_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `qa_source` ADD CONSTRAINT `fk_38_01` FOREIGN KEY (`qa_id`) REFERENCES `qa_record` (`qa_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `qa_source` ADD CONSTRAINT `fk_38_02` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `source_location` ADD CONSTRAINT `fk_39_01` FOREIGN KEY (`source_id`) REFERENCES `source_record` (`source_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `staging_record` ADD CONSTRAINT `fk_40_01` FOREIGN KEY (`import_batch_id`) REFERENCES `import_batch` (`import_batch_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `plan_revision` ADD CONSTRAINT `fk_41_01` FOREIGN KEY (`plan_id`) REFERENCES `volunteer_plan` (`plan_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `plan_revision` ADD CONSTRAINT `fk_41_02` FOREIGN KEY (`snapshot_id`) REFERENCES `recommendation_snapshot` (`snapshot_id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
