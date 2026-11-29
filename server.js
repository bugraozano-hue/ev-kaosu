const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);

// Render.com ve Android APK (Capacitor / TWA) bağlantıları için CORS açık
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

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

// Sağlık kontrolü (Render.com için)
app.get('/health', (req, res) => res.status(200).send('OK'));

const TUM_KARAKTERLER = [
    "Mertoli", "Siber Şükrü", "Zaffline", "Zabıtator Uğur",
    "Madik Osman", "Berlinyo", "Svedoğuz", "Yaban Ozan"
];

function karakterNormalize(raw) {
    if (!raw) return "Mertoli";
    const s = String(raw).toLowerCase().trim();
    if (s.includes("sukru") || s.includes("şükrü") || s.includes("siber")) return "Siber Şükrü";
    if (s.includes("zaff") || s.includes("zafer")) return "Zaffline";
    if (s.includes("ugur") || s.includes("uğur") || s.includes("zabit")) return "Zabıtator Uğur";
    if (s.includes("osman") || s.includes("madik")) return "Madik Osman";
    if (s.includes("berlin") || s.includes("gorkem") || s.includes("görkem")) return "Berlinyo";
    if (s.includes("svedo") || s.includes("oguz") || s.includes("oğuz")) return "Svedoğuz";
    if (s.includes("ozan") || s.includes("yaban")) return "Yaban Ozan";
    return "Mertoli";
}

function ilkBosKarakteriBul() {
    const alinanlar = new Set(
        Object.values(ortakLobi.oyuncular).map(o => o.karakter)
    );
    return TUM_KARAKTERLER.find(k => !alinanlar.has(k)) || TUM_KARAKTERLER[0];
}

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
    botlar: [],
    macVerisi: null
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
        secilenKarakterler
    });
}

io.on('connection', (socket) => {
    if (!ortakLobi.hostId || !ortakLobi.oyuncular[ortakLobi.hostId]) {
        ortakLobi.hostId = socket.id;
    }

    const atananKarakter = ilkBosKarakteriBul();
    const oyuncuSayisi = Object.keys(ortakLobi.oyuncular).length;

    ortakLobi.oyuncular[socket.id] = {
        id: socket.id,
        karakter: atananKarakter,
        hazir: true,
        izleyiciMi: ortakLobi.oyundaMi || oyuncuSayisi >= 8,
        takim: null,
        spawnIdx: oyuncuSayisi % 8
    };

    if (ortakLobi.oyundaMi) {
        socket.emit('izleyiciModuBasla', {
            mesaj: 'Maç devam ediyor! İzleyici modundasın.',
            macVerisi: ortakLobi.macVerisi
        });
    }

    lobiyiGuncelle();

    // --- LOBİ İŞLEMLERİ ---
    socket.on('karakterSec', (karakterAdi) => {
        const oyuncu = ortakLobi.oyuncular[socket.id];
        if (!oyuncu || ortakLobi.oyundaMi) return;

        const normAd = karakterNormalize(karakterAdi);
        const baskasiSecti = Object.values(ortakLobi.oyuncular).some(
            o => o.id !== socket.id && o.karakter === normAd
        );

        if (baskasiSecti) {
            socket.emit('lobiUyari', `${normAd} başka bir oyuncu tarafından kapıldı!`);
            return;
        }

        oyuncu.karakter = normAd;
        lobiyiGuncelle();
    });

    socket.on('ayarlariGuncelle', (yeniAyarlar) => {
        if (!yeniAyarlar) return;
        if (yeniAyarlar.oyunModu) ortakLobi.ayarlar.oyunModu = yeniAyarlar.oyunModu;
        if (yeniAyarlar.sure !== undefined) ortakLobi.ayarlar.sure = Math.max(30, parseInt(yeniAyarlar.sure, 10) || 120);
        if (yeniAyarlar.botDoldur !== undefined) ortakLobi.ayarlar.botDoldur = Boolean(yeniAyarlar.botDoldur);
        if (yeniAyarlar.kisiSayisi !== undefined) {
            ortakLobi.ayarlar.kisiSayisi = Math.min(8, Math.max(2, parseInt(yeniAyarlar.kisiSayisi, 10) || 8));
        }
        lobiyiGuncelle();
    });

    socket.on('oyunuBaslat', (secilenKarakter) => {
        const isteyen = ortakLobi.oyuncular[socket.id];
        if (isteyen && secilenKarakter) {
            const normAd = karakterNormalize(secilenKarakter);
            const cakisma = Object.values(ortakLobi.oyuncular).some(
                o => o.id !== socket.id && o.karakter === normAd
            );
            if (!cakisma) isteyen.karakter = normAd;
        }

        const tumOyuncular = Object.values(ortakLobi.oyuncular);
        tumOyuncular.forEach((o, idx) => {
            o.izleyiciMi = false;
            o.spawnIdx = idx % 8;
            o.takim = null;
        });

        const secilenler = tumOyuncular.map(o => o.karakter).filter(Boolean);
        const bosKarakterler = TUM_KARAKTERLER.filter(k => !secilenler.includes(k));

        // Bot Doldur AÇIKSA hedef kişi sayısına kadar bot ekle; KAPALIYSA hiç bot koyma
        const hedefKisi = ortakLobi.ayarlar.kisiSayisi || 8;
        const botSayisi = ortakLobi.ayarlar.botDoldur
            ? Math.max(0, Math.min(bosKarakterler.length, hedefKisi - tumOyuncular.length))
            : 0;

        ortakLobi.botlar = bosKarakterler.slice(0, botSayisi).map((botKarakter, idx) => ({
            id: `bot_${idx + 1}`,
            isim: botKarakter,
            karakter: botKarakter,
            botMu: true,
            takim: null,
            spawnIdx: (tumOyuncular.length + idx) % 8
        }));

        // Takım Savaşı modundaysa dengeli Mavi / Kırmızı dağıtımı sunucuda tek seferde yap
        if (ortakLobi.ayarlar.oyunModu === 'team') {
            const katilimcilar = [...tumOyuncular, ...ortakLobi.botlar];
            for (let i = katilimcilar.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [katilimcilar[i], katilimcilar[j]] = [katilimcilar[j], katilimcilar[i]];
            }
            const yari = Math.ceil(katilimcilar.length / 2);
            katilimcilar.forEach((k, idx) => {
                k.takim = idx < yari ? 'BLUE' : 'RED';
            });
        }

        ortakLobi.oyundaMi = true;
        ortakLobi.macVerisi = {
            hostId: ortakLobi.hostId,
            ayarlar: { ...ortakLobi.ayarlar },
            oyuncular: ortakLobi.oyuncular,
            botlar: ortakLobi.botlar,
            baslangicZamani: Date.now()
        };

        io.emit('macBasliyor', ortakLobi.macVerisi);
    });

    socket.on('lobiyeDon', () => {
        ortakLobi.oyundaMi = false;
        ortakLobi.botlar = [];
        ortakLobi.macVerisi = null;
        Object.values(ortakLobi.oyuncular).forEach(o => {
            o.izleyiciMi = false;
            o.takim = null;
        });
        io.emit('lobiyeDonuldu');
        lobiyiGuncelle();
    });

    // --- GERÇEK ZAMANLI MAÇ İÇİ SENKRONİZASYON ---

    // 1. Oyuncu pozisyon, animasyon, HP, baygınlık ve puan aktarımı
    socket.on('oyuncuDurum', (veri) => {
        if (!ortakLobi.oyundaMi || !veri) return;
        veri.id = socket.id;
        socket.broadcast.emit('oyuncuGuncellendi', veri);
    });

    // 2. Botların anlık durumu (Sadece Host hesaplar ve diğer oyunculara yayınlar)
    socket.on('botDurumlari', (botListesi) => {
        if (!ortakLobi.oyundaMi || socket.id !== ortakLobi.hostId) return;
        socket.broadcast.emit('botlarGuncellendi', botListesi);
    });

    // 3. Gerçek oyuncuya hasar / yumruk / süper güç aktarımı
    socket.on('oyuncuHasar', (veri) => {
        if (!ortakLobi.oyundaMi || !veri || !veri.hedefId) return;
        io.to(veri.hedefId).emit('banaHasarGeldi', {
            ...veri,
            saldiranId: socket.id
        });
    });

    // 4. Host dışındaki bir oyuncu bota vurduğunda Host'a bildir (yetkili hasar işleme)
    socket.on('botHasar', (veri) => {
        if (!ortakLobi.oyundaMi || !veri || !ortakLobi.hostId) return;
        io.to(ortakLobi.hostId).emit('botHasarIsle', {
            ...veri,
            saldiranId: socket.id
        });
    });

    // 5. Baygın gerçek oyuncuyu omuzlama / bırakma / terastan fırlatma
    socket.on('oyuncuTasi', (veri) => {
        if (!ortakLobi.oyundaMi || !veri || !veri.hedefId) return;
        socket.broadcast.emit('oyuncuTasindi', {
            ...veri,
            tasiyanId: socket.id
        });
    });

    // 6. Eşya tutma / yere koyma / fırlatma senkronizasyonu
    socket.on('esyaGuncelle', (veri) => {
        if (!ortakLobi.oyundaMi || !veri) return;
        socket.broadcast.emit('esyaGuncellendi', {
            ...veri,
            yapanId: socket.id
        });
    });

    // 7. Sabotaj ve tamir senkronizasyonu (elektrik kesintisi, su baskını, ters kontrol)
    socket.on('sabotajYapildi', (veri) => {
        if (!ortakLobi.oyundaMi || !veri) return;
        socket.broadcast.emit('sabotajUygula', {
            ...veri,
            yapanId: socket.id
        });
    });

    // 8. Şifa / çay / kahve istasyonu kullanımı senkronizasyonu
    socket.on('sifaKullanildi', (veri) => {
        if (!ortakLobi.oyundaMi || !veri) return;
        socket.broadcast.emit('sifaGuncelle', {
            ...veri,
            yapanId: socket.id
        });
    });

    // 9. Kırmızı Alarm senkronizasyonu
    socket.on('kirmiziAlarm', (veri) => {
        if (!ortakLobi.oyundaMi || !veri) return;
        socket.broadcast.emit('kirmiziAlarmCal', veri);
    });

    // 10. Süper güç görsel efekt yayını
    socket.on('superGucEfekt', (veri) => {
        if (!ortakLobi.oyundaMi || !veri) return;
        socket.broadcast.emit('superGucGoster', {
            ...veri,
            yapanId: socket.id
        });
    });

    // 11. Maç sonu senkronizasyonu
    socket.on('macBitti', (veri) => {
        if (!ortakLobi.oyundaMi) return;
        ortakLobi.oyundaMi = false;
        io.emit('macBitirildi', veri);
    });

    // --- BAĞLANTI KOPMASI & HOST DEVRİ ---
    socket.on('disconnect', () => {
        const cikan = ortakLobi.oyuncular[socket.id];
        delete ortakLobi.oyuncular[socket.id];

        if (cikan && ortakLobi.oyundaMi) {
            io.emit('oyuncuAyrildi', { id: socket.id, karakter: cikan.karakter });
        }

        if (socket.id === ortakLobi.hostId) {
            const kalanIdler = Object.keys(ortakLobi.oyuncular);
            ortakLobi.hostId = kalanIdler.length > 0 ? kalanIdler[0] : null;
            if (ortakLobi.hostId && ortakLobi.oyundaMi) {
                io.emit('hostDegisti', { yeniHostId: ortakLobi.hostId });
            }
        }

        if (Object.keys(ortakLobi.oyuncular).length === 0) {
            ortakLobi.oyundaMi = false;
            ortakLobi.botlar = [];
            ortakLobi.macVerisi = null;
        }

        lobiyiGuncelle();
    });
});

const PORT = process.env.PORT || 3005;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ EV KAOSU SUNUCU HAZIR! Port: ${PORT}`);
});