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

const TUM_KARAKTERLER = [
    "Mertoli", "Siber Şükrü", "Zaffline", "Zabıtator Uğur", 
    "Madik Osman", "Berlinyo", "Svedoğuz", "Yaban Ozan"
];

let ortakLobi = {
    oyundaMi: false,
    hostId: null,
    ayarlar: {
        oyunModu: "hybrid",
        sure: 120,
        botDoldur: true,
        kisiSayisi: 8
    },
    oyuncular: {},
    botlar: []
};

function lobiyiGuncelle() {
    const secilenKarakterler = {};
    Object.values(ortakLobi.oyuncular).forEach(o => {
        if (o.karakter) secilenKarakterler[o.karakter] = o.id;
    });

    io.emit('lobiGuncellendi', {
        oyundaMi: ortakLobi.oyundaMi,
        hostId: ortakLobi.hostId,
        ayarlar: ortakLobi.ayarlar,
        oyuncular: ortakLobi.oyuncular,
        secilenKarakterler: secilenKarakterler
    });
}

io.on('connection', (socket) => {
    if (!ortakLobi.hostId || !ortakLobi.oyuncular[ortakLobi.hostId]) {
        ortakLobi.hostId = socket.id;
    }

    ortakLobi.oyuncular[socket.id] = {
        id: socket.id,
        karakter: "Mertoli",
        hazir: true,
        izleyiciMi: ortakLobi.oyundaMi
    };

    if (ortakLobi.oyundaMi) {
        socket.emit('izleyiciModuBasla', 'Maç devam ediyor! İzleyici modundasın.');
    }

    lobiyiGuncelle();

    socket.on('karakterSec', (karakterAdi) => {
        const oyuncu = ortakLobi.oyuncular[socket.id];
        if (!oyuncu) return;

        const baskasiSecti = Object.values(ortakLobi.oyuncular).some(
            o => o.id !== socket.id && o.karakter === karakterAdi
        );

        if (baskasiSecti) {
            socket.emit('lobiUyari', `${karakterAdi} başka bir oyuncu tarafından kapıldı!`);
            return;
        }

        oyuncu.karakter = karakterAdi;
        lobiyiGuncelle();
    });

    socket.on('ayarlariGuncelle', (yeniAyarlar) => {
        if (yeniAyarlar.oyunModu) ortakLobi.ayarlar.oyunModu = yeniAyarlar.oyunModu;
        if (yeniAyarlar.sure !== undefined) ortakLobi.ayarlar.sure = parseInt(yeniAyarlar.sure);
        lobiyiGuncelle();
    });

    socket.on('oyunuBaslat', (secilenKarakter) => {
        const oyuncu = ortakLobi.oyuncular[socket.id];
        if (oyuncu && secilenKarakter) {
            oyuncu.karakter = secilenKarakter;
        }

        const oyuncuListesi = Object.values(ortakLobi.oyuncular);
        const secilenler = oyuncuListesi.map(o => o.karakter).filter(Boolean);
        const bosKarakterler = TUM_KARAKTERLER.filter(k => !secilenler.includes(k));

        ortakLobi.botlar = bosKarakterler.map((botKarakter, index) => ({
            id: `bot_${index + 1}`,
            isim: `${botKarakter}`,
            karakter: botKarakter,
            botMu: true,
            takimi: (index % 2 === 0) ? "BLUE" : "RED"
        }));

        ortakLobi.oyundaMi = true;
        io.emit('macBasliyor', {
            ayarlar: ortakLobi.ayarlar,
            oyuncular: ortakLobi.oyuncular,
            botlar: ortakLobi.botlar
        });
    });

    socket.on('lobiyeDon', () => {
        ortakLobi.oyundaMi = false;
        ortakLobi.botlar = [];
        lobiyiGuncelle();
    });

    socket.on('disconnect', () => {
        delete ortakLobi.oyuncular[socket.id];
        if (socket.id === ortakLobi.hostId) {
            const kalanIdler = Object.keys(ortakLobi.oyuncular);
            ortakLobi.hostId = kalanIdler.length > 0 ? kalanIdler[0] : null;
        }
        if (Object.keys(ortakLobi.oyuncular).length === 0) {
            ortakLobi.oyundaMi = false;
            ortakLobi.botlar = [];
        }
        lobiyiGuncelle();
    });
});

const PORT = 3005;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ EV KAOSU SUNUCU HAZIR! Port: ${PORT}`);
});