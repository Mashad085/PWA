const express = require('express');
const router = express.Router();
const db = require('../db');
const { authMiddleware } = require('../middleware/auth');

// Get all rooms for current user
router.get('/rooms', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT r.id, r.uuid, r.name, r.type, r.avatar,
        (SELECT COUNT(*) FROM room_members WHERE room_id=r.id) as member_count,
        (SELECT m.content FROM messages m WHERE m.room_id=r.id AND m.deleted=false ORDER BY m.created_at DESC LIMIT 1) as last_message,
        (SELECT m.created_at FROM messages m WHERE m.room_id=r.id AND m.deleted=false ORDER BY m.created_at DESC LIMIT 1) as last_message_at,
        (SELECT u.display_name FROM users u JOIN room_members rm2 ON u.id=rm2.user_id WHERE rm2.room_id=r.id AND u.id != $1 LIMIT 1) as other_user_name,
        (SELECT u.avatar FROM users u JOIN room_members rm2 ON u.id=rm2.user_id WHERE rm2.room_id=r.id AND u.id != $1 LIMIT 1) as other_user_avatar,
        (SELECT u.status FROM users u JOIN room_members rm2 ON u.id=rm2.user_id WHERE rm2.room_id=r.id AND u.id != $1 LIMIT 1) as other_user_status,
        (SELECT u.id FROM users u JOIN room_members rm2 ON u.id=rm2.user_id WHERE rm2.room_id=r.id AND u.id != $1 LIMIT 1) as other_user_id
      FROM rooms r
      JOIN room_members rm ON r.id=rm.room_id
      WHERE rm.user_id=$1
      ORDER BY last_message_at DESC NULLS LAST
    `, [req.user.id]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create or get direct room with user
router.post('/rooms/direct', authMiddleware, async (req, res) => {
  const { target_user_id } = req.body;
  const myId = req.user.id;

  try {
    // Check if direct room already exists
    const existing = await db.query(`
      SELECT r.id, r.uuid FROM rooms r
      JOIN room_members rm1 ON r.id=rm1.room_id AND rm1.user_id=$1
      JOIN room_members rm2 ON r.id=rm2.room_id AND rm2.user_id=$2
      WHERE r.type='direct'
      LIMIT 1
    `, [myId, target_user_id]);

    if (existing.rows.length > 0) return res.json(existing.rows[0]);

    // Create new direct room
    const room = await db.query(
      'INSERT INTO rooms (type, created_by) VALUES ($1,$2) RETURNING id, uuid',
      ['direct', myId]
    );
    const roomId = room.rows[0].id;
    await db.query('INSERT INTO room_members (room_id, user_id) VALUES ($1,$2),($1,$3)', [roomId, myId, target_user_id]);
    res.json(room.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create group room
router.post('/rooms/group', authMiddleware, async (req, res) => {
  const { name, member_ids } = req.body;
  const myId = req.user.id;

  try {
    const room = await db.query(
      'INSERT INTO rooms (name, type, created_by) VALUES ($1,$2,$3) RETURNING id, uuid, name, type',
      [name, 'group', myId]
    );
    const roomId = room.rows[0].id;
    const allMembers = [...new Set([myId, ...(member_ids || [])])];
    const values = allMembers.map((uid, i) => `($1, $${i + 2})`).join(',');
    await db.query(`INSERT INTO room_members (room_id, user_id) VALUES ${values}`, [roomId, ...allMembers]);
    res.json(room.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get messages in room
router.get('/rooms/:roomId/messages', authMiddleware, async (req, res) => {
  const { roomId } = req.params;
  const limit = parseInt(req.query.limit) || 50;
  const before = req.query.before;

  try {
    // Verify member
    const member = await db.query('SELECT 1 FROM room_members WHERE room_id=$1 AND user_id=$2', [roomId, req.user.id]);
    if (member.rows.length === 0) return res.status(403).json({ error: 'Not a member' });

    let q = `
      SELECT m.id, m.uuid, m.content, m.type, m.file_path, m.file_name, m.file_size, m.created_at, m.deleted,
        u.id as sender_id, u.username, u.display_name, u.avatar,
        rm.content as reply_content, ru.display_name as reply_sender
      FROM messages m
      JOIN users u ON m.sender_id=u.id
      LEFT JOIN messages rm ON m.reply_to=rm.id
      LEFT JOIN users ru ON rm.sender_id=ru.id
      WHERE m.room_id=$1 ${before ? 'AND m.id < $3' : ''}
      ORDER BY m.created_at DESC
      LIMIT $2
    `;
    const params = before ? [roomId, limit, before] : [roomId, limit];
    const result = await db.query(q, params);
    res.json(result.rows.reverse());
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get room members
router.get('/rooms/:roomId/members', authMiddleware, async (req, res) => {
  const { roomId } = req.params;
  try {
    const result = await db.query(`
      SELECT u.id, u.username, u.display_name, u.avatar, u.status
      FROM users u
      JOIN room_members rm ON u.id=rm.user_id
      WHERE rm.room_id=$1
    `, [roomId]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
