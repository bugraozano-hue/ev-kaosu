const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const publicPath = path.join(__dirname, 'public');
app.use(express.static(publicPath));
app.use(express.static(__dirname));

app.get('/', (req, res) => {
    const pubIndex = path.join(publicPath, 'index.html');
    if (fs.existsSync(pubIndex)) {
        res.sendFile(pubIndex);
    } else {
        res.sendFile(path.join(__dirname, 'index.html'));
    }
});

io.on('connection', (socket) => {
    console.log('Oyuncu baglandi:', socket.id);
});

const PORT = 4005;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ EV KAOSU MODÜLER SUNUCU HAZIR! Port: ${PORT}`);
});