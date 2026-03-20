require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

// Setup Socket.io
const io = new Server(server, {
    cors: {
        origin: '*', // Allow all for development
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
    },
});

app.use(cors());
app.use(express.json());

// API Routes
const { authenticateToken } = require('./middleware/auth');
app.use('/api/users', authenticateToken, require('./routes/users'));
app.use('/api/contacts', authenticateToken, require('./routes/contacts'));
app.use('/api/trips', authenticateToken, require('./routes/trips'));
app.use('/api/crashes', authenticateToken, require('./routes/crashes'));

// Basic health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', message: 'AuraSafety API is running' });
});

// Import and register Socket.io handlers
require('./socket')(io);

// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
    console.log(`[Server] running on port ${PORT}`);
});
