// ============================================================================
// EV KAOSU — ÇOK OYUNCULU SUNUCU (HAYALET TEMİZLEYİCİ & HOST DEVRALMA DESTEKLİ)
// ============================================================================
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST"] },
    pingInterval: 10000, // 10 sn'de bir bağlantı kontrolü (kilitli telefonları hızlı yakalar)
    pingTimeout: 8000    // 8 sn cevap gelmezse hayalet bağlantıyı hemen düşürür
});

app.use(express.static(path.join(__dirname, 'public')));

const KARAKTERLER = [
    { name: "Mertoli", key: "mertoli" },
    { name: "Siber Şükrü", key: "siber_sukru" },
    { name: "Zaffline", key: "zaffline" },
    { name: "Zabıtator Uğur", key: "zabitator_ugur" },
    { name: "Madik Osman", key: "madik_osman" },
    { name: "Berlinyo", key: "berlinyo" },
    { name: "Svedoğuz", key: "svedoguz" },
    { name: "Yaban Ozan", key: "yaban_ozan" }
];

function charKeyCoz(ad) {
    const s = String(ad || '').toLowerCase()
        .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
        .replace(/ı/g, 'i').replace(/İ/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
        .replace(/\s+/g, '_');
    const found = KARAKTERLER.find(k => k.key === s || k.name.toLowerCase() === String(ad || '').toLowerCase());
    if (found) return found.key;
    if (s.includes('mert')) return 'mertoli';
    if (s.includes('sukru') || s.includes('siber')) return 'siber_sukru';
    if (s.includes('zaf')) return 'zaffline';
    if (s.includes('ugur') || s.includes('zabit')) return 'zabitator_ugur';
    if (s.includes('osman') || s.includes('madik')) return 'madik_osman';
    if (s.includes('berlin')) return 'berlinyo';
    if (s.includes('sved') || s.includes('oguz')) return 'svedoguz';
    if (s.includes('ozan') || s.includes('yaban')) return 'yaban_ozan';
    return 'mertoli';
}

function charNameFromKey(key) {
    const found = KARAKTERLER.find(k => k.key === key);
    return found ? found.name : "Mertoli";
}

// SUNUCU DURUMU
let oyuncular = {};         // socketId -> { id, karakter, charKey, takim, izleyiciMi, sonAktif, gorunur, sonGorunur }
let secilenKarakterler = {}; // karakterAdi & charKey -> socketId
let hostId = null;
let macDevamEdiyor = false;
let sonMacVerisi = null;

let ayarlar = {
    oyunModu: "hybrid",
    sure: 180,
    botDoldur: true,
    kisiSayisi: 8,
    oyuncuHizi: 1.25
};

function seciliHaritayiYenile() {
    secilenKarakterler = {};
    Object.values(oyuncular).forEach(o => {
        if (o && o.karakter) {
            secilenKarakterler[o.karakter] = o.id;
            secilenKarakterler[o.charKey] = o.id;
        }
    });
}

function bosKarakterBul() {
    const alinanKeys = new Set(Object.values(oyuncular).map(o => o.charKey));
    const bos = KARAKTERLER.find(k => !alinanKeys.has(k.key));
    return bos || KARAKTERLER[0];
}

function hostKontrolEtVeAta() {
    const ids = Object.keys(oyuncular);
    if (ids.length === 0) {
        hostId = null;
        macDevamEdiyor = false;
        sonMacVerisi = null;
        return false;
    }
    if (!hostId || !oyuncular[hostId]) {
        const aktifAday = ids.find(id => oyuncular[id].gorunur !== false) || ids[0];
        hostId = aktifAday;
        io.emit('hostDegisti', { yeniHostId: hostId });
        return true;
    }
    return false;
}

function lobiYayinla() {
    seciliHaritayiYenile();
    hostKontrolEtVeAta();
    io.emit('lobiGuncellendi', {
        hostId,
        oyuncular,
        secilenKarakterler,
        ayarlar
    });
}

function oyuncuyuKaldir(id, sebep = '') {
    const ayrilan = oyuncular[id];
    if (!ayrilan) return;

    delete oyuncular[id];
    seciliHaritayiYenile();

    const sock = io.sockets.sockets.get(id);
    if (sock && sebep === 'afk') {
        sock.emit('lobiUyari', 'Uzun süre hareketsiz kaldığın için lobiden çıkarıldın.');
        sock.disconnect(true);
    }

    io.emit('oyuncuAyrildi', { id, karakter: ayrilan.karakter });

    if (hostId === id) {
        hostId = null;
        hostKontrolEtVeAta();
    }

    if (Object.keys(oyuncular).length === 0) {
        macDevamEdiyor = false;
        sonMacVerisi = null;
    }

    lobiYayinla();
}

// ============================================================================
// OTOMATİK HAYALET & AFK EV SAHİBİ TEMİZLEYİCİ (HER 5 SANİYEDE BİR)
// ============================================================================
setInterval(() => {
    const now = Date.now();
    const ids = Object.keys(oyuncular);
    if (ids.length === 0) return;

    let degisti = false;

    // 1) Socket.io'da artık fiilen olmayan ölü kayıtları temizle
    ids.forEach(id => {
        if (!io.sockets.sockets.has(id)) {
            oyuncuyuKaldir(id, 'dead');
            degisti = true;
        }
    });

    if (macDevamEdiyor) return;

    const kalanIds = Object.keys(oyuncular);
    if (kalanIds.length === 0) return;

    // 2) Lobide sekmesi gizli/arka planda kalan veya 35 sn sinyal vermeyen hayaletleri çıkar
    kalanIds.forEach(id => {
        const o = oyuncular[id];
        if (!o) return;
        const sessizSure = now - (o.sonAktif || now);
        const gizliSure = o.gorunur === false ? (now - (o.sonGorunur || now)) : 0;

        if ((o.gorunur === false && gizliSure > 35000) || sessizSure > 45000) {
            // Tek kişi bile olsa arka planda ölü duruyorsa temizle
            if (kalanIds.length > 1 || sessizSure > 60000) {
                oyuncuyuKaldir(id, 'afk');
                degisti = true;
            }
        }
    });

    // 3) Ev Sahibi sekmesini alta aldıysa (12 sn'den uzun) ve başka aktif oyuncu varsa yetkiyi devret
    if (hostId && oyuncular[hostId]) {
        const host = oyuncular[hostId];
        const hostGizli = host.gorunur === false && (now - (host.sonGorunur || now)) > 12000;
        const hostSessiz = (now - (host.sonAktif || now)) > 20000;

        if (hostGizli || hostSessiz) {
            const aktifBaska = Object.values(oyuncular).find(
                o => o.id !== hostId && o.gorunur !== false && (now - (o.sonAktif || 0)) < 20000
            );
            if (aktifBaska) {
                hostId = aktifBaska.id;
                io.emit('hostDegisti', { yeniHostId: hostId });
                degisti = true;
            }
        }
    }

    if (degisti) lobiYayinla();
}, 5000);

// ============================================================================
// SOCKET.IO BAĞLANTI & OLAY YÖNETİMİ
// ============================================================================
io.on('connection', (socket) => {
    const now = Date.now();
    const secim = bosKarakterBul();

    oyuncular[socket.id] = {
        id: socket.id,
        karakter: secim.name,
        charKey: secim.key,
        takim: null,
        izleyiciMi: macDevamEdiyor,
        sonAktif: now,
        gorunur: true,
        sonGorunur: now
    };

    if (!hostId || !oyuncular[hostId]) {
        hostId = socket.id;
    }

    if (macDevamEdiyor && sonMacVerisi) {
        sonMacVerisi.oyuncular[socket.id] = { ...oyuncular[socket.id], spawnIdx: 0 };
        socket.emit('izleyiciModuBasla', {
            mesaj: 'Maç şu an devam ediyor — izleyici modundasın, tur bitince lobiye katılacaksın!',
            macVerisi: sonMacVerisi
        });
    } else {
        lobiYayinla();
    }

    // Canlılık sinyali (oyun.js her 5 sn'de bir ve sekme görünürlüğü değişince yollar)
    socket.on('lobiAktif', (veri = {}) => {
        const o = oyuncular[socket.id];
        if (!o) return;
        const t = Date.now();
        o.sonAktif = t;
        const yeniGorunur = veri.gorunur !== false;
        if (o.gorunur !== yeniGorunur) {
            o.gorunur = yeniGorunur;
            if (!yeniGorunur) o.sonGorunur = t;
        } else if (yeniGorunur) {
            o.sonGorunur = t;
        }
    });

    // MANUEL EV SAHİPLİĞİ DEVRALMA VE HAYALET TEMİZLEME
    socket.on('hostDevral', () => {
        const talepEden = oyuncular[socket.id];
        if (!talepEden || macDevamEdiyor) return;

        const nowT = Date.now();
        talepEden.sonAktif = nowT;
        talepEden.gorunur = true;
        talepEden.sonGorunur = nowT;

        // Önce fiilen kopmuş veya 15 sn'dir tepki vermeyen hayaletleri temizle
        Object.keys(oyuncular).forEach(id => {
            if (id === socket.id) return;
            const o = oyuncular[id];
            const kopuk = !io.sockets.sockets.has(id);
            const afk = (nowT - (o.sonAktif || 0)) > 15000 || o.gorunur === false;
            if (kopuk || afk) {
                oyuncuyuKaldir(id, 'afk');
            }
        });

        // Ev sahipliğini isteyen oyuncuya ver
        hostId = socket.id;
        io.emit('hostDegisti', { yeniHostId: hostId });
        lobiYayinla();
    });

    // Karakter seçimi
    socket.on('karakterSec', (charName) => {
        const o = oyuncular[socket.id];
        if (!o || macDevamEdiyor) return;
        o.sonAktif = Date.now();
        o.gorunur = true;

        const key = charKeyCoz(charName);
        const dogruAd = charNameFromKey(key);
        const baskasiAldi = Object.values(oyuncular).some(x => x.id !== socket.id && x.charKey === key);
        if (baskasiAldi) {
            socket.emit('lobiUyari', `${dogruAd} karakterini başka bir oyuncu seçti!`);
            return;
        }
        o.karakter = dogruAd;
        o.charKey = key;
        lobiYayinla();
    });

    // Lobi ayarları (sadece Ev Sahibi)
    socket.on('ayarlariGuncelle', (yeni) => {
        if (socket.id !== hostId || macDevamEdiyor || !yeni) return;
        if (oyuncular[socket.id]) oyuncular[socket.id].sonAktif = Date.now();

        if (yeni.oyunModu) {
            ayarlar.oyunModu = (yeni.oyunModu === 'risk' || yeni.oyunModu === 'team') ? yeni.oyunModu : 'hybrid';
        }
        if (yeni.sure !== undefined) {
            ayarlar.sure = Math.max(60, Math.min(600, parseInt(yeni.sure, 10) || 180));
        }
        if (yeni.botDoldur !== undefined) {
            ayarlar.botDoldur = Boolean(yeni.botDoldur);
        }
        if (yeni.kisiSayisi !== undefined) {
            ayarlar.kisiSayisi = Math.max(2, Math.min(8, parseInt(yeni.kisiSayisi, 10) || 8));
        }
        if (yeni.oyuncuHizi !== undefined) {
            const h = parseFloat(yeni.oyuncuHizi);
            if (!isNaN(h)) ayarlar.oyuncuHizi = Math.max(0.8, Math.min(2.0, h));
        }
        lobiYayinla();
    });

    // Maçı başlat
    socket.on('oyunuBaslat', (seciliKarakter) => {
        if (!oyuncular[socket.id]) return;
        if (hostId && oyuncular[hostId] && socket.id !== hostId) return;
        hostId = socket.id;

        if (seciliKarakter) {
            const key = charKeyCoz(seciliKarakter);
            const baskasiAldi = Object.values(oyuncular).some(x => x.id !== socket.id && x.charKey === key);
            if (!baskasiAldi) {
                oyuncular[socket.id].charKey = key;
                oyuncular[socket.id].karakter = charNameFromKey(key);
            }
        }

        // Başlamadan hemen önce kopmuş soketleri temizle
        Object.keys(oyuncular).forEach(id => {
            if (!io.sockets.sockets.has(id)) delete oyuncular[id];
        });

        const gercekListe = Object.values(oyuncular);
        const alinanKeys = new Set(gercekListe.map(o => o.charKey));
        const bostaKarakterler = KARAKTERLER.filter(k => !alinanKeys.has(k.key));

        const hedefBotSayisi = ayarlar.botDoldur
            ? Math.max(0, Math.min(bostaKarakterler.length, ayarlar.kisiSayisi - gercekListe.length))
            : 0;

        const botlar = bostaKarakterler.slice(0, hedefBotSayisi).map((k, idx) => ({
            id: `bot_${k.key}`,
            key: k.key,
            karakter: k.name,
            name: k.name,
            takim: null,
            spawnIdx: gercekListe.length + idx
        }));

        const macOyunculari = {};
        gercekListe.forEach((o, idx) => {
            o.izleyiciMi = false;
            o.sonAktif = Date.now();
            macOyunculari[o.id] = {
                id: o.id,
                karakter: o.karakter,
                charKey: o.charKey,
                takim: null,
                izleyiciMi: false,
                spawnIdx: idx
            };
        });

        // Takım Savaşı modunda dengeli Mavi/Kırmızı dağıtımı
        if (ayarlar.oyunModu === 'team') {
            const tumKatilimcilar = [...Object.values(macOyunculari), ...botlar];
            for (let i = tumKatilimcilar.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [tumKatilimcilar[i], tumKatilimcilar[j]] = [tumKatilimcilar[j], tumKatilimcilar[i]];
            }
            const yari = Math.ceil(tumKatilimcilar.length / 2);
            tumKatilimcilar.forEach((p, idx) => {
                p.takim = idx < yari ? 'BLUE' : 'RED';
                if (oyuncular[p.id]) oyuncular[p.id].takim = p.takim;
            });
        }

        macDevamEdiyor = true;
        sonMacVerisi = {
            hostId,
            ayarlar: { ...ayarlar },
            oyuncular: macOyunculari,
            botlar
        };

        io.emit('macBasliyor', sonMacVerisi);
    });

    // Maç içi senkronizasyon olayları
    socket.on('oyuncuDurum', (veri) => {
        if (oyuncular[socket.id]) oyuncular[socket.id].sonAktif = Date.now();
        socket.broadcast.emit('oyuncuGuncellendi', { id: socket.id, ...veri });
    });

    socket.on('botDurumlari', (liste) => {
        if (socket.id !== hostId) return;
        socket.broadcast.emit('botlarGuncellendi', liste);
    });

    socket.on('oyuncuHasar', (veri) => {
        if (!veri || !veri.hedefId) return;
        io.to(veri.hedefId).emit('banaHasarGeldi', { saldiranId: socket.id, ...veri });
    });

    socket.on('botHasar', (veri) => {
        if (!hostId || !veri) return;
        io.to(hostId).emit('botHasarIsle', { saldiranId: socket.id, ...veri });
    });

    socket.on('oyuncuTasi', (veri) => {
        if (!veri || !veri.hedefId) return;
        io.to(veri.hedefId).emit('oyuncuTasindi', { tasiyanId: socket.id, ...veri });
    });

    socket.on('esyaGuncelle', (veri) => {
        if (!veri) return;
        socket.broadcast.emit('esyaGuncellendi', { yapanId: socket.id, ...veri });
    });

    socket.on('sabotajYapildi', (veri) => {
        if (!veri) return;
        socket.broadcast.emit('sabotajUygula', veri);
    });

    socket.on('sifaKullanildi', (veri) => {
        if (!veri) return;
        socket.broadcast.emit('sifaGuncelle', veri);
    });

    socket.on('kirmiziAlarm', (veri) => {
        if (!veri) return;
        socket.broadcast.emit('kirmiziAlarmCal', veri);
    });

    socket.on('superGuc', (veri) => {
        if (!veri) return;
        socket.broadcast.emit('superGucGoster', { id: socket.id, ...veri });
    });

    socket.on('superGucKullanildi', (veri) => {
        if (!veri) return;
        socket.broadcast.emit('superGucGoster', { id: socket.id, ...veri });
    });

    socket.on('macBitti', (veri) => {
        macDevamEdiyor = false;
        socket.broadcast.emit('macBitirildi', veri || {});
    });

    socket.on('lobiyeDon', () => {
        macDevamEdiyor = false;
        sonMacVerisi = null;
        Object.values(oyuncular).forEach(o => {
            o.izleyiciMi = false;
            o.takim = null;
            o.sonAktif = Date.now();
        });
        io.emit('lobiyeDonuldu');
        lobiYayinla();
    });

    socket.on('disconnect', () => {
        oyuncuyuKaldir(socket.id, 'disconnect');
    });
});

const PORT = process.env.PORT || 3005;
server.listen(PORT, () => {
    console.log(`✅ EV KAOSU SUNUCU HAZIR! Port: ${PORT}`);
});