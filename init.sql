-- 创建数据库
CREATE DATABASE IF NOT EXISTS fitness_tracker CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE fitness_tracker;

-- 仅用于空库初始化，生产升级不会执行本脚本。
CREATE TABLE IF NOT EXISTS users (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  openid VARCHAR(100) NOT NULL UNIQUE,
  nickname VARCHAR(50),
  avatar_url VARCHAR(500),
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS body_parts (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(20) NOT NULL UNIQUE,
  color VARCHAR(20)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exercises (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  body_part_id INT NOT NULL,
  description TEXT,
  UNIQUE KEY uk_name_bodypart (name, body_part_id),
  FOREIGN KEY (body_part_id) REFERENCES body_parts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS workout_sessions (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  workout_date DATE NOT NULL,
  body_part_id INT NOT NULL,
  note TEXT,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX idx_user_date (user_id, workout_date),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (body_part_id) REFERENCES body_parts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS workout_details (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  exercise_id INT NOT NULL,
  weight DECIMAL(6,1),
  sets_count INT,
  reps INT,
  sort_order INT NOT NULL DEFAULT 0,
  FOREIGN KEY (session_id) REFERENCES workout_sessions(id),
  FOREIGN KEY (exercise_id) REFERENCES exercises(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 插入训练部位数据
INSERT INTO body_parts (name, color) VALUES
  ('胸', '#FF6B6B'),
  ('背', '#4ECDC4'),
  ('腿', '#45B7D1'),
  ('肩', '#96CEB4'),
  ('手臂', '#FFEAA7'),
  ('核心', '#DDA0DD')
ON DUPLICATE KEY UPDATE color = VALUES(color);

-- 插入动作数据
INSERT INTO exercises (name, body_part_id) VALUES
  -- 胸部动作
  ('卧推', 1), ('上斜卧推', 1), ('哑铃飞鸟', 1), ('龙门架夹胸', 1), ('俯卧撑', 1),
  -- 背部动作
  ('高位下拉', 2), ('引体向上', 2), ('杠铃划船', 2), ('单边划船', 2), ('坐姿划船', 2),
  -- 腿部动作
  ('深蹲', 3), ('腿举', 3), ('腿弯举', 3), ('腿屈伸', 3), ('硬拉', 3),
  ('髋外展', 3), ('髋内收', 3), ('股四头', 3), ('股二头', 3),
  -- 肩部动作
  ('推举', 4), ('侧平举', 4), ('面拉', 4), ('绕肩', 4), ('前平举', 4),
  -- 手臂动作
  ('二头弯举', 5), ('三头下压', 5), ('锤式弯举', 5), ('窄距卧推', 5), ('颈后臂屈伸', 5),
  -- 核心动作
  ('卷腹', 6), ('平板支撑', 6), ('悬垂举腿', 6), ('俄罗斯转体', 6), ('死虫', 6)
ON DUPLICATE KEY UPDATE name = VALUES(name);
