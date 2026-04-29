const db = require('../db');
const { verifySocketToken } = require('../middleware/auth');

// Track online users: userId -> socketId
const onlineUsers = new Map();

module.exports = (io) => {
  // Auth middleware for socket
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    const user = verifySocketToken(token);
    if (!user) return next(new Error('Unauthorized'));
    socket.user = user;
    next();
  });

  io.on('connection', async (socket) => {
    const userId = socket.user.id;
    onlineUsers.set(userId, socket.id);

    // Update status online
    await db.query('UPDATE users SET status=$1, last_seen=NOW() WHERE id=$2', ['online', userId]);
    io.emit('user:status', { userId, status: 'online' });

    // Join all user's rooms
    const rooms = await db.query(
      'SELECT room_id FROM room_members WHERE user_id=$1',
      [userId]
    );
    rooms.rows.forEach(r => socket.join(`room:${r.room_id}`));

    console.log(`✅ User ${socket.user.username} connected (${socket.id})`);

    // === CHAT EVENTS ===

    // Send message
    socket.on('message:send', async (data, callback) => {
      const { room_id, content, type = 'text', file_path, file_name, file_size, reply_to } = data;

      try {
        // Verify member
        const member = await db.query(
          'SELECT 1 FROM room_members WHERE room_id=$1 AND user_id=$2',
          [room_id, userId]
        );
        if (member.rows.length === 0) return callback?.({ error: 'Not a member' });

        const result = await db.query(
          `INSERT INTO messages (room_id, sender_id, content, type, file_path, file_name, file_size, reply_to)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           RETURNING id, uuid, content, type, file_path, file_name, file_size, created_at`,
          [room_id, userId, content, type, file_path || null, file_name || null, file_size || null, reply_to || null]
        );

        const msg = result.rows[0];
        const userInfo = await db.query(
          'SELECT id, username, display_name, avatar FROM users WHERE id=$1', [userId]
        );

        const fullMsg = {
          ...msg,
          sender_id: userId,
          username: userInfo.rows[0].username,
          display_name: userInfo.rows[0].display_name,
          avatar: userInfo.rows[0].avatar
        };

        // Broadcast to room
        io.to(`room:${room_id}`).emit('message:new', { room_id, message: fullMsg });

        // Send notifications to offline members
        const members = await db.query(
          'SELECT user_id FROM room_members WHERE room_id=$1 AND user_id!=$2',
          [room_id, userId]
        );

        for (const m of members.rows) {
          await db.query(
            `INSERT INTO notifications (user_id, type, title, body, payload)
             VALUES ($1, 'message', $2, $3, $4)`,
            [
              m.user_id,
              `Pesan dari ${userInfo.rows[0].display_name}`,
              content?.substring(0, 100) || 'Mengirim file',
              JSON.stringify({ room_id, message_id: msg.id })
            ]
          );

          // Real-time notif if online
          const targetSocket = onlineUsers.get(m.user_id);
          if (targetSocket) {
            io.to(targetSocket).emit('notification:new', {
              type: 'message',
              title: `Pesan dari ${userInfo.rows[0].display_name}`,
              body: content?.substring(0, 100) || 'Mengirim file',
              room_id
            });
          }
        }

        callback?.({ success: true, message: fullMsg });
      } catch (err) {
        console.error('message:send error', err);
        callback?.({ error: 'Failed to send message' });
      }
    });

    // Typing indicator
    socket.on('typing:start', ({ room_id }) => {
      socket.to(`room:${room_id}`).emit('typing:start', {
        room_id, userId, name: socket.user.username
      });
    });

    socket.on('typing:stop', ({ room_id }) => {
      socket.to(`room:${room_id}`).emit('typing:stop', { room_id, userId });
    });

    // Mark messages as read
    socket.on('messages:read', ({ room_id }) => {
      socket.to(`room:${room_id}`).emit('messages:read', { room_id, userId });
    });

    // Delete message
    socket.on('message:delete', async ({ message_id, room_id }, callback) => {
      try {
        const msg = await db.query('SELECT sender_id FROM messages WHERE id=$1', [message_id]);
        if (msg.rows.length === 0) return callback?.({ error: 'Not found' });
        if (msg.rows[0].sender_id !== userId && socket.user.role !== 'admin') {
          return callback?.({ error: 'Forbidden' });
        }
        await db.query('UPDATE messages SET deleted=true, content=NULL WHERE id=$1', [message_id]);
        io.to(`room:${room_id}`).emit('message:deleted', { message_id, room_id });
        callback?.({ success: true });
      } catch (err) {
        callback?.({ error: 'Failed to delete' });
      }
    });

    // === ANNOUNCEMENT ===
    socket.on('announcement:send', async ({ content }, callback) => {
      if (socket.user.role !== 'admin') return callback?.({ error: 'Admin only' });
      io.emit('announcement:new', {
        content,
        sender: socket.user.username,
        at: new Date().toISOString()
      });
      callback?.({ success: true });
    });

    // === DISCONNECT ===
    socket.on('disconnect', async () => {
      onlineUsers.delete(userId);
      await db.query('UPDATE users SET status=$1, last_seen=NOW() WHERE id=$2', ['offline', userId]);
      io.emit('user:status', { userId, status: 'offline' });
      console.log(`❌ User ${socket.user.username} disconnected`);
    });
  });

  return { onlineUsers };
};
