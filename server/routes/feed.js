const express = require('express');
const router = express.Router();
const db = require('../db');
const { authMiddleware } = require('../middleware/auth');

// Get feed
router.get('/', authMiddleware, async (req, res) => {
  const limit = parseInt(req.query.limit) || 20;
  const before = req.query.before;

  try {
    const q = `
      SELECT p.id, p.uuid, p.content, p.media_path, p.media_type, p.pinned, p.created_at,
        u.id as author_id, u.username, u.display_name, u.avatar,
        (SELECT COUNT(*) FROM post_reactions pr WHERE pr.post_id=p.id) as reaction_count,
        (SELECT COUNT(*) FROM post_comments pc WHERE pc.post_id=p.id) as comment_count,
        (SELECT emoji FROM post_reactions WHERE post_id=p.id AND user_id=$1) as my_reaction
      FROM posts p
      JOIN users u ON p.author_id=u.id
      ${before ? 'WHERE p.id < $3' : ''}
      ORDER BY p.pinned DESC, p.created_at DESC
      LIMIT $2
    `;
    const params = before ? [req.user.id, limit, before] : [req.user.id, limit];
    const result = await db.query(q, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create post
router.post('/', authMiddleware, async (req, res) => {
  const { content, media_path, media_type } = req.body;
  if (!content) return res.status(400).json({ error: 'Content required' });

  try {
    const result = await db.query(
      'INSERT INTO posts (author_id, content, media_path, media_type) VALUES ($1,$2,$3,$4) RETURNING *',
      [req.user.id, content, media_path || null, media_type || null]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Pin post (admin only)
router.put('/:id/pin', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  try {
    await db.query('UPDATE posts SET pinned=NOT pinned WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// React to post
router.post('/:id/react', authMiddleware, async (req, res) => {
  const { emoji = '👍' } = req.body;
  try {
    const exists = await db.query('SELECT 1 FROM post_reactions WHERE post_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    if (exists.rows.length > 0) {
      await db.query('DELETE FROM post_reactions WHERE post_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    } else {
      await db.query('INSERT INTO post_reactions (post_id, user_id, emoji) VALUES ($1,$2,$3)', [req.params.id, req.user.id, emoji]);
    }
    const count = await db.query('SELECT COUNT(*) FROM post_reactions WHERE post_id=$1', [req.params.id]);
    res.json({ count: parseInt(count.rows[0].count) });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Get comments
router.get('/:id/comments', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT pc.id, pc.content, pc.created_at, u.id as author_id, u.display_name, u.avatar
      FROM post_comments pc
      JOIN users u ON pc.author_id=u.id
      WHERE pc.post_id=$1
      ORDER BY pc.created_at ASC
    `, [req.params.id]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Add comment
router.post('/:id/comments', authMiddleware, async (req, res) => {
  const { content } = req.body;
  if (!content) return res.status(400).json({ error: 'Content required' });
  try {
    const result = await db.query(
      'INSERT INTO post_comments (post_id, author_id, content) VALUES ($1,$2,$3) RETURNING *',
      [req.params.id, req.user.id, content]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete post
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const post = await db.query('SELECT author_id FROM posts WHERE id=$1', [req.params.id]);
    if (post.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    if (post.rows[0].author_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    await db.query('DELETE FROM posts WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
