-- OfflineComm Database Schema

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uuid UUID DEFAULT uuid_generate_v4() UNIQUE,
  username VARCHAR(50) UNIQUE NOT NULL,
  display_name VARCHAR(100),
  password_hash TEXT NOT NULL,
  avatar TEXT,
  role VARCHAR(20) DEFAULT 'member', -- 'admin' | 'member'
  status VARCHAR(20) DEFAULT 'offline', -- 'online' | 'offline' | 'away'
  last_seen TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Rooms (Direct & Group)
CREATE TABLE IF NOT EXISTS rooms (
  id SERIAL PRIMARY KEY,
  uuid UUID DEFAULT uuid_generate_v4() UNIQUE,
  name VARCHAR(100),
  type VARCHAR(20) NOT NULL, -- 'direct' | 'group'
  avatar TEXT,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Room Members
CREATE TABLE IF NOT EXISTS room_members (
  room_id INT REFERENCES rooms(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (room_id, user_id)
);

-- Messages
CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  uuid UUID DEFAULT uuid_generate_v4() UNIQUE,
  room_id INT REFERENCES rooms(id) ON DELETE CASCADE,
  sender_id INT REFERENCES users(id),
  content TEXT,
  type VARCHAR(20) DEFAULT 'text', -- 'text' | 'file' | 'image' | 'video' | 'system'
  file_path TEXT,
  file_name TEXT,
  file_size BIGINT,
  reply_to INT REFERENCES messages(id),
  created_at TIMESTAMP DEFAULT NOW(),
  edited_at TIMESTAMP,
  deleted BOOLEAN DEFAULT false
);

-- Feed Posts
CREATE TABLE IF NOT EXISTS posts (
  id SERIAL PRIMARY KEY,
  uuid UUID DEFAULT uuid_generate_v4() UNIQUE,
  author_id INT REFERENCES users(id),
  content TEXT NOT NULL,
  media_path TEXT,
  media_type VARCHAR(20), -- 'image' | 'video' | null
  pinned BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Post Reactions
CREATE TABLE IF NOT EXISTS post_reactions (
  post_id INT REFERENCES posts(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  emoji VARCHAR(10) DEFAULT '👍',
  PRIMARY KEY (post_id, user_id)
);

-- Post Comments
CREATE TABLE IF NOT EXISTS post_comments (
  id SERIAL PRIMARY KEY,
  post_id INT REFERENCES posts(id) ON DELETE CASCADE,
  author_id INT REFERENCES users(id),
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL, -- 'message' | 'mention' | 'post' | 'announcement'
  title VARCHAR(200),
  body TEXT,
  payload JSONB,
  read BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_messages_room ON messages(room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_room_members_user ON room_members(user_id);
