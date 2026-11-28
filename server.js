const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();

const FRONTEND_ORIGIN = 'https://boisterous-souffle-ec77c6.netlify.app';

app.use(cors({ origin: FRONTEND_ORIGIN }));

// 确保 uploads 目录存在
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);

// 静态暴露上传的图片
app.use('/uploads', express.static(uploadDir));

// 文件上传接口（Ajax 用）
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname),
});
const upload = multer({ storage });

app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'no file' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

// ===== Socket.IO 逻辑 =====
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: FRONTEND_ORIGIN,
    methods: ['GET', 'POST'],
  },
});

const allRoomMessages = {};

io.on('connection', (socket) => {
  console.log('用户已连接:', socket.id);

  socket.on('join_room', (room) => {
    socket.join(room);
    if (allRoomMessages[room]) {
      socket.emit('history_messages', allRoomMessages[room]);
    }
  });

  socket.on('leave_room', (room) => socket.leave(room));

  socket.on('send_message', (data) => {
    if (!allRoomMessages[data.room]) allRoomMessages[data.room] = [];
    allRoomMessages[data.room].push(data);
    io.to(data.room).emit('receive_message', data);
  });

  socket.on('publish_item', (itemData) => {
    io.emit('new_item_published', itemData);
  });

  socket.on('sync_items', (latestItems) => {
    io.emit('items_updated', latestItems);
  });

  socket.on('disconnect', () => {
    console.log('用户已断开:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 服务器已启动: http://localhost:${PORT}`);
});