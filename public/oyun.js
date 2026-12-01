// ============================================================================
// MODÜL 4: ÇOK OYUNCULU SENKRONİZASYON, HOST DEVRALMA, ZORLU GÖREVLER & MOBİL
// ============================================================================

// Render.com'a yüklediğinde veya APK derlerken sunucu adresini buraya yaz:
// Örnek: const SERVER_URL = "https://ev-kaosu.onrender.com";
const SERVER_URL = "";

const socket = typeof io !== 'undefined'
    ? (SERVER_URL ? io(SERVER_URL) : io())
    : { id: 'offline', emit: () => { }, on: () => { } };
window.socket = socket;

let secilenKarakterim = "Mertoli";
let benHostMuyum = true;
window.benHostMuyum = true;
let macBaslatildiMi = false;
window.isSpectatorMode = false;
window.aktifMacVerisi = null;

let lobiSunucuVerisi = {
    oyunModu: "hybrid",
    sure: 180,
    botDoldur: true,
    kisiSayisi: 8,
    oyuncuHizi: 1.25
};

// Yardımcılar
function setHeldText(msg) {
    const el = document.getElementById('heldItemText');
    if (el) el.innerText = msg;
}
function ensureMyStats() {
    if (!window.myStats) {
        window.myStats = { throws: 0, itemHits: 0, sabotages: 0, drinks: 0, knockouts: 0, terraceThrows: 0, furnitureThrows: 0, barricades: 0, timesThrownOut: 0, slips: 0 };
    }
    return window.myStats;
}
function ensureBotStats(bot) {
    if (!bot) return null;
    if (!bot.stats) {
        bot.stats = { throws: 0, itemHits: 0, sabotages: 0, drinks: 0, knockouts: 0, terraceThrows: 0, furnitureThrows: 0, barricades: 0, timesThrownOut: 0, slips: 0 };
    }
    return bot.stats;
}
function getChaosRule(key, fallback) {
    return (window.CHAOS_RULES && typeof window.CHAOS_RULES[key] === 'number') ? window.CHAOS_RULES[key] : fallback;
}

// ============================================================================
// OTOMATİK CANLILIK SİNYALİ (HAYALET / AFK BAĞLANTI KORUMASI)
// ============================================================================
function sendLobbyHeartbeat() {
    if (!socket || typeof socket.emit !== 'function') return;
    socket.emit('lobiAktif', { gorunur: !document.hidden });
}
setInterval(sendLobbyHeartbeat, 5000);
document.addEventListener('visibilitychange', sendLobbyHeartbeat);
window.addEventListener('focus', sendLobbyHeartbeat);
window.addEventListener('pagehide', () => {
    if (socket && typeof socket.emit === 'function') {
        socket.emit('lobiAktif', { gorunur: false });
    }
});
socket.on('connect', sendLobbyHeartbeat);

// 6. AŞAMA OYUNCU CEZA VE TAŞINMA DEĞİŞKENLERİ
window.myKnockedTimer = 0;
window.playerRespawnTimer = 0;
window.playerCarriedByBot = null;
window.playerCarriedByRemoteId = null;
window.playerIsThrown = false;
window.playerThrowFrames = 0;
window.playerThrowVx = 0;
window.playerThrowVy = 0;
window.playerThrowVz = 0;
window.playerThrownByBot = null;
window.playerThrownByRemoteId = null;

function isPlayerIncapacitated() {
    return window.isSpectatorMode || window.myKnockedTimer > 0 || window.playerRespawnTimer > 0 || window.playerIsThrown;
}

// 10 Saniyelik Terastan Atılma Ceza Arayüzü
(function createRespawnOverlayUI() {
    if (document.getElementById('player-respawn-overlay')) return;
    const ov = document.createElement('div');
    ov.id = 'player-respawn-overlay';
    ov.style.cssText = `
        position: fixed; inset: 0; background: rgba(12, 8, 22, 0.72);
        display: none; flex-direction: column; align-items: center; justify-content: center;
        z-index: 85; pointer-events: none; text-align: center; font-family: system-ui, sans-serif;
    `;
    ov.innerHTML = `
        <div style="background:rgba(20,24,42,0.95); border:2.5px solid #ff5a5f; border-radius:18px; padding:22px 32px; box-shadow:0 12px 40px rgba(255,0,51,0.45); max-width:440px;">
            <div style="font-size:28px; font-weight:900; color:#ff5a5f; margin-bottom:6px;">💥 TERASTAN AŞAĞI ATILDIN!</div>
            <div id="respawn-attacker-text" style="font-size:15px; color:#e2e8f0; margin-bottom:10px;">Rakip seni aşağı uçurdu!</div>
            <div style="background:rgba(255,90,95,0.16); border:1px solid #ff5a5f; border-radius:10px; padding:8px 12px; font-size:13px; color:#ffb703; font-weight:bold; margin-bottom:14px;">
                ⚠️ CEZA: Aktif ilerlemen sıfırlandı & -50 Kaos Puanı!
            </div>
            <div id="respawn-timer-num" style="font-size:44px; font-weight:900; color:#80ed99; line-height:1;">10</div>
            <div style="font-size:12px; color:#94a3b8; margin-top:4px; font-weight:bold;">saniye sonra koruma kalkanıyla eve döneceksin...</div>
        </div>
    `;
    document.body.appendChild(ov);
})();

// ============================================================================
// LOBİYE "BOT DOLDUR", "HEDEF KİŞİ" VE "👑 SAHİPLİĞİ AL" PANELİ EKLEME
// ============================================================================
(function injectLobbyMultiplayerPanel() {
    function mountPanel() {
        if (document.getElementById('lobby-mp-panel')) return;
        const modeSelect = document.getElementById('lobbyModeSelect');
        const launchBtn = document.getElementById('btn-launch-game');
        const anchor = modeSelect ? modeSelect.parentElement : (launchBtn ? launchBtn.parentElement : document.getElementById('lobby-overlay'));
        if (!anchor) return;

        const panel = document.createElement('div');
        panel.id = 'lobby-mp-panel';
        panel.style.cssText = `
            display: flex; flex-wrap: wrap; align-items: center; justify-content: center;
            gap: 10px; margin: 10px auto; padding: 10px 14px; max-width: 820px;
            background: rgba(15, 23, 42, 0.88); border: 1.5px solid #334155;
            border-radius: 12px; font-family: system-ui, sans-serif; color: #f8fafc; font-size: 13px;
        `;
        panel.innerHTML = `
            <span id="lobby-online-badge" style="background:rgba(128,237,153,0.16); border:1px solid #80ed99; color:#80ed99; padding:4px 10px; border-radius:20px; font-weight:900;">
                👑 Ev Sahibi Sensin | 👤 1 Oyuncu
            </span>
            <button id="btn-claim-host" type="button" style="
                display: none; padding: 5px 12px; border-radius: 20px; border: 1.5px solid #ffb703;
                background: linear-gradient(90deg, #f59e0b, #fbbf24); color: #0b1320;
                font-weight: 900; font-size: 12px; cursor: pointer;
            ">👑 Sahipliği Al</button>
            <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-weight:800; color:#ffb703;">
                <input type="checkbox" id="lobbyBotFillToggle" checked style="width:16px; height:16px; accent-color:#ffb703; cursor:pointer;">
                🤖 Boş Yerleri Botla Doldur
            </label>
            <label style="display:flex; align-items:center; gap:6px; font-weight:700; color:#cbd5e1;">
                👥 Hedef Kişi:
                <select id="lobbyPlayerCountSelect" style="background:#1e293b; color:#fff; border:1px solid #475569; border-radius:8px; padding:4px 8px; font-weight:bold; cursor:pointer;">
                    <option value="2">2 Kişi</option>
                    <option value="4">4 Kişi</option>
                    <option value="6">6 Kişi</option>
                    <option value="8" selected>8 Kişi</option>
                </select>
            </label>
            <label style="display:flex; align-items:center; gap:6px; font-weight:700; color:#38bdf8;">
                🏃 Hız:
                <select id="lobbySpeedSelect" style="background:#1e293b; color:#fff; border:1px solid #475569; border-radius:8px; padding:4px 8px; font-weight:bold; cursor:pointer;">
                    <option value="1">1.0x Normal</option>
                    <option value="1.25" selected>1.25x Hızlı</option>
                    <option value="1.5">1.5x Turbo</option>
                    <option value="1.8">1.8x Süper Kaos</option>
                </select>
            </label>
            <span id="lobby-bot-preview" style="font-size:12px; color:#94a3b8; font-weight:700;">(1 Gerçek + 7 Bot = 8 Kişi)</span>
        `;

        if (modeSelect && modeSelect.parentElement) {
            modeSelect.parentElement.insertAdjacentElement('afterend', panel);
        } else {
            anchor.insertBefore(panel, anchor.firstChild);
        }

        document.getElementById('btn-claim-host')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            socket.emit('hostDevral');
            setHeldText('👑 Ev sahipliği talep edildi ve hayalet bağlantılar temizlendi!');
        });

        document.getElementById('lobbyBotFillToggle')?.addEventListener('change', (e) => {
            lobiSunucuVerisi.botDoldur = e.target.checked;
            socket.emit('ayarlariGuncelle', { botDoldur: e.target.checked });
        });
        document.getElementById('lobbyPlayerCountSelect')?.addEventListener('change', (e) => {
            lobiSunucuVerisi.kisiSayisi = parseInt(e.target.value, 10) || 8;
            socket.emit('ayarlariGuncelle', { kisiSayisi: lobiSunucuVerisi.kisiSayisi });
        });
        document.getElementById('lobbySpeedSelect')?.addEventListener('change', (e) => {
            lobiSunucuVerisi.oyuncuHizi = parseFloat(e.target.value) || 1.25;
            socket.emit('ayarlariGuncelle', { oyuncuHizi: lobiSunucuVerisi.oyuncuHizi });
        });
    }

    mountPanel();
    window.addEventListener('DOMContentLoaded', mountPanel);
    setTimeout(mountPanel, 250);
})();

// ============================================================================
// KARAKTER SEÇİMİ & LOBİ YÖNETİMİ
// ============================================================================

function karttanKarakterOku(card) {
    if (!card) return secilenKarakterim || "Mertoli";
    const attr = card.getAttribute('data-char') || card.getAttribute('data-key') || card.id;
    const nameEl = card.querySelector('.char-name') || card.querySelector('h3');
    if (attr && attr.trim() !== "") return attr.trim();
    if (nameEl && nameEl.innerText.trim() !== "") return nameEl.innerText.trim();
    return card.innerText.split('\n')[0].trim() || "Mertoli";
}

function karakterimiUygula(charName) {
    if (!charName) return;
    secilenKarakterim = charName;
    const mappedKey = typeof charKeyCozumle === 'function' ? charKeyCozumle(charName) : 'mertoli';

    window.selectedCharKey = mappedKey;
    if (typeof selectedCharKey !== 'undefined') selectedCharKey = mappedKey;

    if (typeof CHARACTER_ROSTER !== 'undefined' && typeof createRiggedActor === 'function' && typeof myActor !== 'undefined' && myActor && myActor.rootGroup) {
        if (myActor.charKey !== mappedKey) {
            const info = CHARACTER_ROSTER.find(c => c.key === mappedKey);
            if (info) {
                const oldPos = myActor.rootGroup.position.clone();
                const oldRot = myActor.rootGroup.rotation.y;
                scene.remove(myActor.rootGroup);
                myActor = createRiggedActor(info.key, info.name, info.color);
                myActor.rootGroup.position.copy(oldPos);
                myActor.rootGroup.rotation.y = oldRot;
                myActor.rootGroup.visible = !window.isSpectatorMode;
                scene.add(myActor.rootGroup);
            }
        }
    }
    if (typeof updateSuperButtonUI === 'function') updateSuperButtonUI();
}

function yerelMaciBaslat(macVerisi = null) {
    if (macBaslatildiMi) return;
    macBaslatildiMi = true;

    if (macVerisi) {
        window.aktifMacVerisi = macVerisi;
        benHostMuyum = (socket.id === macVerisi.hostId);
        window.benHostMuyum = benHostMuyum;
        const benimKaydim = macVerisi.oyuncular?.[socket.id];
        window.isSpectatorMode = Boolean(benimKaydim?.izleyiciMi);
        if (benimKaydim?.karakter) secilenKarakterim = benimKaydim.karakter;
    }

    const p7Modal = document.getElementById('p7-gameover-modal');
    if (p7Modal) p7Modal.remove();
    const goOverlay = document.getElementById('gameover-overlay');
    if (goOverlay) goOverlay.style.display = 'none';

    const seciliKart = document.querySelector('.char-card.selected');
    karakterimiUygula(macVerisi ? secilenKarakterim : (seciliKart ? karttanKarakterOku(seciliKart) : secilenKarakterim));

    const lobbyOverlay = document.getElementById('lobby-overlay');
    if (lobbyOverlay) lobbyOverlay.style.display = 'none';

    if (typeof startNewRoundFlow === 'function') {
        startNewRoundFlow(macVerisi);
    } else if (typeof gameState !== 'undefined') {
        gameState = 'PLAYING';
    }
}

window.dogrudanOyunuBaslat = function () {
    const seciliKart = document.querySelector('.char-card.selected');
    if (seciliKart) karakterimiUygula(karttanKarakterOku(seciliKart));
    macBaslatildiMi = false;
    window.isSpectatorMode = false;
    socket.emit('oyunuBaslat', secilenKarakterim);

    setTimeout(() => {
        if (!macBaslatildiMi) yerelMaciBaslat(null);
    }, 600);
};

window.lobiyeGeriDon = function () {
    socket.emit('lobiyeDon');
    yerelLobiyeDon();
};

function yerelLobiyeDon() {
    macBaslatildiMi = false;
    window.isSpectatorMode = false;
    window.aktifMacVerisi = null;
    if (typeof roundInterval !== 'undefined' && roundInterval) clearInterval(roundInterval);
    if (typeof gameState !== 'undefined') gameState = 'LOBBY';
    window.gameState = 'LOBBY';

    const p7Modal = document.getElementById('p7-gameover-modal');
    if (p7Modal) p7Modal.remove();
    const respOverlay = document.getElementById('player-respawn-overlay');
    if (respOverlay) respOverlay.style.display = 'none';
    const goOverlay = document.getElementById('gameover-overlay');
    if (goOverlay) goOverlay.style.display = 'none';
    const lobbyOverlay = document.getElementById('lobby-overlay');
    if (lobbyOverlay) lobbyOverlay.style.display = 'flex';
    sendLobbyHeartbeat();
}

function lobiKilitleriniAc() {
    document.querySelectorAll('.char-card').forEach(card => {
        card.style.pointerEvents = 'auto';
        card.style.cursor = 'pointer';
        card.onclick = (e) => {
            e.stopPropagation();
            if (card.classList.contains('locked-by-other')) return;
            const charName = karttanKarakterOku(card);
            document.querySelectorAll('.char-card').forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');
            karakterimiUygula(charName);
            socket.emit('karakterSec', charName);
        };
    });

    const claimBtn = document.getElementById('btn-claim-host');
    if (claimBtn) {
        claimBtn.style.display = benHostMuyum ? 'none' : 'inline-block';
    }

    const launchBtn = document.getElementById('btn-launch-game');
    if (launchBtn) {
        launchBtn.disabled = !benHostMuyum;
        launchBtn.style.pointerEvents = benHostMuyum ? 'auto' : 'none';
        launchBtn.style.opacity = benHostMuyum ? '1' : '0.55';
        launchBtn.style.cursor = benHostMuyum ? 'pointer' : 'not-allowed';
        if (!launchBtn.dataset.origLabel) launchBtn.dataset.origLabel = launchBtn.innerText;
        launchBtn.innerText = benHostMuyum ? launchBtn.dataset.origLabel : '⏳ Ev Sahibi Başlatacak...';
        launchBtn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (benHostMuyum) window.dogrudanOyunuBaslat();
        };
    }
}

lobiKilitleriniAc();
window.addEventListener('DOMContentLoaded', lobiKilitleriniAc);
setTimeout(lobiKilitleriniAc, 300);

// ============================================================================
// SOCKET.IO ÇOK OYUNCULU OLAY DİNLEYİCİLERİ
// ============================================================================

socket.on('lobiGuncellendi', (veri) => {
    benHostMuyum = (socket.id === veri.hostId);
    window.benHostMuyum = benHostMuyum;

    if (veri.ayarlar) {
        const rawMode = veri.ayarlar.oyunModu || "hybrid";
        lobiSunucuVerisi.oyunModu = (rawMode === 'risk' || rawMode === 'team') ? rawMode : "hybrid";
        lobiSunucuVerisi.sure = parseInt(veri.ayarlar.sure, 10) || 180;
        lobiSunucuVerisi.botDoldur = veri.ayarlar.botDoldur !== undefined ? Boolean(veri.ayarlar.botDoldur) : true;
        lobiSunucuVerisi.kisiSayisi = parseInt(veri.ayarlar.kisiSayisi, 10) || 8;
        lobiSunucuVerisi.oyuncuHizi = parseFloat(veri.ayarlar.oyuncuHizi) || 1.25;
    }

    const benimBilgim = veri.oyuncular?.[socket.id];
    if (benimBilgim && benimBilgim.karakter) {
        secilenKarakterim = benimBilgim.karakter;
        karakterimiUygula(secilenKarakterim);
    }

    const modeSelect = document.getElementById('lobbyModeSelect');
    const timeSelect = document.getElementById('lobbyTimeSelect');
    const botToggle = document.getElementById('lobbyBotFillToggle');
    const countSelect = document.getElementById('lobbyPlayerCountSelect');

    if (modeSelect) { modeSelect.disabled = !benHostMuyum; modeSelect.value = lobiSunucuVerisi.oyunModu; }
    if (timeSelect) { timeSelect.disabled = !benHostMuyum; timeSelect.value = String(lobiSunucuVerisi.sure); }
    if (botToggle) { botToggle.disabled = !benHostMuyum; botToggle.checked = lobiSunucuVerisi.botDoldur; }
    if (countSelect) {
        countSelect.disabled = !benHostMuyum || !lobiSunucuVerisi.botDoldur;
        countSelect.value = String(lobiSunucuVerisi.kisiSayisi);
        const speedSelect = document.getElementById('lobbySpeedSelect');
        if (speedSelect) {
            speedSelect.disabled = !benHostMuyum;
            speedSelect.value = String(lobiSunucuVerisi.oyuncuHizi);
        }
    }

    const realCount = Object.keys(veri.oyuncular || {}).length;
    const botCount = lobiSunucuVerisi.botDoldur ? Math.max(0, Math.min(8 - realCount, lobiSunucuVerisi.kisiSayisi - realCount)) : 0;

    const badge = document.getElementById('lobby-online-badge');
    if (badge) {
        badge.innerText = benHostMuyum
            ? `👑 Ev Sahibi Sensin | 👤 ${realCount} Oyuncu`
            : `👤 Bağlı Oyuncu: ${realCount} (Ev Sahibi bekleniyor)`;
    }
    const preview = document.getElementById('lobby-bot-preview');
    if (preview) {
        preview.innerText = lobiSunucuVerisi.botDoldur
            ? `(${realCount} Gerçek + ${botCount} Bot = ${realCount + botCount} Kişi)`
            : `(Sadece ${realCount} Gerçek Oyuncu — Bot Yok)`;
    }

    const benimKey = charKeyCozumle(secilenKarakterim);
    document.querySelectorAll('.char-card').forEach(card => {
        const cRaw = karttanKarakterOku(card);
        const cKey = charKeyCozumle(cRaw);
        const seceSocketId = veri.secilenKarakterler ? (veri.secilenKarakterler[cRaw] || veri.secilenKarakterler[cKey]) : null;
        const statusDiv = card.querySelector('.char-status-label');

        if (cKey === benimKey) {
            card.classList.add('selected');
            card.classList.remove('locked-by-other');
            card.style.opacity = '1';
            if (statusDiv) { statusDiv.style.color = '#80ed99'; statusDiv.innerHTML = '✅ SEÇTİNİZ'; }
        } else if (seceSocketId && seceSocketId !== socket.id) {
            card.classList.remove('selected');
            card.classList.add('locked-by-other');
            card.style.opacity = '0.45';
            if (statusDiv) { statusDiv.style.color = '#ff5a5f'; statusDiv.innerHTML = '🔒 Başkası Aldı'; }
        } else {
            card.classList.remove('selected', 'locked-by-other');
            card.style.opacity = '1';
            if (statusDiv) { statusDiv.style.color = '#ffb703'; statusDiv.innerHTML = 'BOŞTA'; }
        }
    });

    lobiKilitleriniAc();
});

socket.on('lobiUyari', (msg) => setHeldText(`⚠️ ${msg}`));

socket.on('macBasliyor', (macVerisi) => {
    macBaslatildiMi = false;
    yerelMaciBaslat(macVerisi);
});

socket.on('izleyiciModuBasla', (veri) => {
    window.isSpectatorMode = true;
    if (veri?.macVerisi) {
        macBaslatildiMi = false;
        yerelMaciBaslat(veri.macVerisi);
    }
    setHeldText(`👁️ ${veri?.mesaj || 'Maç devam ediyor, izleyici modundasın!'}`);
});

socket.on('lobiyeDonuldu', () => yerelLobiyeDon());

socket.on('hostDegisti', ({ yeniHostId }) => {
    benHostMuyum = (socket.id === yeniHostId);
    window.benHostMuyum = benHostMuyum;
    lobiKilitleriniAc();
    if (benHostMuyum) setHeldText(`👑 Ev Sahibi artık sensin! Ayarları yapıp maçı başlatabilirsin.`);
});

socket.on('oyuncuAyrildi', ({ id, karakter }) => {
    if (typeof remotePlayers !== 'undefined' && remotePlayers[id]) {
        if (carriedRemotePlayer === remotePlayers[id]) {
            carriedRemotePlayer = null;
            if (typeof syncActionButtonsUI === 'function') syncActionButtonsUI();
        }
        if (remotePlayers[id].actor?.rootGroup) scene.remove(remotePlayers[id].actor.rootGroup);
        delete remotePlayers[id];
        setHeldText(`🚪 ${karakter || 'Bir oyuncu'} oyundan ayrıldı.`);
    }
});

socket.on('oyuncuGuncellendi', (v) => {
    if (!v || !v.id || typeof remotePlayers === 'undefined') return;
    let rp = remotePlayers[v.id];
    if (!rp && typeof window.createRemotePlayerEntry === 'function') {
        rp = window.createRemotePlayerEntry({ id: v.id, karakter: v.charKey || 'Mertoli', takim: v.team || null, spawnIdx: 0 });
        remotePlayers[v.id] = rp;
    }
    if (!rp) return;

    const prevRespawn = rp.respawnTimer || 0;
    rp.targetX = v.x; rp.targetY = v.y; rp.targetZ = v.z; rp.targetRotY = v.rotY;
    rp.hp = v.hp;
    rp.knockedTimer = v.knockedTimer || 0;
    rp.respawnTimer = v.respawnTimer || 0;
    rp.isThrown = Boolean(v.isThrown);
    rp.heldItemId = v.heldItemId || null;
    rp.chaosScore = v.chaosScore || 0;
    rp.missionTitle = v.missionTitle || rp.missionTitle;
    rp.completedMission = Boolean(v.completedMission);
    if (v.stats) rp.stats = v.stats;

    if (prevRespawn <= 0 && rp.respawnTimer > 0 && typeof window.onTargetThrownOffTerraceHook === 'function') {
        window.onTargetThrownOffTerraceHook(rp.charKey || rp.id, rp.name, 'Rakip');
    }

    rp.actor.walkIntensity = v.walkInt || 0;
    rp.actor.armRaiseRatio = v.armRaise || 0;
    if (v.punchTimer > 0) rp.actor.punchTimer = v.punchTimer;
    if (v.spinTimer > 0) rp.actor.spinTimer = v.spinTimer;
    if (rp.actor.shieldMesh) rp.actor.shieldMesh.visible = Boolean(v.shieldActive);
    if (rp.actor.dizzyStars) rp.actor.dizzyStars.visible = rp.knockedTimer > 0;
    rp.actor.rootGroup.visible = rp.respawnTimer <= 0;

    const statusNow = rp.knockedTimer > 0 ? '💫 BAYGIN' : (rp.respawnTimer > 0 ? '💀 CEZALI' : '');
    if (rp.lastHp !== rp.hp || rp.lastStatusText !== statusNow) {
        rp.lastHp = rp.hp;
        rp.lastStatusText = statusNow;
        rp.actor.hud.redraw(rp.hp, statusNow, rp.team);
    }
});

socket.on('botlarGuncellendi', (liste) => {
    if (benHostMuyum || !Array.isArray(liste) || typeof npcBots === 'undefined') return;
    liste.forEach(bd => {
        const bot = npcBots.find(b => b.key === bd.key);
        if (!bot) return;
        const prevRespawn = bot.respawnTimer || 0;
        bot.targetX = bd.x; bot.targetY = bd.y; bot.targetZ = bd.z; bot.targetRotY = bd.rotY;
        bot.hp = bd.hp;
        bot.knockedTimer = bd.knocked || 0;
        bot.respawnTimer = bd.respawn || 0;
        bot.isThrownBot = Boolean(bd.thrown);
        bot.chaosScore = bd.score || 0;
        bot.missionTitle = bd.mTitle || bot.missionTitle;
        if (bd.stats) bot.stats = bd.stats;
        bot.heldItem = bd.heldId ? worldItems.find(it => it.id === bd.heldId) || null : null;

        if (prevRespawn <= 0 && bot.respawnTimer > 0 && typeof window.onTargetThrownOffTerraceHook === 'function') {
            window.onTargetThrownOffTerraceHook(bot.key, bot.name, 'Rakip');
        }

        if (bot.actor.shieldMesh) bot.actor.shieldMesh.visible = Boolean(bd.shield);
        if (bot.actor.dizzyStars) bot.actor.dizzyStars.visible = bot.knockedTimer > 0;
        bot.actor.rootGroup.visible = bot.respawnTimer <= 0;
        if (bot._lastNetHp !== bot.hp || bot._lastNetKnocked !== (bot.knockedTimer > 0)) {
            bot._lastNetHp = bot.hp;
            bot._lastNetKnocked = bot.knockedTimer > 0;
            bot.actor.hud.redraw(bot.hp, bot.knockedTimer > 0 ? '💫 BAYGIN' : '', bot.team);
        }
    });
});

socket.on('banaHasarGeldi', (v) => {
    if (!v || typeof window.damagePlayer !== 'function') return;
    window.damagePlayer(v.dmg || 18, v.dirX || 0, v.dirZ || 0, v.sourceName || 'Rakip', v.saldiranId, v.staggerFrames || 0, v.statusLabel || null);
});

socket.on('botHasarIsle', (v) => {
    if (!benHostMuyum || !v || typeof npcBots === 'undefined') return;
    const bot = npcBots.find(b => b.key === v.botKey);
    if (!bot) return;
    bot._lastHitByRemoteId = v.saldiranId;
    bot._lastHitByRemoteTime = Date.now();
    if (typeof window.damageBot === 'function') {
        window.damageBot(bot, v.dmg || 20, v.dirX || 0, v.dirZ || 0, v.sourceName || 'Rakip', v.attackerTeam || null, true);
    }
});

socket.on('oyuncuTasindi', (v) => {
    if (!v || v.hedefId !== socket.id) return;
    if (v.action === 'pickup') {
        window.playerCarriedByRemoteId = v.tasiyanId;
        const tasiyan = remotePlayers?.[v.tasiyanId];
        setHeldText(`😱 ${tasiyan ? tasiyan.name : 'Rakip'} seni omzuna aldı, Dar Teras'a götürüyor!`);
    } else if (v.action === 'drop') {
        window.playerCarriedByRemoteId = null;
        myActor.rootGroup.position.set(v.x, 0, v.z);
        myActor.bodyPostureGroup.rotation.set(0, 0, 0);
        if (myActor.modelHolder) myActor.modelHolder.position.set(0, 0, 0);
    } else if (v.action === 'throw') {
        window.playerCarriedByRemoteId = null;
        window.playerIsThrown = true;
        window.playerThrownByRemoteId = v.tasiyanId;
        window.playerThrowFrames = 0;
        myActor.rootGroup.position.set(v.x, v.y, v.z);
        window.playerThrowVx = v.vx; window.playerThrowVy = v.vy; window.playerThrowVz = v.vz;
    } else if (v.action === 'escape') {
        if (carriedRemotePlayer && carriedRemotePlayer.id === v.tasiyanId) {
            carriedRemotePlayer = null;
            if (typeof syncActionButtonsUI === 'function') syncActionButtonsUI();
        }
    } else if (v.action === 'ko_credit') {
        ensureMyStats().knockouts++;
        if (typeof window.addChaosPoints === 'function') window.addChaosPoints(getChaosRule('KNOCKOUT', 50), 'PLAYER', `${v.victimName || 'Rakip'} Bayıltıldı!`);
        if (typeof window.registerComboAction === 'function') window.registerComboAction('KNOCKOUT', 1, { targetKey: v.victimKey, targetName: v.victimName });
    } else if (v.action === 'terrace_credit') {
        if (typeof myThrowOutCount !== 'undefined') myThrowOutCount++;
        ensureMyStats().terraceThrows++;
        if (typeof window.addChaosPoints === 'function') window.addChaosPoints(getChaosRule('TERRACE_THROW', 150), 'PLAYER', `${v.victimName || 'Rakip'} Terastan Atıldı!`);
        if (typeof window.registerComboAction === 'function') window.registerComboAction('TERRACE_THROW', 1, { targetKey: v.victimKey, targetName: v.victimName });
    }
});

socket.on('esyaGuncellendi', (v) => {
    if (!v || !v.itemId || typeof worldItems === 'undefined') return;
    const item = worldItems.find(it => it.id === v.itemId);
    if (!item) return;

    if (v.action === 'hold') {
        if (heldItem === item) { heldItem = null; if (typeof syncActionButtonsUI === 'function') syncActionButtonsUI(); }
        item.isThrown = false; item.isBarricade = false;
    } else if (v.action === 'place') {
        item.group.position.set(v.x, v.y || 0, v.z);
        item.group.rotation.set(0, v.rotY || 0, 0);
        item.isThrown = false; item.isBarricade = Boolean(v.isBarricade);
    } else if (v.action === 'throw') {
        item.group.position.set(v.x, v.y || 0.6, v.z);
        item.vx = v.vx; item.vy = v.vy; item.vz = v.vz;
        item.isThrown = true; item.isBarricade = false;
        item.thrownBy = remotePlayers?.[v.yapanId] || 'REMOTE';
    }
});

socket.on('sabotajUygula', (v) => {
    if (!v || typeof sabotageNodes === 'undefined') return;
    const node = sabotageNodes.find(n => n.id === v.nodeId);
    if (node && typeof window.applySabotageState === 'function') {
        window.applySabotageState(node, v.isBroken, v.actorName, false);
    }
});

socket.on('sifaGuncelle', (v) => {
    if (!v || typeof healStations === 'undefined') return;
    const st = healStations.find(s => s.type === v.type);
    if (!st) return;
    st.cooldownTimer = st.maxCooldown; st.isSabotaged = false;
    if (st.auraRing) st.auraRing.material.color.setHex(0xe63946);
    if (st.banner) st.banner.updateBanner(false, Math.ceil(st.maxCooldown / 60));
});

socket.on('kirmiziAlarmCal', (v) => {
    if (v && typeof window.trigger80PercentAlarm === 'function') {
        window.trigger80PercentAlarm(v.actorName, v.roomName, v.targetType, null, true);
    }
});

socket.on('superGucGoster', (v) => {
    if (v && typeof window.executeCharacterUltimate === 'function') {
        window.executeCharacterUltimate(false, null, true, v.charKey, { x: v.x, y: 0, z: v.z });
    }
});

socket.on('macBitirildi', (v) => {
    if (v && typeof window.endRound === 'function') {
        window.endRound(v.winnerName || 'Şampiyon', v.reasonText || 'Maç sona erdi!');
    }
});

document.getElementById('lobbyModeSelect')?.addEventListener('change', (e) => socket.emit('ayarlariGuncelle', { oyunModu: e.target.value }));
document.getElementById('lobbyTimeSelect')?.addEventListener('change', (e) => socket.emit('ayarlariGuncelle', { sure: e.target.value }));
document.getElementById('btn-rematch')?.addEventListener('click', () => window.dogrudanOyunuBaslat());
document.getElementById('btn-back-lobby')?.addEventListener('click', () => window.lobiyeGeriDon());

// ============================================================================
// ÇOKLU DOKUNMA (MULTI-TOUCH) DESTEKLİ KONTROLLER, BUTONLAR VE JOYSTICK
// ============================================================================

function callAction(fnName) {
    if (isPlayerIncapacitated()) return;
    if (typeof window[fnName] === 'function') window[fnName]();
}

function bindInstantActionButton(elId, fn) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn(e);
    }, { passive: false });
}

const actionContainer = document.getElementById('action-buttons');
if (actionContainer) actionContainer.style.touchAction = 'none';

bindInstantActionButton('sabotage-btn', () => callAction('triggerSabotage'));
bindInstantActionButton('btn-tut', () => callAction('handleTutFirlat'));
bindInstantActionButton('btn-birak', () => callAction('handleYereDizBirak'));
bindInstantActionButton('btn-vur', () => {
    if (isPlayerIncapacitated()) return;
    window._lastPlayerAttackTime = Date.now();
    if (typeof window.onPlayerPunchedMissionHook === 'function') window.onPlayerPunchedMissionHook();
    callAction('handleVur');
});
bindInstantActionButton('btn-super', () => {
    if (isPlayerIncapacitated()) return;
    window._lastPlayerAttackTime = Date.now();
    callAction('handleMySuperPower');
});

let runPointerId = null;
const runBtn = document.getElementById('btn-kos');
if (runBtn) {
    runBtn.style.touchAction = 'none';
    runBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        runPointerId = e.pointerId;
        isRunning = true;
    }, { passive: false });

    const onRunEnd = (e) => {
        if (runPointerId !== null && e.pointerId === runPointerId) {
            runPointerId = null;
            isRunning = false;
        }
    };
    window.addEventListener('pointerup', onRunEnd);
    window.addEventListener('pointercancel', onRunEnd);
}

function lerpAngle(current, target, t) {
    let diff = target - current;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;
    return current + diff * t;
}

const keys = {};
window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (e.key === 'Shift') isRunning = true;
    if (isPlayerIncapacitated() || e.repeat) return;

    if (k === 'e' || e.code === 'KeyE' || e.code === 'Space') callAction('handleTutFirlat');
    else if (k === 'g' || e.code === 'KeyG') callAction('handleYereDizBirak');
    else if (k === 'q' || e.code === 'KeyQ') callAction('triggerSabotage');
    else if (k === 'f' || e.code === 'KeyF') {
        window._lastPlayerAttackTime = Date.now();
        if (typeof window.onPlayerPunchedMissionHook === 'function') window.onPlayerPunchedMissionHook();
        callAction('handleVur');
    }
    else if (k === 'r' || e.code === 'KeyR') { window._lastPlayerAttackTime = Date.now(); callAction('handleMySuperPower'); }
});
window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
    if (e.key === 'Shift') isRunning = false;
});

const joyZone = document.getElementById('joystick-zone');
const joyKnob = document.getElementById('joystick-knob');
let joyVec = { x: 0, z: 0 }, joyActive = false, joyPointerId = null;

if (joyZone) {
    joyZone.style.touchAction = 'none';
    joyZone.addEventListener('pointerdown', (e) => {
        if (joyPointerId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        joyPointerId = e.pointerId;
        joyActive = true;
        if (joyZone.setPointerCapture) {
            try { joyZone.setPointerCapture(e.pointerId); } catch (err) { }
        }
        updateJoystick(e);
    }, { passive: false });

    const onJoyMove = (e) => {
        if (!joyActive || e.pointerId !== joyPointerId) return;
        e.preventDefault();
        updateJoystick(e);
    };
    const onJoyEnd = (e) => {
        if (!joyActive || e.pointerId !== joyPointerId) return;
        joyActive = false;
        joyPointerId = null;
        joyVec = { x: 0, z: 0 };
        if (joyKnob) joyKnob.style.transform = `translate(0px, 0px)`;
    };

    window.addEventListener('pointermove', onJoyMove, { passive: false });
    window.addEventListener('pointerup', onJoyEnd);
    window.addEventListener('pointercancel', onJoyEnd);
}

function updateJoystick(e) {
    const rect = joyZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const maxR = 38, dist = Math.hypot(dx, dy);
    if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
    if (joyKnob) joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joyVec = { x: dx / maxR, z: dy / maxR };
}

// ============================================================================
// BOT YAPAY ZEKASI (ZORLAŞTIRILMIŞ GÖREVLER + MAÇI ERKEN BİTİRMEME KURALI)
// ============================================================================

const BOT_COMBO_POOL = [
    { title: '💥 Ağır Yıkım', stages: [{ type: 'THROW_ITEM', target: 5, progress: 0 }, { type: 'SABOTAGE', target: 2, progress: 0 }, { type: 'TERRACE_THROW', target: 2, progress: 0 }] },
    { title: '🍵 Çay Baronu', stages: [{ type: 'DRINK_TEA', target: 3, progress: 0 }, { type: 'KNOCKOUT', target: 3, progress: 0 }, { type: 'TERRACE_THROW', target: 2, progress: 0 }] },
    { title: '🕵️‍♂️ Kaos Ajanı', stages: [{ type: 'SABOTAGE', target: 2, progress: 0 }, { type: 'THROW_ITEM', target: 5, progress: 0 }, { type: 'TERRACE_THROW', target: 2, progress: 0 }] },
    { title: '🥊 Ağır Abi', stages: [{ type: 'KNOCKOUT', target: 3, progress: 0 }, { type: 'DRINK_TEA', target: 3, progress: 0 }, { type: 'TERRACE_THROW', target: 2, progress: 0 }] }
];

function assignFreshBotMission(bot, idx = 0) {
    const template = BOT_COMBO_POOL[(idx + Math.floor(Math.random() * BOT_COMBO_POOL.length)) % BOT_COMBO_POOL.length];
    bot.p5Mission = JSON.parse(JSON.stringify(template));
    bot.p5Mission.currentStage = 0;
    bot.p5AlarmTriggered = false;
    bot.alerted80 = true;
    bot.missionTitle = `${bot.p5Mission.title} [1/3]`;
    bot.missionProgress = 0;
}

function initAllBotsPhase5AI() {
    if (typeof npcBots === 'undefined') return;
    npcBots.forEach((bot, idx) => {
        assignFreshBotMission(bot, idx);
        bot.respawnTimer = 0;
        bot.timesThrownOut = 0;
        bot.stats = { throws: 0, itemHits: 0, sabotages: 0, drinks: 0, knockouts: 0, terraceThrows: 0, furnitureThrows: 0, barricades: 0, timesThrownOut: 0, slips: 0 };
        bot.carryingBot = null; bot.carryingPlayer = false; bot.carriedByBot = null;
        bot.sabotageChannelNode = null; bot.sabotageChannelTicks = 0;
        bot.thrownByBot = null; bot._wasKnocked = false;
        bot._lastHitByPlayer = 0; bot._lastHitByBot = null; bot._lastHitByBotTime = 0;
        bot._lastHitByRemoteId = null; bot._lastHitByRemoteTime = 0;
        bot._stuckTicks = 0;
        bot._lastCheckX = bot.actor.rootGroup.position.x;
        bot._lastCheckZ = bot.actor.rootGroup.position.z;
        bot.actor.rootGroup.visible = true;
    });
}

function awardBotChaos(bot, points) {
    if (!bot) return;
    bot.chaosScore = Math.max(0, (bot.chaosScore || 0) + points);
    if (typeof window.recalcTeamScores === 'function') window.recalcTeamScores();
}
window.awardBotChaos = awardBotChaos;

function resetBotMissionToZero(bot) {
    if (!bot) return;
    bot.timesThrownOut = (bot.timesThrownOut || 0) + 1;
    ensureBotStats(bot).timesThrownOut++;
    awardBotChaos(bot, getChaosRule('PENALTY_THROWN_OUT', -50));

    if (bot.p5Mission) {
        bot.p5Mission.currentStage = 0;
        bot.p5Mission.stages.forEach(s => { s.progress = 0; });
        bot.p5AlarmTriggered = false;
        bot.missionTitle = `${bot.p5Mission.title} [1/3]`;
        bot.missionProgress = 0;
    }
    if (typeof alarmTargetBot !== 'undefined' && alarmTargetBot === bot) {
        alarmTargetType = null; alarmTargetBot = null;
        const banner = document.getElementById('alarm-banner');
        if (banner) banner.style.display = 'none';
    }
}

function registerBotComboAction(bot, actionType, amount = 1) {
    if (!bot || !bot.p5Mission || typeof gameState === 'undefined' || gameState !== 'PLAYING') return;
    if (typeof currentMode !== 'undefined' && currentMode === 'team') return;

    const m = bot.p5Mission;
    const stg = m.stages[m.currentStage || 0];
    if (!stg || stg.type !== actionType) return;

    stg.progress = Math.min(stg.target, (stg.progress || 0) + amount);
    if (stg.progress >= stg.target) {
        m.currentStage++;
        awardBotChaos(bot, getChaosRule('STAGE_CLEAR', 100));

        if (m.currentStage === 2 && !bot.p5AlarmTriggered) {
            bot.p5AlarmTriggered = true;
            const bPos = bot.actor.rootGroup.position;
            const bRoom = (typeof getRoomInfoAt === 'function' ? getRoomInfoAt(bPos.x, bPos.z)?.name : null) || 'EV';
            if (typeof trigger80PercentAlarm === 'function') trigger80PercentAlarm(bot.name, bRoom, 'BOT', bot);
        }

        if (m.currentStage >= 3) {
            awardBotChaos(bot, getChaosRule('MISSION_COMPLETE', 300));
            setHeldText(`🤖 ${bot.name} 3/3 görevini tamamlayıp +300 Kaos Puanı kaptı! (Maç devam ediyor)`);
            assignFreshBotMission(bot, Math.floor(Math.random() * BOT_COMBO_POOL.length));
            return;
        }
    }

    const activeIdx = Math.min(2, m.currentStage);
    const activeStg = m.stages[activeIdx];
    bot.missionTitle = `${m.title} [${activeIdx + 1}/3]`;
    bot.missionProgress = Math.min(99, Math.round(((m.currentStage + (activeStg.progress / activeStg.target)) / 3) * 100));
}
window.registerBotComboAction = registerBotComboAction;

function executeBotSabotageEffect(bot, targetNode) {
    if (!bot || !targetNode) return;
    const nextBroken = !targetNode.isBroken;
    if (typeof window.applySabotageState === 'function') {
        window.applySabotageState(targetNode, nextBroken, bot.name, false);
    }
    socket.emit('sabotajYapildi', { nodeId: targetNode.id, isBroken: nextBroken, actorName: bot.name });
    ensureBotStats(bot).sabotages++;
    awardBotChaos(bot, getChaosRule('SABOTAGE', 40));
    registerBotComboAction(bot, 'SABOTAGE', 1);
    if (bot.actor?.hud) bot.actor.hud.redraw(bot.hp, "⚡ SABOTAJ!", bot.team);
}

// ============================================================================
// ANA OYUN DÖNGÜSÜ (ANIMATE + ZORLU GÖREV KANCALARI + AĞ YAYINI)
// ============================================================================

const clock = new THREE.Clock();
let prevHeldItem = null;
let prevGameState = 'LOBBY';
let prevMyHp = 100;
let prevMyKnocked = false;
let lastNetSendTime = 0;
let lastBotSyncTime = 0;

function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.1);
    const now = clock.getElapsedTime();
    const dtScale = Math.min(2.2, Math.max(0.5, delta * 60));
    const speedMult = parseFloat(window.aktifMacVerisi?.ayarlar?.oyuncuHizi || lobiSunucuVerisi.oyuncuHizi) || 1.25;


    if (typeof myActor === 'undefined' || !myActor || !myActor.rootGroup) {
        if (typeof renderer !== 'undefined' && typeof scene !== 'undefined' && typeof camera !== 'undefined') renderer.render(scene, camera);
        return;
    }

    const meGroup = myActor.rootGroup;

    if (typeof gameState === 'undefined' || gameState !== 'PLAYING') {
        prevHeldItem = null;
        prevMyHp = 100;
        prevMyKnocked = false;
        prevGameState = typeof gameState !== 'undefined' ? gameState : 'LOBBY';
        const respOv = document.getElementById('player-respawn-overlay');
        if (respOv) respOv.style.display = 'none';
        if (typeof window.animateActorVertices === 'function') {
            window.animateActorVertices(myActor, now);
            if (typeof npcBots !== 'undefined') npcBots.forEach(b => window.animateActorVertices(b.actor, now));
        }
        if (typeof camera !== 'undefined') {
            camera.position.x += (Math.sin(now * 0.25) * 6 - camera.position.x) * 0.05;
            camera.position.y += (16 - camera.position.y) * 0.05;
            camera.position.z += (17 + Math.cos(now * 0.25) * 4 - camera.position.z) * 0.05;
            camera.lookAt(0, 1, 2);
            renderer.render(scene, camera);
        }
        return;
    }

    if (prevGameState !== 'PLAYING') {
        initAllBotsPhase5AI();
        prevMyHp = myHp;
        prevMyKnocked = false;
        prevGameState = 'PLAYING';
    }

    if (!window.isSpectatorMode) {
        if (myHp < prevMyHp && typeof window.onPlayerDamagedMissionHook === 'function') {
            window.onPlayerDamagedMissionHook();
        }
        prevMyHp = myHp;

        const isKnockedNow = window.myKnockedTimer > 0;
        if (isKnockedNow && !prevMyKnocked && typeof window.onPlayerKnockedOutMissionHook === 'function') {
            window.onPlayerKnockedOutMissionHook();
        }
        prevMyKnocked = isKnockedNow;
    }

    if (typeof window.tickMissionMechanics === 'function') {
        window.tickMissionMechanics(delta);
    }

    const currentRoom = getRoomInfoAt(meGroup.position.x, meGroup.position.z) || { name: 'DAR TERAS', isSlippery: false, floorType: 'tile' };

    if (myHitCooldown > 0) myHitCooldown--;
    if (myUltCooldown > 0) {
        myUltCooldown--;
        if (myUltCooldown % 15 === 0 && typeof updateSuperButtonUI === 'function') updateSuperButtonUI();
    }
    if (myShieldTimer > 0) {
        myShieldTimer--;
        if (myActor.shieldMesh) {
            myActor.shieldMesh.visible = true;
            myActor.shieldMesh.rotation.y += 0.08;
            if (myShieldTimer === 0) myActor.shieldMesh.visible = false;
        }
    }
    if (myDashTimer > 0) myDashTimer--;
    if (sabotageCooldown > 0) sabotageCooldown--;

    if (typeof floodTimer !== 'undefined' && floodTimer > 0) {
        floodTimer--;
        if (floodTimer === 0) {
            if (typeof clearAllWaterPuddles === 'function') clearAllWaterPuddles();
            if (typeof sabotageNodes !== 'undefined') {
                sabotageNodes.forEach(n => { if (n.id === 'valve') { n.isBroken = false; n.banner?.updateBanner(true, 0, false); } });
            }
            setHeldText(`🚰 Su baskını sona erdi, kuru odalar normale döndü!`);
        }
    }

    if (typeof reverseCtrlTimer !== 'undefined' && reverseCtrlTimer > 0) {
        reverseCtrlTimer--;
        if (reverseCtrlTimer === 0) {
            if (typeof healStations !== 'undefined') {
                healStations.forEach(st => { st.isSabotaged = false; if (st.banner && st.cooldownTimer === 0) st.banner.updateBanner(true, 0, false); });
            }
            if (typeof sabotageNodes !== 'undefined') {
                sabotageNodes.forEach(n => { if (n.id === 'socket') { n.isBroken = false; n.banner?.updateBanner(true, 0, false); } });
            }
            setHeldText(`🔧 Kombi düzeldi, kontroller normale döndü!`);
        }
    }

    if (typeof blackoutTimer !== 'undefined' && blackoutTimer > 0) {
        blackoutTimer--;
        if (blackoutTimer === 0) {
            hemiLight.intensity = 0.54; dirLight.intensity = 0.68;
            mySpotLight.intensity = 0.58; flashlight.intensity = 0.0;
            if (typeof sabotageNodes !== 'undefined') {
                sabotageNodes.forEach(n => { if (n.id === 'breaker') { n.isBroken = false; n.banner?.updateBanner(true, 0, false); } });
            }
            setHeldText(`💡 Elektrikler Geldi!`);
        }
    }

    if (typeof flashlight !== 'undefined' && flashlight && typeof flashTarget !== 'undefined') {
        flashlight.position.set(meGroup.position.x, 1.35, meGroup.position.z);
        flashTarget.position.set(meGroup.position.x + lastMoveDir.x * 6, 0.5, meGroup.position.z + lastMoveDir.z * 6);
    }

    if (typeof sabotageNodes !== 'undefined') {
        const curStg = activeMission?.stages?.[activeMission.currentStage];
        const needsSabotage = curStg && (curStg.type === 'SABOTAGE' || curStg.type === 'DOUBLE_SABOTAGE' || curStg.requirements?.some(r => r.type === 'SABOTAGE'));
        sabotageNodes.forEach(node => {
            const showArrow = !isPlayerIncapacitated() && (node.isBroken || needsSabotage);
            node.arrow.visible = !!showArrow;
            if (showArrow) {
                const ang = Math.atan2(node.x - meGroup.position.x, node.z - meGroup.position.z);
                const dist = Math.hypot(node.x - meGroup.position.x, node.z - meGroup.position.z);
                node.arrow.position.set(meGroup.position.x + Math.sin(ang) * 1.45, 0.25, meGroup.position.z + Math.cos(ang) * 1.45);
                node.arrow.rotation.y = ang;
                if (dist < 2.8) {
                    const sBtn = document.getElementById('sabotage-btn');
                    if (sBtn) sBtn.innerText = node.isBroken ? `🔧 TAMİR ET: ${node.name} [Q]` : `⚡ SABOTE ET: ${node.name} [Q]`;
                }
            }
        });
    }

    // OYUNCU HAREKETİ, BAYGINLIK VE TERASTAN ATILMA CEZASI
    if (!window.isSpectatorMode) {
        if (window.playerRespawnTimer > 0) {
            window.playerRespawnTimer--;
            const respOv = document.getElementById('player-respawn-overlay');
            const numEl = document.getElementById('respawn-timer-num');
            if (respOv) respOv.style.display = 'flex';
            if (numEl) numEl.innerText = Math.max(1, Math.ceil(window.playerRespawnTimer / 60));

            if (window.playerRespawnTimer === 0) {
                if (respOv) respOv.style.display = 'none';
                meGroup.visible = true;
                meGroup.position.set(0, 0, 0);
                myActor.bodyPostureGroup.rotation.set(0, 0, 0);
                if (myActor.modelHolder) myActor.modelHolder.position.set(0, 0, 0);
                if (myActor.dizzyStars) myActor.dizzyStars.visible = false;
                myHp = 100; prevMyHp = 100; myShieldTimer = 180;
                myActor.hud.redraw(100, "🛡️ GERİ DÖNDÜN!", myTeam);
                setHeldText(`🔄 10 sn ceza bitti! Koruma kalkanıyla eve döndün.`);
            }
        } else if (window.playerIsThrown) {
            window.playerThrowFrames++;
            const nx = meGroup.position.x + window.playerThrowVx;
            const nz = meGroup.position.z + window.playerThrowVz;
            if (nz > 13.5 || canMoveTo(nx, nz, true)) { meGroup.position.x = nx; meGroup.position.z = nz; }
            else { window.playerThrowVx *= -0.45; window.playerThrowVz *= -0.45; }
            meGroup.position.y += window.playerThrowVy;
            window.playerThrowVy -= 0.016;
            myActor.bodyPostureGroup.rotation.x += 0.18;
            myActor.bodyPostureGroup.rotation.z = Math.PI / 2;

            if (window.playerThrowFrames > 20 && (meGroup.position.z > 15.8 || meGroup.position.y < -1.0)) {
                const attackerBot = window.playerThrownByBot;
                const attackerRemoteId = window.playerThrownByRemoteId;
                const attackerRemote = attackerRemoteId ? remotePlayers?.[attackerRemoteId] : null;
                const attackerLabel = attackerRemote ? attackerRemote.name : (attackerBot ? attackerBot.name : 'Rakip');

                window.playerIsThrown = false; window.playerThrowFrames = 0;
                window.myKnockedTimer = 0; window.playerCarriedByBot = null;
                window.playerCarriedByRemoteId = null; window.playerThrownByBot = null;
                window.playerThrownByRemoteId = null;
                window.playerRespawnTimer = 10 * 60;

                meGroup.visible = false; meGroup.position.set(0, -20, 0);
                if (myActor.dizzyStars) myActor.dizzyStars.visible = false;

                const attText = document.getElementById('respawn-attacker-text');
                if (attText) attText.innerText = `${attackerLabel} seni Dar Teras'tan aşağı uçurdu!`;

                if (attackerRemoteId) {
                    socket.emit('oyuncuTasi', {
                        action: 'terrace_credit',
                        hedefId: attackerRemoteId,
                        victimKey: selectedCharKey,
                        victimName: myActor.displayName
                    });
                } else if (attackerBot && benHostMuyum) {
                    ensureBotStats(attackerBot).terraceThrows++;
                    awardBotChaos(attackerBot, getChaosRule('TERRACE_THROW', 150));
                    registerBotComboAction(attackerBot, 'TERRACE_THROW', 1);
                }

                if (typeof window.resetPlayerMissionToZero === 'function') {
                    window.resetPlayerMissionToZero(attackerLabel);
                }
            } else if (meGroup.position.y <= 0 && meGroup.position.z <= 15.8) {
                meGroup.position.y = 0;
                window.playerThrowVx *= 0.5; window.playerThrowVz *= 0.5;
                if (Math.hypot(window.playerThrowVx, window.playerThrowVz) < 0.03) {
                    window.playerIsThrown = false; window.playerThrowFrames = 0;
                    myActor.bodyPostureGroup.rotation.set(0, 0, 0);
                    if (myActor.modelHolder) myActor.modelHolder.position.set(0, 0, 0);
                }
            }
        } else if (window.myKnockedTimer > 0) {
            window.myKnockedTimer--;
            if (myActor.dizzyStars) myActor.dizzyStars.rotation.y += 0.09;
            if (window.myKnockedTimer % 15 === 0) {
                const secLeft = (window.myKnockedTimer / 60).toFixed(1);
                myActor.hud.redraw(0, window.myKnockedTimer < 90 ? `KURTULUYORSUN ${secLeft}s!` : `💫 BAYGIN ${secLeft}s`, myTeam);
            }

            if (window.playerCarriedByRemoteId && remotePlayers?.[window.playerCarriedByRemoteId]) {
                const cGroup = remotePlayers[window.playerCarriedByRemoteId].actor.rootGroup;
                const rightX = Math.cos(cGroup.rotation.y) * 0.22;
                const rightZ = -Math.sin(cGroup.rotation.y) * 0.22;
                meGroup.position.set(cGroup.position.x + rightX, FIXED_CHAR_HEIGHT * 0.62, cGroup.position.z + rightZ);
                meGroup.rotation.y = cGroup.rotation.y;
                if (myActor.modelHolder) myActor.modelHolder.position.set(FIXED_CHAR_HEIGHT * 0.42, 0, 0);
                myActor.bodyPostureGroup.rotation.set(0.25, 0, Math.PI / 2);
            } else if (!window.playerCarriedByBot) {
                if (myActor.modelHolder) myActor.modelHolder.position.set(0, 0, 0);
                myActor.bodyPostureGroup.rotation.x = 0;
                myActor.bodyPostureGroup.rotation.z += (Math.PI / 2 - myActor.bodyPostureGroup.rotation.z) * 0.22;
            }

            if (window.myKnockedTimer === 0) {
                myHp = 55; prevMyHp = 55; myShieldTimer = 90;
                if (myActor.dizzyStars) myActor.dizzyStars.visible = false;
                if (myActor.modelHolder) myActor.modelHolder.position.set(0, 0, 0);
                myActor.bodyPostureGroup.rotation.set(0, 0, 0);

                if (window.playerCarriedByRemoteId) {
                    socket.emit('oyuncuTasi', { action: 'escape', hedefId: window.playerCarriedByRemoteId });
                    window.playerCarriedByRemoteId = null;
                    meGroup.position.y = 0;
                }
                if (window.playerCarriedByBot) {
                    const cBot = window.playerCarriedByBot;
                    cBot.carryingPlayer = false; window.playerCarriedByBot = null;
                    meGroup.position.set(cBot.actor.rootGroup.position.x + 1.0, 0, cBot.actor.rootGroup.position.z - 1.0);
                }
                myActor.hud.redraw(myHp, "💪 AYILDIN!", myTeam);
                setHeldText(`💪 Ayıldın! (55 HP) Hemen çay içip toparlan!`);
            }
        } else {
            let inputX = joyVec.x, inputZ = joyVec.z;
            if (keys['w'] || keys['arrowup']) inputZ -= 1;
            if (keys['s'] || keys['arrowdown']) inputZ += 1;
            if (keys['a'] || keys['arrowleft']) inputX -= 1;
            if (keys['d'] || keys['arrowright']) inputX += 1;

            if (typeof reverseCtrlTimer !== 'undefined' && reverseCtrlTimer > 0) { inputX *= -1; inputZ *= -1; }
            const inputLen = Math.hypot(inputX, inputZ);
            if (inputLen > 1) { inputX /= inputLen; inputZ /= inputLen; }

            if (mySpeedBoostTimer > 0) mySpeedBoostTimer--;
            if (myPuddleCooldown > 0) myPuddleCooldown--;

            let maxSpeed = ((isRunning || mySpeedBoostTimer > 0) ? 0.195 : 0.135) * speedMult;
            if (selectedCharKey === 'berlinyo') maxSpeed *= 1.08;
            if ((heldItem && heldItem.weight === 'heavy') || carriedBot || carriedRemotePlayer) maxSpeed *= (selectedCharKey === 'mertoli' ? 0.85 : 0.72);
            else if (heldItem && heldItem.weight === 'medium') maxSpeed *= 0.85;

            const isFloorSlipperyNow = currentRoom.isSlippery || (typeof floodTimer !== 'undefined' && floodTimer > 0);
            const floorGrip = (isFloorSlipperyNow && selectedCharKey !== 'zaffline') ? 0.055 : 0.22;

            if (mySlipTimer > 0) {
                mySlipTimer--;
                velX *= 0.96; velZ *= 0.96;
                meGroup.rotation.y += 0.32;
                if (mySlipTimer === 0) myActor.hud.redraw(myHp, "", myTeam);
            } else if (myDashTimer <= 0) {
                velX += (inputX * maxSpeed - velX) * floorGrip;
                velZ += (inputZ * maxSpeed - velZ) * floorGrip;
            }

            const speedNow = Math.hypot(velX, velZ);
            if (speedNow > 0.008) {
                const stepX = velX * dtScale;
                const stepZ = velZ * dtScale;
                if (canMoveTo(meGroup.position.x + stepX, meGroup.position.z)) meGroup.position.x += stepX;
                else velX *= -0.4;
                if (canMoveTo(meGroup.position.x, meGroup.position.z + stepZ)) meGroup.position.z += stepZ;
                else velZ *= -0.4;

                if (mySlipTimer === 0 && myActor.spinTimer <= 0) {
                    lastMoveDir = { x: velX / speedNow, z: velZ / speedNow };
                    meGroup.rotation.y = lerpAngle(meGroup.rotation.y, Math.atan2(velX, velZ), isFloorSlipperyNow ? 0.12 : 0.24);
                }
                myActor.walkPhase += delta * (isRunning ? 17 : 13);
                myActor.walkIntensity += (1.0 - myActor.walkIntensity) * 0.22;
                meGroup.position.y = Math.abs(Math.sin(myActor.walkPhase)) * 0.08;
            } else {
                myActor.walkIntensity *= 0.82;
                meGroup.position.y = 0;
            }

            if (myActor.spinTimer > 0) { myActor.spinTimer--; meGroup.rotation.y += 0.45; }

            if (typeof placementPreview !== 'undefined' && placementPreview && (heldItem || carriedBot || carriedRemotePlayer)) {
                const pt = getPlacementTarget();
                placementPreview.position.set(pt.x, 0.04, pt.z);
                placementPreview.rotation.y = pt.rotY;
                if (typeof prevPlane !== 'undefined' && prevPlane) prevPlane.material.color.setHex(pt.snappedToDoor ? 0xffb800 : 0x80ed99);
            }

            const targetCarryState = (heldItem || carriedBot || carriedRemotePlayer) ? 1.0 : 0.0;
            myActor.armRaiseRatio += (targetCarryState - myActor.armRaiseRatio) * 0.18;

            let postureTiltX = 0, postureTiltZ = 0;
            if (mySlipTimer > 0) { postureTiltX = -0.45; postureTiltZ = Math.sin(now * 25) * 0.25; }
            else if (myActor.pickupBendTimer > 0) { postureTiltX = Math.sin((myActor.pickupBendTimer / 18) * Math.PI) * 0.55; myActor.pickupBendTimer--; }
            else if (carriedBot || carriedRemotePlayer) { postureTiltX = 0.14; postureTiltZ = Math.sin(myActor.walkPhase) * 0.08 * myActor.walkIntensity; }
            else if (heldItem && heldItem.weight === 'heavy') { postureTiltX = -0.18; postureTiltZ = Math.sin(myActor.walkPhase) * 0.09 * myActor.walkIntensity; }
            else if (heldItem) { postureTiltX = -0.08; }

            if (myActor.punchTimer > 0) {
                window._lastPlayerAttackTime = Date.now();
                postureTiltX += Math.sin((myActor.punchTimer / 14) * Math.PI) * 0.35;
                myActor.punchTimer--;
            }

            myActor.bodyPostureGroup.rotation.x = postureTiltX;
            myActor.bodyPostureGroup.rotation.z = postureTiltZ;
            if (typeof window.animateActorVertices === 'function') window.animateActorVertices(myActor, now);
        }
    }

    // UZAK GERÇEK OYUNCULARI YUMUŞAK İNTERPOLE ET
    if (typeof remotePlayers !== 'undefined') {
        Object.values(remotePlayers).forEach(rp => {
            if (!rp || !rp.actor || !rp.actor.rootGroup) return;
            const rGroup = rp.actor.rootGroup;

            if (carriedRemotePlayer === rp) {
                const rightVecX = Math.cos(meGroup.rotation.y) * 0.22;
                const rightVecZ = -Math.sin(meGroup.rotation.y) * 0.22;
                const shoulderY = meGroup.position.y + FIXED_CHAR_HEIGHT * 0.62;
                rGroup.position.set(meGroup.position.x + rightVecX, shoulderY, meGroup.position.z + rightVecZ);
                rGroup.rotation.y = meGroup.rotation.y;
                rp.actor.modelHolder.position.set(FIXED_CHAR_HEIGHT * 0.42, 0, 0);
                rp.actor.bodyPostureGroup.rotation.set(0.25, 0, Math.PI / 2);
            } else {
                rGroup.position.x += (rp.targetX - rGroup.position.x) * 0.28;
                rGroup.position.y += (rp.targetY - rGroup.position.y) * 0.28;
                rGroup.position.z += (rp.targetZ - rGroup.position.z) * 0.28;
                rGroup.rotation.y = lerpAngle(rGroup.rotation.y, rp.targetRotY, 0.28);

                if (rp.knockedTimer > 0) {
                    if (rp.actor.dizzyStars) rp.actor.dizzyStars.rotation.y += 0.09;
                    rp.actor.modelHolder.position.set(0, 0, 0);
                    rp.actor.bodyPostureGroup.rotation.z += (Math.PI / 2 - rp.actor.bodyPostureGroup.rotation.z) * 0.2;
                } else {
                    rp.actor.modelHolder.position.set(0, 0, 0);
                    rp.actor.bodyPostureGroup.rotation.set(0, 0, 0);
                }
            }

            if (rp.actor.punchTimer > 0) rp.actor.punchTimer--;
            if (rp.actor.spinTimer > 0) { rp.actor.spinTimer--; rGroup.rotation.y += 0.45; }
            if (rp.actor.walkIntensity > 0.05) rp.actor.walkPhase += delta * 14;
            if (typeof window.animateActorVertices === 'function') window.animateActorVertices(rp.actor, now);

            if (rp.heldItemId && typeof worldItems !== 'undefined') {
                const rItem = worldItems.find(it => it.id === rp.heldItemId);
                if (rItem && !rItem.isThrown && rItem !== heldItem) {
                    const hx = rGroup.position.x + Math.sin(rGroup.rotation.y) * 0.68;
                    const hz = rGroup.position.z + Math.cos(rGroup.rotation.y) * 0.68;
                    rItem.group.position.set(hx, FIXED_CHAR_HEIGHT * 0.48, hz);
                    rItem.group.rotation.y = rGroup.rotation.y;
                }
            }
        });
    }

    // KAYGAN BİRİKİNTİLER
    const playerSpeedNow = Math.hypot(velX, velZ);
    if (typeof slipperyPuddles !== 'undefined') {
        slipperyPuddles.forEach(puddle => {
            if (!isPlayerIncapacitated() && selectedCharKey !== 'zaffline' && myShieldTimer === 0 && mySlipTimer === 0 && myPuddleCooldown === 0 && playerSpeedNow > 0.07) {
                const dMe = Math.hypot(meGroup.position.x - puddle.x, meGroup.position.z - puddle.z);
                if (dMe < puddle.radius) {
                    mySlipTimer = 55; myPuddleCooldown = 140;
                    ensureMyStats().slips++;
                    velX = lastMoveDir.x * 0.24; velZ = lastMoveDir.z * 0.24;
                    const slipMsg = puddle.style === 'oil' ? "YAĞDA KAYDI! 🛢️" : (puddle.style === 'foam' ? "KÖPÜKTE KAYDI! 🫧" : "SUDA KAYDI! 🌊");
                    myActor.hud.redraw(myHp, slipMsg, myTeam);
                    if (typeof spawnHealVisualEffect === 'function') spawnHealVisualEffect(meGroup.position.x, meGroup.position.z, 0x00d2ff);
                    if (heldItem) {
                        heldItem.vx = lastMoveDir.x * 0.35; heldItem.vz = lastMoveDir.z * 0.35; heldItem.vy = 0.18;
                        heldItem.isThrown = true;
                        socket.emit('esyaGuncelle', { itemId: heldItem.id, action: 'throw', x: heldItem.group.position.x, y: heldItem.group.position.y, z: heldItem.group.position.z, vx: heldItem.vx, vy: heldItem.vy, vz: heldItem.vz });
                        heldItem = null;
                        if (typeof syncActionButtonsUI === 'function') syncActionButtonsUI();
                    }
                }
            }

            if (benHostMuyum && typeof npcBots !== 'undefined') {
                npcBots.forEach(bot => {
                    if (bot.respawnTimer > 0) return;
                    if (bot.knockedTimer <= 0 && bot.staggerTimer <= 0 && bot.puddleCooldown <= 0 && bot !== carriedBot && !bot.carriedByBot) {
                        const bPos = bot.actor.rootGroup.position;
                        if (bot.hp > 65 && Math.hypot(bPos.x - puddle.x, bPos.z - puddle.z) < puddle.radius) {
                            bot.staggerTimer = 55; bot.puddleCooldown = 160;
                            ensureBotStats(bot).slips++;
                            bot.knockbackVx = bot.vx * 3.0; bot.knockbackVz = bot.vz * 3.0;
                            bot.actor.hud.redraw(bot.hp, "KAYIP DÜŞTÜ! 🧼", bot.team);
                            if (typeof spawnHealVisualEffect === 'function') spawnHealVisualEffect(bPos.x, bPos.z, 0x00d2ff);
                        }
                    }
                });
            }
        });
    }

    // ŞİFA / ÇAY / KAHVE İSTASYONLARI
    if (typeof healStations !== 'undefined') {
        healStations.forEach(st => {
            if (st.steamParticles) {
                st.steamParticles.forEach((p, idx) => {
                    p.visible = st.cooldownTimer === 0;
                    p.position.y = 1.3 + ((now * 0.8 + idx * 0.35) % 1.0);
                });
            }
            if (st.cooldownTimer > 0) {
                st.cooldownTimer--;
                if (st.cooldownTimer % 30 === 0 && st.banner) st.banner.updateBanner(false, Math.ceil(st.cooldownTimer / 60));
                if (st.cooldownTimer === 0) {
                    st.isSabotaged = false;
                    if (st.auraRing) st.auraRing.material.color.setHex(0x80ed99);
                    if (st.banner) st.banner.updateBanner(true, 0);
                }
                return;
            }

            const pulse = 1 + Math.sin(now * 5) * 0.08;
            if (st.auraRing) st.auraRing.scale.set(pulse, pulse, 1);

            if (!isPlayerIncapacitated()) {
                const distMe = Math.hypot(meGroup.position.x - st.x, meGroup.position.z - st.z);
                const m = window.activeMission || (typeof activeMission !== 'undefined' ? activeMission : null);
                const stgType = m?.stages?.[m.currentStage]?.type;
                const isDrinkNeeded = (stgType === 'DRINK_TEA' || stgType === 'DRINK_UNIQUE' || m?.type === 'RISK_EMBARGO' || m?.type === 'RISK_SHADOW');

                if (distMe < 2.25 && (myHp < 100 || st.speedBoost > 0 || isDrinkNeeded)) {
                    const bonus = selectedCharKey === 'madik_osman' ? 10 : 0;
                    myHp = Math.min(100, myHp + st.heal + bonus);
                    prevMyHp = myHp;
                    if (st.speedBoost > 0) mySpeedBoostTimer = st.speedBoost;
                    myHealsUsedCount++;
                    ensureMyStats().drinks++;
                    if (typeof window.addChaosPoints === 'function') window.addChaosPoints(getChaosRule('DRINK_TEA', 20), 'PLAYER', `${st.title} İçildi!`);
                    if (typeof window.registerComboAction === 'function') window.registerComboAction('DRINK_TEA', 1, { stationType: st.type });
                    myActor.hud.redraw(myHp, `+${st.heal + bonus} HP ŞİFA!`, myTeam);
                    if (typeof spawnHealVisualEffect === 'function') spawnHealVisualEffect(meGroup.position.x, meGroup.position.z);
                    st.cooldownTimer = st.maxCooldown; st.isSabotaged = false;
                    if (st.auraRing) st.auraRing.material.color.setHex(0xe63946);
                    if (st.banner) st.banner.updateBanner(false, Math.ceil(st.maxCooldown / 60));
                    socket.emit('sifaKullanildi', { type: st.type });
                    setHeldText(`🍵 ${st.title} İçildi! (Canın: ${myHp} HP)`);
                    return;
                }
            }

            if (benHostMuyum && typeof npcBots !== 'undefined') {
                for (const bot of npcBots) {
                    if (bot.respawnTimer > 0) continue;
                    const botNeedsTea = bot.p5Mission?.stages?.[bot.p5Mission.currentStage]?.type === 'DRINK_TEA';
                    if (bot.knockedTimer <= 0 && bot !== carriedBot && !bot.carriedByBot && !bot.carryingBot && !bot.carryingPlayer && (bot.hp < 85 || botNeedsTea)) {
                        const distBot = Math.hypot(bot.actor.rootGroup.position.x - st.x, bot.actor.rootGroup.position.z - st.z);
                        if (distBot < 2.35) {
                            if (st.isSabotaged) {
                                bot.hp = 0; bot.knockedTimer = 420;
                                bot.actor.dizzyStars.visible = true;
                                bot.actor.hud.redraw(0, "ZEHİRLENDİ! ☠️", bot.team);
                                setHeldText(`🕵️‍♂️ TUZAK İŞLEDİ! ${bot.name} ilaçlı çayı içip bayıldı!`);
                            } else {
                                bot.hp = Math.min(100, bot.hp + st.heal);
                                ensureBotStats(bot).drinks++;
                                awardBotChaos(bot, getChaosRule('DRINK_TEA', 20));
                                registerBotComboAction(bot, 'DRINK_TEA', 1);
                                bot.actor.hud.redraw(bot.hp, `+${st.heal} HP İÇTİ! 🍵`, bot.team);
                                if (typeof spawnHealVisualEffect === 'function') spawnHealVisualEffect(bot.actor.rootGroup.position.x, bot.actor.rootGroup.position.z);
                            }
                            st.isSabotaged = false; st.cooldownTimer = st.maxCooldown;
                            if (st.auraRing) st.auraRing.material.color.setHex(0xe63946);
                            if (st.banner) st.banner.updateBanner(false, Math.ceil(st.maxCooldown / 60));
                            socket.emit('sifaKullanildi', { type: st.type });
                            break;
                        }
                    }
                }
            }
        });
    }

    if (typeof healPopEffects !== 'undefined') {
        for (let i = healPopEffects.length - 1; i >= 0; i--) {
            const eff = healPopEffects[i];
            eff.life--;
            eff.mesh.position.y += 0.05;
            eff.mesh.scale.multiplyScalar(eff.scaleMult || 1.03);
            eff.mesh.material.opacity = eff.life / 36;
            if (eff.life <= 0) { scene.remove(eff.mesh); healPopEffects.splice(i, 1); }
        }
    }

    // OYUNCU EŞYA FIRLATMA / BARİKAT / BAŞKA ODAYA DİZME ALGILAMA
    if (typeof heldItem !== 'undefined') {
        if (prevHeldItem && heldItem === null) {
            const isActuallyThrown = prevHeldItem.isThrown || Math.hypot(prevHeldItem.vx || 0, prevHeldItem.vz || 0) > 0.05;
            if (isActuallyThrown && !prevHeldItem._throwCounted) {
                prevHeldItem._throwCounted = true;
                prevHeldItem.thrownBy = 'PLAYER';
                ensureMyStats().throws++;
                if (typeof window.addChaosPoints === 'function') window.addChaosPoints(getChaosRule('THROW_ITEM', 15), 'PLAYER', 'Eşya Fırlatıldı');
                if (typeof window.registerComboAction === 'function') window.registerComboAction('THROW_ITEM', 1);
            } else if (!isActuallyThrown) {
                const pos = prevHeldItem.group.position;
                if (prevHeldItem.isBarricade) {
                    let doorKey = `${Math.round(pos.x / 2)}_${Math.round(pos.z / 2)}`;
                    if (typeof doors !== 'undefined') {
                        let bestD = 4.0, bestIdx = -1;
                        doors.forEach((d, idx) => {
                            const dist = Math.hypot(pos.x - d.centerX, pos.z - d.centerZ);
                            if (dist < bestD) { bestD = dist; bestIdx = idx; }
                        });
                        if (bestIdx >= 0) doorKey = `door_${bestIdx}`;
                    }
                    ensureMyStats().barricades++;
                    if (typeof window.addChaosPoints === 'function') window.addChaosPoints(getChaosRule('BARRICADE', 25), 'PLAYER', 'Kapı Barikatı Kuruldu!');
                    if (typeof window.registerComboAction === 'function') window.registerComboAction('BARRICADE_DOOR', 1, { doorKey });
                }

                const origRoom = getRoomInfoAt(prevHeldItem.origX, prevHeldItem.origZ)?.name || '';
                const nowRoom = getRoomInfoAt(pos.x, pos.z)?.name || '';
                if (nowRoom && origRoom && nowRoom !== origRoom && typeof window.registerComboAction === 'function') {
                    window.registerComboAction('PLACE_ITEM_OTHER_ROOM', 1, { roomName: nowRoom, itemName: prevHeldItem.name });
                }
            }
        }
        prevHeldItem = heldItem;
    }

    if (heldItem && !isPlayerIncapacitated()) {
        heldItem.liftProgress = Math.min(1, heldItem.liftProgress + 0.12);
        const forwardOffset = heldItem.weight === 'heavy' ? 0.78 : 0.65;
        const holdHeight = heldItem.weight === 'heavy' ? (FIXED_CHAR_HEIGHT * 0.52) : (FIXED_CHAR_HEIGHT * 0.46);
        const handX = meGroup.position.x + Math.sin(meGroup.rotation.y) * forwardOffset;
        const handZ = meGroup.position.z + Math.cos(meGroup.rotation.y) * forwardOffset;
        const handY = meGroup.position.y + (holdHeight * heldItem.liftProgress) + Math.sin(myActor.walkPhase) * 0.05 * myActor.walkIntensity;
        heldItem.group.position.set(handX, handY, handZ);
        heldItem.group.rotation.y = meGroup.rotation.y;
        heldItem.group.rotation.x = -myActor.bodyPostureGroup.rotation.x * 0.6;
    }

    if (carriedBot && !isPlayerIncapacitated()) {
        if (carriedBot.carriedByBot) { carriedBot.carriedByBot.carryingBot = null; carriedBot.carriedByBot = null; }
        const cGroup = carriedBot.actor.rootGroup;
        const isStruggling = carriedBot.knockedTimer < 120;
        const struggleShake = isStruggling ? Math.sin(now * 38) * 0.18 : 0;
        const rightVecX = Math.cos(meGroup.rotation.y) * 0.22;
        const rightVecZ = -Math.sin(meGroup.rotation.y) * 0.22;
        const shoulderY = meGroup.position.y + FIXED_CHAR_HEIGHT * 0.62 + Math.abs(Math.sin(myActor.walkPhase)) * 0.06 * myActor.walkIntensity;
        cGroup.position.set(meGroup.position.x + rightVecX, shoulderY, meGroup.position.z + rightVecZ);
        cGroup.rotation.y = meGroup.rotation.y;
        carriedBot.actor.modelHolder.position.set(FIXED_CHAR_HEIGHT * 0.42, 0, 0);
        carriedBot.actor.bodyPostureGroup.rotation.set(0.25 + struggleShake, 0, Math.PI / 2 + struggleShake);
        if (typeof window.animateActorVertices === 'function') window.animateActorVertices(carriedBot.actor, now);
    }

    // FIRLATILAN EŞYALAR FİZİK, İSABET VE TERASTAN MOBİLYA ATMA
    if (typeof worldItems !== 'undefined') {
        worldItems.forEach(item => {
            if (!item.isThrown) return;
            const nx = item.group.position.x + item.vx, nz = item.group.position.z + item.vz;
            const overTerraceEdge = nz > 13.5 && nx >= -3.5 && nx <= 8.5;
            if (overTerraceEdge || canMoveTo(nx, nz, false, true)) { item.group.position.x = nx; item.group.position.z = nz; }
            else { item.vx *= -0.45; item.vz *= -0.45; }
            item.group.position.y += item.vy; item.vy -= 0.016; item.group.rotation.x += 0.14;

            if (item.group.position.z > 15.8 || item.group.position.y < -1.0) {
                if (item.thrownBy === 'PLAYER' && item.weight === 'heavy') {
                    ensureMyStats().furnitureThrows++;
                    if (typeof window.addChaosPoints === 'function') {
                        window.addChaosPoints(getChaosRule('TERRACE_FURNITURE', 90), 'PLAYER', `${item.name} Terastan Uçuruldu!`);
                    }
                    if (typeof window.registerComboAction === 'function') {
                        window.registerComboAction('TERRACE_FURNITURE', 1, { itemName: item.name });
                    }
                    setHeldText(`🚛 ${item.name} DAR TERASTAN AŞAĞI UÇURULDU!`);
                }
                item.group.position.set(item.origX, 0, item.origZ);
                item.group.rotation.set(0, 0, 0);
                item.vx = 0; item.vy = 0; item.vz = 0;
                item.isThrown = false; item._throwCounted = false; item.thrownBy = null; item._hitRemoteIds = null;
                return;
            }

            const dmg = item.weight === 'heavy' ? 40 : (item.weight === 'medium' ? 30 : 20);
            const spd = Math.hypot(item.vx, item.vz) || 1;
            const throwerTeam = item.thrownBy === 'PLAYER' ? myTeam : (item.thrownBy && item.thrownBy.team ? item.thrownBy.team : null);

            if (!isPlayerIncapacitated() && item.thrownBy !== 'PLAYER' && !areTeammates(throwerTeam, myTeam)) {
                const distMe = Math.hypot(meGroup.position.x - item.group.position.x, meGroup.position.z - item.group.position.z);
                if (distMe < 1.35 && myHitCooldown <= 0) {
                    const attackerRemoteId = (item.thrownBy && item.thrownBy.id && remotePlayers?.[item.thrownBy.id]) ? item.thrownBy.id : null;
                    window.damagePlayer(Math.round(dmg * 0.65), item.vx / spd, item.vz / spd, item.thrownBy?.name ? `${item.thrownBy.name} (${item.name})` : item.name, attackerRemoteId);
                    item.vx *= -0.25; item.vz *= -0.25; item.vy = 0.08;
                }
            }

            if (item.thrownBy === 'PLAYER' && typeof remotePlayers !== 'undefined') {
                Object.values(remotePlayers).forEach(rp => {
                    if (rp.respawnTimer > 0 || rp.knockedTimer > 0 || areTeammates(myTeam, rp.team)) return;
                    const distR = Math.hypot(rp.actor.rootGroup.position.x - item.group.position.x, rp.actor.rootGroup.position.z - item.group.position.z);
                    if (distR < 1.35 && !item._hitRemoteIds?.[rp.id]) {
                        if (!item._hitRemoteIds) item._hitRemoteIds = {};
                        item._hitRemoteIds[rp.id] = true;
                        playSoundEffect('hit');
                        ensureMyStats().itemHits++;
                        if (typeof window.addChaosPoints === 'function') window.addChaosPoints(getChaosRule('ITEM_HIT', 25), 'PLAYER', `${rp.name} İsabet!`);
                        if (typeof window.registerComboAction === 'function') window.registerComboAction('ITEM_HIT', 1, { itemName: item.name });
                        socket.emit('oyuncuHasar', {
                            hedefId: rp.id, dmg: Math.round(dmg * 0.75),
                            dirX: item.vx / spd, dirZ: item.vz / spd,
                            sourceName: `${myActor.displayName} (${item.name})`
                        });
                        item.vx *= -0.25; item.vz *= -0.25; item.vy = 0.08;
                    }
                });
            }

            if (typeof npcBots !== 'undefined') {
                npcBots.forEach(bot => {
                    if (bot.respawnTimer > 0 || bot === carriedBot || bot.carriedByBot || bot === item.thrownBy) return;
                    const dist = Math.hypot(bot.actor.rootGroup.position.x - item.group.position.x, bot.actor.rootGroup.position.z - item.group.position.z);
                    if (dist < 1.35 && bot.knockedTimer <= 0 && bot.hitCooldown <= 0) {
                        if (item.thrownBy === 'PLAYER') {
                            bot._lastHitByPlayer = Date.now();
                            ensureMyStats().itemHits++;
                            if (typeof window.addChaosPoints === 'function') window.addChaosPoints(getChaosRule('ITEM_HIT', 25), 'PLAYER', `${bot.name} İsabet!`);
                            if (typeof window.registerComboAction === 'function') window.registerComboAction('ITEM_HIT', 1, { itemName: item.name });
                        } else if (item.thrownBy && item.thrownBy !== 'REMOTE') {
                            bot._lastHitByBot = item.thrownBy; bot._lastHitByBotTime = Date.now();
                        }
                        if (benHostMuyum || item.thrownBy === 'PLAYER') {
                            damageBot(bot, dmg, item.vx / spd, item.vz / spd, item.name, throwerTeam);
                        }
                        item.vx *= -0.25; item.vz *= -0.25; item.vy = 0.08;
                    }
                });
            }

            if (item.group.position.y <= 0 && item.group.position.z <= 15.8) {
                item.group.position.y = 0; item.group.rotation.x = 0;
                const itemRoom = getRoomInfoAt(item.group.position.x, item.group.position.z) || { isSlippery: false };
                const slideKeep = itemRoom.isSlippery ? 0.78 : 0.48;
                item.vx *= slideKeep; item.vz *= slideKeep;
                if (Math.hypot(item.vx, item.vz) < 0.025) {
                    item.isThrown = false; item._throwCounted = false; item.thrownBy = null; item._hitRemoteIds = null;
                }
            }
        });
    }

    // BOTLAR: HOST AI ÇALIŞTIRIR, MİSAFİRLER YUMUŞAK İNTERPOLE EDER
    if (typeof npcBots !== 'undefined') {
        if (!benHostMuyum) {
            npcBots.forEach(bot => {
                if (bot.respawnTimer > 0) return;
                const bGroup = bot.actor.rootGroup;
                if (bot !== carriedBot && typeof bot.targetX === 'number') {
                    const prevX = bGroup.position.x, prevZ = bGroup.position.z;
                    bGroup.position.x += (bot.targetX - bGroup.position.x) * 0.25;
                    bGroup.position.y += ((bot.targetY || 0) - bGroup.position.y) * 0.25;
                    bGroup.position.z += (bot.targetZ - bGroup.position.z) * 0.25;
                    bGroup.rotation.y = lerpAngle(bGroup.rotation.y, bot.targetRotY || 0, 0.25);
                    const movedD = Math.hypot(bGroup.position.x - prevX, bGroup.position.z - prevZ);
                    if (movedD > 0.01) { bot.actor.walkPhase += delta * 13; bot.actor.walkIntensity = 0.85; }
                    else { bot.actor.walkIntensity *= 0.8; }
                }
                if (bot.knockedTimer > 0 && bot !== carriedBot) {
                    if (bot.actor.dizzyStars) bot.actor.dizzyStars.rotation.y += 0.09;
                    bot.actor.bodyPostureGroup.rotation.z += (Math.PI / 2 - bot.actor.bodyPostureGroup.rotation.z) * 0.2;
                } else if (bot !== carriedBot) {
                    bot.actor.bodyPostureGroup.rotation.set(0, 0, 0);
                    bot.actor.modelHolder.position.set(0, 0, 0);
                }
                if (typeof window.animateActorVertices === 'function') window.animateActorVertices(bot.actor, now);
            });
        } else {
            npcBots.forEach(bot => {
                const bGroup = bot.actor.rootGroup;
                const bPosture = bot.actor.bodyPostureGroup;
                const bHolder = bot.actor.modelHolder;

                if (bot.respawnTimer > 0) {
                    bot.respawnTimer--;
                    if (bot.respawnTimer === 0) {
                        bGroup.position.set(typeof bot.origX === 'number' ? bot.origX : 0, 0, typeof bot.origZ === 'number' ? bot.origZ : 0);
                        bGroup.visible = true;
                        bot.hp = 100; bot.knockedTimer = 0; bot.shieldTimer = 180;
                        bPosture.rotation.set(0, 0, 0); bHolder.position.set(0, 0, 0);
                        if (bot.actor?.dizzyStars) bot.actor.dizzyStars.visible = false;
                        if (bot.actor?.hud) bot.actor.hud.redraw(100, "🔄 GERİ DÖNDÜ!", bot.team);
                    }
                    return;
                }

                if (bot.p5Mission) {
                    const sIdx = Math.min(2, bot.p5Mission.currentStage || 0);
                    const sObj = bot.p5Mission.stages[sIdx];
                    bot.missionProgress = Math.min(99, Math.round(((bot.p5Mission.currentStage + ((sObj?.progress || 0) / (sObj?.target || 1))) / 3) * 100));
                    bot.alerted80 = true;
                }

                if (bot.hitCooldown > 0) bot.hitCooldown--;
                if (bot.puddleCooldown > 0) bot.puddleCooldown--;
                if (bot.attackCooldown > 0) bot.attackCooldown--;
                if (bot.ultCooldown > 0) bot.ultCooldown--;
                if (bot.actor.punchTimer > 0) bot.actor.punchTimer--;
                if (bot.shieldTimer > 0) {
                    bot.shieldTimer--;
                    if (bot.actor.shieldMesh) {
                        bot.actor.shieldMesh.visible = true;
                        bot.actor.shieldMesh.rotation.y += 0.08;
                        if (bot.shieldTimer === 0) bot.actor.shieldMesh.visible = false;
                    }
                }
                if (bot.actor.spinTimer > 0) { bot.actor.spinTimer--; bGroup.rotation.y += 0.45; }

                if (bot.isThrownBot) {
                    bot.throwFrames = (bot.throwFrames || 0) + 1;
                    const nx = bGroup.position.x + bot.throwVx, nz = bGroup.position.z + bot.throwVz;
                    if (nz > 13.5 || canMoveTo(nx, nz, true)) { bGroup.position.x = nx; bGroup.position.z = nz; }
                    else { bot.throwVx *= -0.45; bot.throwVz *= -0.45; }
                    bGroup.position.y += bot.throwVy; bot.throwVy -= 0.016;
                    bPosture.rotation.x += 0.18; bPosture.rotation.z = Math.PI / 2;

                    if (bot.throwFrames > 20 && (bGroup.position.z > 15.8 || bGroup.position.y < -1.0)) {
                        const attackerBot = bot.thrownByBot || null;
                        bot.isThrownBot = false; bot.thrownByBot = null; bot.throwFrames = 0;
                        bot.knockedTimer = 0; bot._wasKnocked = false;
                        bot.respawnTimer = 10 * 60;
                        bGroup.visible = false; bGroup.position.set(0, -20, 0);
                        resetBotMissionToZero(bot);

                        if (typeof window.onTargetThrownOffTerraceHook === 'function') {
                            window.onTargetThrownOffTerraceHook(bot.key, bot.name, attackerBot ? attackerBot.name : myActor.displayName);
                        }

                        if (attackerBot) {
                            ensureBotStats(attackerBot).terraceThrows++;
                            awardBotChaos(attackerBot, getChaosRule('TERRACE_THROW', 150));
                            registerBotComboAction(attackerBot, 'TERRACE_THROW', 1);
                            setHeldText(`😱 ${attackerBot.name}, ${bot.name} karakterini TERASTAN ATTI! (10 sn ceza)`);
                        } else {
                            if (typeof myThrowOutCount !== 'undefined') myThrowOutCount++;
                            ensureMyStats().terraceThrows++;
                            if (typeof window.addChaosPoints === 'function') window.addChaosPoints(getChaosRule('TERRACE_THROW', 150), 'PLAYER', `${bot.name} Terastan Atıldı!`);
                            setHeldText(`🏆 ${bot.name} DAR TERASTAN AŞAĞI ATILDI! (10 sn ceza)`);
                            if (typeof window.registerComboAction === 'function') {
                                window.registerComboAction('TERRACE_THROW', 1, { targetKey: bot.key, targetName: bot.name });
                            }
                        }
                        return;
                    }

                    if (bGroup.position.y <= 0 && bGroup.position.z <= 15.8) {
                        bGroup.position.y = 0; bot.throwVx *= 0.5; bot.throwVz *= 0.5;
                        if (Math.hypot(bot.throwVx, bot.throwVz) < 0.03) {
                            bot.isThrownBot = false; bot.thrownByBot = null; bot.throwFrames = 0;
                            bPosture.rotation.set(0, 0, 0); bHolder.position.set(0, 0, 0);
                        }
                    }
                    return;
                }

                if (bot.knockedTimer > 0 && !bot._wasKnocked) {
                    bot._wasKnocked = true;
                    if (bot.carryingBot) { bot.carryingBot.carriedByBot = null; bot.carryingBot = null; }
                    if (bot.carryingPlayer) { bot.carryingPlayer = false; window.playerCarriedByBot = null; meGroup.position.y = 0; }
                    bot.sabotageChannelNode = null; bot.sabotageChannelTicks = 0;

                    const distMeBot = Math.hypot(meGroup.position.x - bGroup.position.x, meGroup.position.z - bGroup.position.z);
                    const hitByMyItem = (Date.now() - (bot._lastHitByPlayer || 0)) < 2500;
                    const hitByMyAttack = (Date.now() - (window._lastPlayerAttackTime || 0)) < 1800 && distMeBot < 6.5;

                    if (bot._lastHitByRemoteId && (Date.now() - (bot._lastHitByRemoteTime || 0)) < 2500) {
                        socket.emit('oyuncuTasi', { action: 'ko_credit', hedefId: bot._lastHitByRemoteId, victimKey: bot.key, victimName: bot.name });
                    } else if (hitByMyItem || hitByMyAttack) {
                        ensureMyStats().knockouts++;
                        if (typeof window.addChaosPoints === 'function') window.addChaosPoints(getChaosRule('KNOCKOUT', 50), 'PLAYER', `${bot.name} Bayıltıldı!`);
                        if (typeof window.registerComboAction === 'function') window.registerComboAction('KNOCKOUT', 1, { targetKey: bot.key, targetName: bot.name });
                    } else if (bot._lastHitByBot && (Date.now() - (bot._lastHitByBotTime || 0)) < 2500) {
                        ensureBotStats(bot._lastHitByBot).knockouts++;
                        awardBotChaos(bot._lastHitByBot, getChaosRule('KNOCKOUT', 50));
                        registerBotComboAction(bot._lastHitByBot, 'KNOCKOUT', 1);
                    }
                } else if (bot.knockedTimer <= 0) {
                    bot._wasKnocked = false;
                }

                if (bot.knockedTimer > 0) {
                    bot.knockedTimer--;
                    bot.actor.dizzyStars.rotation.y += 0.09;
                    if (bot.knockedTimer % 15 === 0) {
                        const secLeft = (bot.knockedTimer / 60).toFixed(1);
                        bot.actor.hud.redraw(0, bot.knockedTimer < 120 ? `ÇIRPINIYOR ${secLeft}s!` : `BAYGIN ${secLeft}s`, bot.team);
                    }
                    if (bot !== carriedBot && !bot.carriedByBot) {
                        bHolder.position.set(0, 0, 0); bPosture.rotation.x = 0;
                        bPosture.rotation.z += (Math.PI / 2 - bPosture.rotation.z) * 0.22;
                    }
                    if (bot.knockedTimer === 0) {
                        bot.hp = 55; bot.actor.isLimp = false; bot.actor.dizzyStars.visible = false;
                        bHolder.position.set(0, 0, 0); bPosture.rotation.set(0, 0, 0);
                        if (typeof window.animateActorVertices === 'function') window.animateActorVertices(bot.actor, now);
                        bot.actor.hud.redraw(bot.hp, "🍵 ÇAYA KOŞUYOR!", bot.team);
                        if (carriedBot === bot) {
                            bGroup.position.set(meGroup.position.x - lastMoveDir.x * 1.4, 0, meGroup.position.z - lastMoveDir.z * 1.4);
                            carriedBot = null; if (typeof syncActionButtonsUI === 'function') syncActionButtonsUI();
                        }
                        if (bot.carriedByBot) {
                            const cPos = bot.carriedByBot.actor.rootGroup.position;
                            bGroup.position.set(cPos.x + 1.0, 0, cPos.z + 1.0);
                            bot.carriedByBot.carryingBot = null; bot.carriedByBot = null;
                        }
                    }
                    return;
                }

                if (bot === carriedBot || bot.carriedByBot) return;

                const botRoom = getRoomInfoAt(bGroup.position.x, bGroup.position.z) || { name: 'DAR TERAS', isSlippery: false };
                const knockDecay = botRoom.isSlippery ? 0.91 : 0.82;
                if (Math.hypot(bot.knockbackVx, bot.knockbackVz) > 0.01) {
                    if (canMoveTo(bGroup.position.x + bot.knockbackVx, bGroup.position.z)) bGroup.position.x += bot.knockbackVx;
                    if (canMoveTo(bGroup.position.x, bGroup.position.z + bot.knockbackVz)) bGroup.position.z += bot.knockbackVz;
                    bot.knockbackVx *= knockDecay; bot.knockbackVz *= knockDecay;
                }

                if (bot.staggerTimer > 0) {
                    bot.staggerTimer--;
                    if (bot.carryingBot) { bot.carryingBot.carriedByBot = null; bot.carryingBot.actor.rootGroup.position.y = 0; bot.carryingBot = null; }
                    if (bot.carryingPlayer) { bot.carryingPlayer = false; window.playerCarriedByBot = null; meGroup.position.y = 0; }
                    bot.sabotageChannelNode = null; bot.sabotageChannelTicks = 0;
                    bPosture.rotation.x = -0.38 * Math.sin((bot.staggerTimer / 25) * Math.PI);
                    bPosture.rotation.z = Math.sin(now * 25) * 0.22;
                    if (bot.staggerTimer === 0) {
                        bPosture.rotation.set(0, 0, 0);
                        bot.actor.hud.redraw(bot.hp, bot.hp <= 65 ? "🍵 ÇAYA KOŞUYOR!" : "", bot.team);
                    }
                    return;
                }

                if (bot.carryingPlayer) {
                    if (window.myKnockedTimer <= 0 || window.playerIsThrown || window.playerRespawnTimer > 0) {
                        bot.carryingPlayer = false;
                        if (window.playerCarriedByBot === bot) window.playerCarriedByBot = null;
                    } else {
                        const rightX = Math.cos(bGroup.rotation.y) * 0.22, rightZ = -Math.sin(bGroup.rotation.y) * 0.22;
                        meGroup.position.set(bGroup.position.x + rightX, FIXED_CHAR_HEIGHT * 0.62, bGroup.position.z + rightZ);
                        meGroup.rotation.y = bGroup.rotation.y;
                        if (myActor.modelHolder) myActor.modelHolder.position.set(FIXED_CHAR_HEIGHT * 0.42, 0, 0);
                        myActor.bodyPostureGroup.rotation.set(0.25, 0, Math.PI / 2);
                    }
                } else if (bot.carryingBot) {
                    const vic = bot.carryingBot;
                    if (vic.knockedTimer <= 0 || vic.isThrownBot || vic === carriedBot || vic.respawnTimer > 0) {
                        vic.carriedByBot = null; bot.carryingBot = null;
                    } else {
                        const vGroup = vic.actor.rootGroup;
                        const rightX = Math.cos(bGroup.rotation.y) * 0.22, rightZ = -Math.sin(bGroup.rotation.y) * 0.22;
                        vGroup.position.set(bGroup.position.x + rightX, FIXED_CHAR_HEIGHT * 0.62, bGroup.position.z + rightZ);
                        vGroup.rotation.y = bGroup.rotation.y;
                        vic.actor.modelHolder.position.set(FIXED_CHAR_HEIGHT * 0.42, 0, 0);
                        vic.actor.bodyPostureGroup.rotation.set(0.25, 0, Math.PI / 2);
                    }
                }

                bot.actor.armRaiseRatio += (((bot.heldItem || bot.carryingBot || bot.carryingPlayer) ? 1.0 : 0.0) - bot.actor.armRaiseRatio) * 0.2;
                if (bot.heldItem) {
                    const hx = bGroup.position.x + Math.sin(bGroup.rotation.y) * 0.68;
                    const hz = bGroup.position.z + Math.cos(bGroup.rotation.y) * 0.68;
                    bot.heldItem.group.position.set(hx, FIXED_CHAR_HEIGHT * 0.48, hz);
                    bot.heldItem.group.rotation.y = bGroup.rotation.y;
                }

                const activeStageType = bot.p5Mission?.stages?.[bot.p5Mission.currentStage]?.type || null;
                let hasTarget = false;
                let moveSpeed = 0.088;

                if (bot.carryingPlayer || bot.carryingBot) {
                    hasTarget = true; moveSpeed = 0.095;
                    if (bGroup.position.z > 13.3 && bGroup.position.x >= -2.2 && bGroup.position.x <= 7.2) {
                        bot.actor.punchTimer = 14; bGroup.rotation.y = 0;
                        bot.actor.hud.redraw(bot.hp, "🚀 AŞAĞI ATTI!", bot.team);
                        bot.vx = 0; bot.vz = 0;
                        if (bot.carryingPlayer) {
                            bot.carryingPlayer = false; window.playerCarriedByBot = null;
                            window.playerIsThrown = true; window.playerThrownByBot = bot; window.playerThrowFrames = 0;
                            window.playerThrowVx = (Math.random() - 0.5) * 0.06; window.playerThrowVz = 0.34; window.playerThrowVy = 0.24;
                        } else if (bot.carryingBot) {
                            const victim = bot.carryingBot;
                            bot.carryingBot = null; victim.carriedByBot = null;
                            victim.isThrownBot = true; victim.thrownByBot = bot; victim.throwFrames = 0;
                            victim.throwVx = (Math.random() - 0.5) * 0.06; victim.throwVz = 0.34; victim.throwVy = 0.24;
                        }
                    } else {
                        const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, 2.5, 14.5, 'DAR TERAS');
                        const dx = nextPt.x - bGroup.position.x, dz = nextPt.z - bGroup.position.z, dist = Math.hypot(dx, dz) || 1;
                        bot.vx = (dx / dist) * moveSpeed; bot.vz = (dz / dist) * moveSpeed;
                    }
                }

                if (!hasTarget && bot.sabotageChannelNode) {
                    const node = bot.sabotageChannelNode;
                    if (Math.hypot(node.x - bGroup.position.x, node.z - bGroup.position.z) > 3.2 || (node.nodeCooldown && node.nodeCooldown > 0)) {
                        bot.sabotageChannelNode = null; bot.sabotageChannelTicks = 0;
                    } else {
                        hasTarget = true; bot.vx = 0; bot.vz = 0; bot.sabotageChannelTicks++;
                        if (bot.sabotageChannelTicks % 20 === 0) {
                            const p = Math.min(100, Math.round((bot.sabotageChannelTicks / 180) * 100));
                            bot.actor.hud.redraw(bot.hp, node.isBroken ? `🔧 TAMİR %${p}` : `⚡ SABOTAJ %${p}`, bot.team);
                        }
                        if (bot.sabotageChannelTicks >= 180) {
                            bot.sabotageChannelNode = null; bot.sabotageChannelTicks = 0;
                            executeBotSabotageEffect(bot, node);
                        }
                    }
                }

                if (!hasTarget && (bot.hp <= 65 || activeStageType === 'DRINK_TEA')) {
                    let bestSt = null, minStDist = 999;
                    healStations.forEach(st => {
                        if (st.cooldownTimer === 0 && !st.isSabotaged) {
                            const d = Math.hypot(st.x - bGroup.position.x, st.z - bGroup.position.z);
                            if (d < minStDist) { minStDist = d; bestSt = st; }
                        }
                    });
                    if (bestSt) {
                        hasTarget = true; moveSpeed = 0.112;
                        const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, bestSt.x, bestSt.z, bestSt.room);
                        const dx = nextPt.x - bGroup.position.x, dz = nextPt.z - bGroup.position.z, dist = Math.hypot(dx, dz) || 1;
                        bot.vx = (dx / dist) * moveSpeed; bot.vz = (dz / dist) * moveSpeed;
                    }
                }

                if (!hasTarget && !bot.carryingBot && !bot.carryingPlayer) {
                    let bestVictim = null, victimIsPlayer = false;
                    let maxSearchDist = (activeStageType === 'TERRACE_THROW' || currentMode === 'team') ? 24.0 : 7.0;

                    if (!window.isSpectatorMode && window.myKnockedTimer > 60 && !window.playerCarriedByBot && !window.playerCarriedByRemoteId && !window.playerIsThrown && window.playerRespawnTimer <= 0 && !areTeammates(bot.team, myTeam)) {
                        const dP = Math.hypot(meGroup.position.x - bGroup.position.x, meGroup.position.z - bGroup.position.z);
                        if (dP < maxSearchDist) { maxSearchDist = dP; victimIsPlayer = true; }
                    }
                    npcBots.forEach(other => {
                        if (other !== bot && other.respawnTimer <= 0 && other.knockedTimer > 120 && !other.isThrownBot && other !== carriedBot && !other.carriedByBot && !areTeammates(bot.team, other.team)) {
                            const d = Math.hypot(other.actor.rootGroup.position.x - bGroup.position.x, other.actor.rootGroup.position.z - bGroup.position.z);
                            if (d < maxSearchDist) { maxSearchDist = d; bestVictim = other; victimIsPlayer = false; }
                        }
                    });

                    if (victimIsPlayer || bestVictim) {
                        hasTarget = true;
                        const vPos = victimIsPlayer ? meGroup.position : bestVictim.actor.rootGroup.position;
                        const distVic = Math.hypot(vPos.x - bGroup.position.x, vPos.z - bGroup.position.z);
                        if (distVic < 1.9) {
                            bot.heldItem = null;
                            if (victimIsPlayer) { bot.carryingPlayer = true; window.playerCarriedByBot = bot; setHeldText(`😱 ${bot.name} seni omzuna aldı, Dar Teras'a götürüyor!`); }
                            else { bot.carryingBot = bestVictim; bestVictim.carriedByBot = bot; }
                            bot.actor.hud.redraw(bot.hp, "💪 OMUZLADI!", bot.team);
                        } else {
                            moveSpeed = 0.115;
                            const vRoom = (getRoomInfoAt(vPos.x, vPos.z) || { name: '' }).name;
                            const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, vPos.x, vPos.z, vRoom);
                            const dx = nextPt.x - bGroup.position.x, dz = nextPt.z - bGroup.position.z, dist = Math.hypot(dx, dz) || 1;
                            bot.vx = (dx / dist) * moveSpeed; bot.vz = (dz / dist) * moveSpeed;
                        }
                    }
                }

                if (!hasTarget && (activeStageType === 'SABOTAGE' || Math.random() < 0.004)) {
                    let bestNode = null, minNodeDist = 999;
                    sabotageNodes.forEach(n => {
                        if (!n.nodeCooldown || n.nodeCooldown <= 0) {
                            const d = Math.hypot(n.x - bGroup.position.x, n.z - bGroup.position.z);
                            if (d < minNodeDist) { minNodeDist = d; bestNode = n; }
                        }
                    });
                    if (bestNode) {
                        hasTarget = true;
                        if (minNodeDist < 2.6) { bot.sabotageChannelNode = bestNode; bot.sabotageChannelTicks = 0; bot.vx = 0; bot.vz = 0; }
                        else {
                            moveSpeed = 0.105;
                            const nRoom = (getRoomInfoAt(bestNode.x, bestNode.z) || { name: '' }).name;
                            const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, bestNode.x, bestNode.z, nRoom);
                            const dx = nextPt.x - bGroup.position.x, dz = nextPt.z - bGroup.position.z, dist = Math.hypot(dx, dz) || 1;
                            bot.vx = (dx / dist) * moveSpeed; bot.vz = (dz / dist) * moveSpeed;
                        }
                    }
                }

                let enemyX = null, enemyZ = null, enemyRoom = null, enemyObj = null, enemyRemote = null, isEnemyPlayer = false;
                if (!hasTarget) {
                    let minEnemyDist = 14.0;
                    if (!isPlayerIncapacitated() && !areTeammates(bot.team, myTeam)) {
                        const dMe = Math.hypot(meGroup.position.x - bGroup.position.x, meGroup.position.z - bGroup.position.z);
                        if (dMe < minEnemyDist) { minEnemyDist = dMe; enemyX = meGroup.position.x; enemyZ = meGroup.position.z; enemyRoom = currentRoom.name; isEnemyPlayer = true; }
                    }
                    Object.values(remotePlayers || {}).forEach(rp => {
                        if (rp.respawnTimer <= 0 && rp.knockedTimer <= 0 && !areTeammates(bot.team, rp.team)) {
                            const rpPos = rp.actor.rootGroup.position;
                            const dR = Math.hypot(rpPos.x - bGroup.position.x, rpPos.z - bGroup.position.z);
                            if (dR < minEnemyDist) {
                                minEnemyDist = dR; enemyX = rpPos.x; enemyZ = rpPos.z;
                                enemyRoom = (getRoomInfoAt(enemyX, enemyZ) || { name: '' }).name;
                                enemyRemote = rp; enemyObj = null; isEnemyPlayer = false;
                            }
                        }
                    });
                    npcBots.forEach(other => {
                        if (other !== bot && other.respawnTimer <= 0 && other.knockedTimer <= 0 && !areTeammates(bot.team, other.team)) {
                            const dO = Math.hypot(other.actor.rootGroup.position.x - bGroup.position.x, other.actor.rootGroup.position.z - bGroup.position.z);
                            if (dO < minEnemyDist) {
                                minEnemyDist = dO; enemyX = other.actor.rootGroup.position.x; enemyZ = other.actor.rootGroup.position.z;
                                enemyRoom = (getRoomInfoAt(enemyX, enemyZ) || { name: '' }).name;
                                enemyObj = other; enemyRemote = null; isEnemyPlayer = false;
                            }
                        }
                    });

                    if (!bot.heldItem) {
                        let bestItem = null, minItDist = (activeStageType === 'THROW_ITEM') ? 10.0 : 2.5;
                        for (const it of worldItems) {
                            if (!it.isThrown && !it.isBarricade && it !== heldItem && !npcBots.some(b => b.heldItem === it)) {
                                const dIt = Math.hypot(it.group.position.x - bGroup.position.x, it.group.position.z - bGroup.position.z);
                                if (dIt < minItDist) { minItDist = dIt; bestItem = it; }
                            }
                        }
                        if (bestItem) {
                            if (minItDist < 2.2) bot.heldItem = bestItem;
                            else if (activeStageType === 'THROW_ITEM') {
                                hasTarget = true;
                                const itRoom = (getRoomInfoAt(bestItem.group.position.x, bestItem.group.position.z) || { name: '' }).name;
                                const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, bestItem.group.position.x, bestItem.group.position.z, itRoom);
                                const dx = nextPt.x - bGroup.position.x, dz = nextPt.z - bGroup.position.z, dist = Math.hypot(dx, dz) || 1;
                                bot.vx = (dx / dist) * 0.105; bot.vz = (dz / dist) * 0.105;
                            }
                        }
                    }

                    if (!hasTarget && enemyX !== null) {
                        hasTarget = true;
                        const distToEnemy = Math.hypot(enemyX - bGroup.position.x, enemyZ - bGroup.position.z);
                        const dirX = (enemyX - bGroup.position.x) / (distToEnemy || 1);
                        const dirZ = (enemyZ - bGroup.position.z) / (distToEnemy || 1);

                        if (distToEnemy < 3.6 && bot.ultCooldown <= 0) {
                            bot.ultCooldown = 16 * 60;
                            if (typeof executeCharacterUltimate === 'function') executeCharacterUltimate(false, bot);
                        } else if (bot.heldItem && distToEnemy < 8.5 && bot.attackCooldown <= 0) {
                            const thrown = bot.heldItem;
                            bot.heldItem = null; bot.actor.punchTimer = 14; bot.attackCooldown = 115;
                            thrown.vx = dirX * 0.45; thrown.vz = dirZ * 0.45; thrown.vy = 0.16;
                            thrown.isThrown = true; thrown.thrownBy = bot;
                            socket.emit('esyaGuncelle', { itemId: thrown.id, action: 'throw', x: thrown.group.position.x, y: thrown.group.position.y, z: thrown.group.position.z, vx: thrown.vx, vy: thrown.vy, vz: thrown.vz });
                            ensureBotStats(bot).throws++;
                            awardBotChaos(bot, getChaosRule('THROW_ITEM', 15));
                            registerBotComboAction(bot, 'THROW_ITEM', 1);
                            bGroup.rotation.y = Math.atan2(dirX, dirZ);
                        } else if (distToEnemy < 2.3 && bot.attackCooldown <= 0) {
                            bot.actor.punchTimer = 14; bot.attackCooldown = 90;
                            bGroup.rotation.y = Math.atan2(dirX, dirZ);
                            if (isEnemyPlayer) {
                                window.damagePlayer(14, dirX, dirZ, bot.name);
                            } else if (enemyRemote) {
                                socket.emit('oyuncuHasar', { hedefId: enemyRemote.id, dmg: 14, dirX, dirZ, sourceName: bot.name });
                            } else if (enemyObj) {
                                enemyObj._lastHitByBot = bot; enemyObj._lastHitByBotTime = Date.now();
                                damageBot(enemyObj, 22, dirX, dirZ, `${bot.name} Yumruğu`, bot.team);
                            }
                        } else {
                            const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, enemyX, enemyZ, enemyRoom);
                            const ndx = nextPt.x - bGroup.position.x, ndz = nextPt.z - bGroup.position.z, ndist = Math.hypot(ndx, ndz) || 1;
                            bot.vx = (ndx / ndist) * moveSpeed; bot.vz = (ndz / ndist) * moveSpeed;
                        }
                    }
                }

                if (!hasTarget) {
                    bot.timer--;
                    if (bot.timer <= 0) {
                        bot.vx = (Math.random() - 0.5) * 0.09; bot.vz = (Math.random() - 0.5) * 0.09;
                        bot.timer = 60 + Math.floor(Math.random() * 70);
                    }
                }

                if (Math.hypot(bot.vx, bot.vz) > 0.02 && !bot.sabotageChannelNode) {
                    const movedSinceCheck = Math.hypot(bGroup.position.x - (bot._lastCheckX || 0), bGroup.position.z - (bot._lastCheckZ || 0));
                    if (movedSinceCheck < 0.08) {
                        bot._stuckTicks = (bot._stuckTicks || 0) + 1;
                        if (bot._stuckTicks > 40) { bot.vx = (Math.random() - 0.5) * 0.14; bot.vz = (Math.random() - 0.5) * 0.14; bot._stuckTicks = 0; }
                    } else { bot._stuckTicks = 0; bot._lastCheckX = bGroup.position.x; bot._lastCheckZ = bGroup.position.z; }
                }

                bHolder.position.set(0, 0, 0);
                bPosture.rotation.x = bot.actor.punchTimer > 0 ? 0.32 : ((bot.carryingBot || bot.carryingPlayer) ? 0.14 : 0);
                bPosture.rotation.z = hasTarget ? Math.sin(bot.actor.walkPhase) * 0.08 : 0;

                let moved = false;
                const bStepX = bot.vx * speedMult * dtScale;
                const bStepZ = bot.vz * speedMult * dtScale;
                if (canMoveTo(bGroup.position.x + bStepX, bGroup.position.z)) { bGroup.position.x += bStepX; moved = true; } else if (!hasTarget) bot.vx *= -1;
                if (canMoveTo(bGroup.position.x, bGroup.position.z + bStepZ)) { bGroup.position.z += bStepZ; moved = true; } else if (!hasTarget) bot.vz *= -1;

                if (moved && Math.hypot(bot.vx, bot.vz) > 0.005) {
                    if (bot.actor.spinTimer <= 0) bGroup.rotation.y = lerpAngle(bGroup.rotation.y, Math.atan2(bot.vx, bot.vz), 0.18);
                    bot.actor.walkPhase += delta * (hasTarget ? 14 : 11);
                    bot.actor.walkIntensity = 0.9;
                    if (typeof window.animateActorVertices === 'function') window.animateActorVertices(bot.actor, now);
                }
            });
        }
    }

    // KAPILAR
    if (typeof doors !== 'undefined') {
        doors.forEach(d => {
            let near = !isPlayerIncapacitated() && Math.hypot(meGroup.position.x - d.centerX, meGroup.position.z - d.centerZ) < 2.8;
            if (!near && typeof remotePlayers !== 'undefined') {
                for (const rp of Object.values(remotePlayers)) {
                    if (rp.respawnTimer > 0) continue;
                    if (Math.hypot(rp.actor.rootGroup.position.x - d.centerX, rp.actor.rootGroup.position.z - d.centerZ) < 2.8) { near = true; break; }
                }
            }
            if (!near && typeof npcBots !== 'undefined') {
                for (const b of npcBots) {
                    if (b.respawnTimer > 0) continue;
                    if (Math.hypot(b.actor.rootGroup.position.x - d.centerX, b.actor.rootGroup.position.z - d.centerZ) < 2.6) { near = true; break; }
                }
            }
            d.targetAngle = near ? -Math.PI * 0.55 : 0;
            d.currentAngle += (d.targetAngle - d.currentAngle) * 0.15;
            d.pivot.rotation.y = d.currentAngle;
        });
    }

    // ANLIK AĞ YAYINI
    const msNow = performance.now();
    if (!window.isSpectatorMode && msNow - lastNetSendTime > 50) {
        lastNetSendTime = msNow;
        const mTitle = currentMode === 'team'
            ? (myTeam === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım')
            : (currentMode === 'risk'
                ? `${activeMission?.title || 'Risk Kartı'} (%${activeMission?.pct || 0})`
                : `${activeMission?.title || 'Görev'} (${Math.min(3, activeMission?.currentStage || 0)}/3)`);

        const completedNow = currentMode === 'hybrid'
            ? (activeMission?.currentStage || 0) >= 3
            : (currentMode === 'risk' && (activeMission?.pct || 0) >= 100);

        socket.emit('oyuncuDurum', {
            charKey: selectedCharKey, team: myTeam,
            x: meGroup.position.x, y: meGroup.position.y, z: meGroup.position.z, rotY: meGroup.rotation.y,
            hp: myHp, walkInt: myActor.walkIntensity, armRaise: myActor.armRaiseRatio,
            punchTimer: myActor.punchTimer, spinTimer: myActor.spinTimer,
            shieldActive: myShieldTimer > 0, knockedTimer: window.myKnockedTimer,
            respawnTimer: window.playerRespawnTimer, isThrown: window.playerIsThrown,
            heldItemId: heldItem ? heldItem.id : null,
            chaosScore: myChaosScore, missionTitle: mTitle,
            completedMission: completedNow,
            stats: ensureMyStats()
        });
    }

    if (benHostMuyum && npcBots.length > 0 && msNow - lastBotSyncTime > 66) {
        lastBotSyncTime = msNow;
        socket.emit('botDurumlari', npcBots.map(b => ({
            key: b.key,
            x: b.actor.rootGroup.position.x, y: b.actor.rootGroup.position.y, z: b.actor.rootGroup.position.z,
            rotY: b.actor.rootGroup.rotation.y,
            hp: b.hp, knocked: b.knockedTimer, respawn: b.respawnTimer, thrown: b.isThrownBot,
            shield: b.shieldTimer > 0, heldId: b.heldItem ? b.heldItem.id : null,
            score: b.chaosScore || 0, mTitle: b.missionTitle || '', stats: b.stats
        })));
    }

    // ODA ETİKETİ & KAMERA
    let surfaceLabel = 'AHŞAP PARKE 🪵';
    if (currentRoom.slipLabel) surfaceLabel = currentRoom.slipLabel;
    else if (typeof floodTimer !== 'undefined' && floodTimer > 0) surfaceLabel = 'SABOTAJ: ISLAK ZEMİN 🌊';
    else if (currentRoom.floorType === 'tile') surfaceLabel = 'KURU SERAMİK';

    const roomEl = document.getElementById('currentRoomName');
    if (roomEl) {
        roomEl.innerText = window.isSpectatorMode
            ? `👁️ İZLEYİCİ MODU`
            : (window.playerRespawnTimer > 0 ? `💀 TERASTAN DÜŞTÜN (İzleyici Modu)` : `${currentRoom.name} (${surfaceLabel})`);
    }
    if (typeof mySpotLight !== 'undefined') mySpotLight.position.set(meGroup.position.x, 8.5, meGroup.position.z + 3);

    if (typeof camera !== 'undefined' && typeof FIXED_CAM_DIST !== 'undefined') {
        if (window.playerRespawnTimer > 0 || window.isSpectatorMode) {
            camera.position.x += (Math.sin(now * 0.4) * 10 - camera.position.x) * 0.04;
            camera.position.y += (18.5 - camera.position.y) * 0.05;
            camera.position.z += (14 + Math.cos(now * 0.4) * 5 - camera.position.z) * 0.04;
            camera.lookAt(0, 1, 2);
        } else {
            camera.position.x += (meGroup.position.x - camera.position.x) * 0.12;
            camera.position.y = FIXED_CAM_DIST * 1.02;
            camera.position.z += (meGroup.position.z + FIXED_CAM_DIST - camera.position.z) * 0.12;
            camera.lookAt(meGroup.position.x, 1.1, meGroup.position.z);
        }
        renderer.render(scene, camera);
    }
}
animate();

window.addEventListener('resize', () => {
    if (typeof camera !== 'undefined' && typeof renderer !== 'undefined') {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    }
});

// ============================================================================
// 3 SANİYELİK SABOTAJ / TAMİR KURCALAMA BARI VE 20 SANİYE COOLDOWN SİSTEMİ
// ============================================================================
(function initSabotageChannelingSystem() {
    if (document.getElementById('sabotage-channel-ui')) return;
    const barWrap = document.createElement('div');
    barWrap.id = 'sabotage-channel-ui';
    barWrap.style.cssText = `
        position: fixed; top: 64%; left: 50%; transform: translate(-50%, -50%);
        width: 290px; background: rgba(15, 18, 28, 0.95); border: 2px solid #ffb703;
        border-radius: 14px; padding: 10px 14px; z-index: 65; display: none;
        text-align: center; box-shadow: 0 8px 25px rgba(0,0,0,0.7); pointer-events: none;
    `;
    barWrap.innerHTML = `
        <div id="sab-chan-title" style="font-size:13px; font-weight:900; color:#ffb703; margin-bottom:6px;">🔧 KURCALANIYOR... (3.0s)</div>
        <div style="width:100%; height:14px; background:#111; border-radius:8px; overflow:hidden; border:1px solid #4a5568;">
            <div id="sab-chan-fill" style="width:0%; height:100%; background:linear-gradient(90deg, #ffb703, #ff006e); transition:width 0.05s linear;"></div>
        </div>
        <div style="font-size:10.5px; color:#cbd5e0; margin-top:4px; font-weight:bold;">Hareket etme! Uzaklaşırsan iptal olur.</div>
    `;
    document.body.appendChild(barWrap);

    let activeChannelNode = null;
    let channelTicks = 0;
    const CHANNEL_DURATION = 180;
    const NODE_COOLDOWN_TICKS = 20 * 60;

    window.triggerSabotage = function () {
        if (typeof gameState === 'undefined' || gameState !== 'PLAYING' || isPlayerIncapacitated()) return;
        if (typeof myActor === 'undefined' || !myActor || !myActor.rootGroup) return;
        if (typeof sabotageNodes === 'undefined' || activeChannelNode) return;

        const mePos = myActor.rootGroup.position;
        let nearest = null, minDist = 3.2;
        sabotageNodes.forEach(n => {
            const d = Math.hypot(n.x - mePos.x, n.z - mePos.z);
            if (d < minDist) { minDist = d; nearest = n; }
        });

        if (!nearest) { setHeldText(`⚠️ Yakınında kurcalanacak bir sabotaj panosu yok!`); return; }
        if (nearest.nodeCooldown && nearest.nodeCooldown > 0) {
            setHeldText(`⏳ ${nearest.name} kilitli! (${Math.ceil(nearest.nodeCooldown / 60)} sn bekle)`);
            return;
        }
        activeChannelNode = nearest;
        channelTicks = 0;
        barWrap.style.display = 'block';
    };

    function updateSabotageLoop() {
        requestAnimationFrame(updateSabotageLoop);
        if (typeof gameState === 'undefined' || gameState !== 'PLAYING' || isPlayerIncapacitated()) {
            barWrap.style.display = 'none';
            activeChannelNode = null;
            return;
        }

        if (typeof sabotageNodes !== 'undefined') {
            sabotageNodes.forEach(n => {
                if (n.nodeCooldown > 0) {
                    n.nodeCooldown--;
                    if (n.nodeCooldown % 30 === 0 && n.banner) {
                        const secLeft = Math.ceil(n.nodeCooldown / 60);
                        n.banner.updateBanner(false, secLeft, n.isBroken, `🔒 Kilitli: ${secLeft} sn`);
                    }
                    if (n.nodeCooldown === 0 && n.banner) {
                        n.banner.updateBanner(!n.isBroken, 0, n.isBroken, n.isBroken ? "⚠️ ARIZALI! Tamir Et [Q]" : "Yaklaş & Kurcala [Q] (3 sn)");
                    }
                }
            });
        }

        if (activeChannelNode && typeof myActor !== 'undefined' && myActor.rootGroup) {
            const mePos = myActor.rootGroup.position;
            if (Math.hypot(activeChannelNode.x - mePos.x, activeChannelNode.z - mePos.z) > 3.2 || (typeof mySlipTimer !== 'undefined' && mySlipTimer > 0)) {
                barWrap.style.display = 'none';
                setHeldText(`❌ Uzaklaştığın için kurcalama iptal oldu!`);
                activeChannelNode = null; channelTicks = 0;
                return;
            }

            channelTicks++;
            const pct = Math.min(100, Math.round((channelTicks / CHANNEL_DURATION) * 100));
            const secLeft = Math.max(0, ((CHANNEL_DURATION - channelTicks) / 60)).toFixed(1);
            const isRepairing = activeChannelNode.isBroken;
            const titleEl = document.getElementById('sab-chan-title');
            const fillEl = document.getElementById('sab-chan-fill');

            if (titleEl) {
                titleEl.style.color = isRepairing ? '#80ed99' : '#ffb703';
                titleEl.innerText = isRepairing ? `🔧 TAMİR EDİLİYOR: ${activeChannelNode.name} (${secLeft}s)` : `⚡ SABOTE EDİLİYOR: ${activeChannelNode.name} (${secLeft}s)`;
            }
            if (fillEl) {
                fillEl.style.width = `${pct}%`;
                fillEl.style.background = isRepairing ? 'linear-gradient(90deg, #52b788, #80ed99)' : 'linear-gradient(90deg, #ffb703, #ff006e)';
            }

            if (channelTicks >= CHANNEL_DURATION) {
                const targetNode = activeChannelNode;
                barWrap.style.display = 'none';
                activeChannelNode = null; channelTicks = 0;
                if (typeof window.executeSabotageNode === 'function') window.executeSabotageNode(targetNode);
                targetNode.nodeCooldown = NODE_COOLDOWN_TICKS;
                if (targetNode.banner) targetNode.banner.updateBanner(false, 20, targetNode.isBroken, "🔒 Kilitli: 20 sn");
            }
        }
    }
    updateSabotageLoop();
})();

// ============================================================================
// MOBİL (iOS SAFARI + ANDROID) EKRAN UYUMU VE PERFORMANS OPTİMİZASYONU
// ============================================================================
(function initMobileLandscapeAndPerformance() {
    const ua = navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isMobile = isIOS || /Android|Mobi/i.test(ua) ||
        (navigator.maxTouchPoints > 1 && Math.min(window.screen.width, window.screen.height) < 900);

    if (!isMobile) return;

    function upsertMeta(name, content) {
        let meta = document.querySelector(`meta[name="${name}"]`);
        if (!meta) {
            meta = document.createElement('meta');
            meta.name = name;
            document.head.appendChild(meta);
        }
        meta.content = content;
    }
    upsertMeta('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
    upsertMeta('apple-mobile-web-app-capable', 'yes');
    upsertMeta('apple-mobile-web-app-status-bar-style', 'black-translucent');

    function getRealViewport() {
        const vv = window.visualViewport;
        const w = Math.round(vv ? vv.width : window.innerWidth);
        const h = Math.round(vv ? vv.height : window.innerHeight);
        return { w: Math.max(1, w), h: Math.max(1, h) };
    }

    try {
        const { w, h } = getRealViewport();
        if (typeof renderer !== 'undefined' && renderer) {
            renderer.setPixelRatio(1);
            renderer.shadowMap.enabled = false;
            renderer.shadowMap.autoUpdate = false;
            renderer.setSize(w, h, false);
        }
        if (typeof dirLight !== 'undefined' && dirLight) {
            dirLight.castShadow = false;
        }
        if (typeof scene !== 'undefined' && scene) {
            scene.traverse(obj => {
                if (obj.isMesh && obj.material) {
                    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                    mats.forEach(m => { if (m) m.needsUpdate = true; });
                }
            });
        }
        if (typeof window.animateActorVertices === 'function' && !window.animateActorVertices._mobileWrapped) {
            const origAnim = window.animateActorVertices;
            const wrappedAnim = function (actor, breathTime) {
                if (!actor) return;
                actor._mSkip = !actor._mSkip;
                if (actor._mSkip) return;
                origAnim(actor, breathTime);
            };
            wrappedAnim._mobileWrapped = true;
            window.animateActorVertices = wrappedAnim;
        }
    } catch (e) { }

    if (!document.getElementById('mobile-landscape-css')) {
        const style = document.createElement('style');
        style.id = 'mobile-landscape-css';
        style.textContent = `
            html, body {
                position: fixed;
                inset: 0;
                width: 100%;
                height: 100%;
                height: 100dvh;
                margin: 0;
                padding: 0;
                overflow: hidden;
                touch-action: none;
                overscroll-behavior: none;
                -webkit-user-select: none;
                user-select: none;
                -webkit-touch-callout: none;
            }
            canvas {
                position: fixed !important;
                top: 0 !important;
                left: 0 !important;
                width: 100% !important;
                height: 100% !important;
                display: block !important;
            }
            @media (max-height: 520px) {
                #lobby-overlay {
                    overflow-y: auto !important;
                    -webkit-overflow-scrolling: touch;
                    align-items: flex-start !important;
                    padding: 10px max(14px, env(safe-area-inset-right)) 16px max(14px, env(safe-area-inset-left)) !important;
                }
                #joystick-zone {
                    transform: scale(0.80);
                    transform-origin: bottom left;
                    left: max(12px, env(safe-area-inset-left)) !important;
                }
                #action-buttons {
                    transform: scale(0.80);
                    transform-origin: bottom right;
                    right: max(12px, env(safe-area-inset-right)) !important;
                }
                #mission-card {
                    transform: scale(0.78);
                    transform-origin: top left;
                    left: max(10px, env(safe-area-inset-left)) !important;
                }
            }
        `;
        document.head.appendChild(style);
    }

    function syncViewportSize() {
        window.scrollTo(0, 0);
        const { w, h } = getRealViewport();
        if (typeof camera !== 'undefined' && typeof renderer !== 'undefined') {
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setPixelRatio(1);
            renderer.setSize(w, h, false);
        }
        checkOrientationOverlay();
    }

    function scheduleViewportSync() {
        syncViewportSize();
        setTimeout(syncViewportSize, 120);
        setTimeout(syncViewportSize, 380);
        setTimeout(syncViewportSize, 750);
    }

    async function enterLandscapeFullscreen() {
        if (!isIOS) {
            try {
                const el = document.documentElement;
                if (!document.fullscreenElement) {
                    if (el.requestFullscreen) await el.requestFullscreen();
                    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
                }
            } catch (e) { }
            try {
                if (screen.orientation && screen.orientation.lock) {
                    await screen.orientation.lock('landscape');
                }
            } catch (e) { }
        }
        scheduleViewportSync();
    }

    let userDismissedPortrait = false;
    const rotateOv = document.createElement('div');
    rotateOv.id = 'rotate-landscape-overlay';
    rotateOv.style.cssText = `
        position: fixed; inset: 0; background: rgba(10, 14, 26, 0.96);
        z-index: 100000; display: none; flex-direction: column;
        align-items: center; justify-content: center; text-align: center;
        padding: 24px; color: #f8fafc; font-family: system-ui, sans-serif;
    `;
    rotateOv.innerHTML = `
        <div style="font-size: 54px; margin-bottom: 10px;">📱🔄</div>
        <h2 style="margin: 0 0 8px; font-size: 22px; color: #ffb703;">YATAY EKRAN GEREKLİ</h2>
        <p style="margin: 0 0 18px; font-size: 14px; color: #cbd5e1; max-width: 320px; line-height: 1.45;">
            ${isIOS
            ? 'iPhone\'unu yan çevir. Ekran dönmüyorsa sağ üstten Denetim Merkezi\'ni indirip <b>Dikey Yön Kilidi</b> simgesini kapat.'
            : 'Ev Kaosu yatay ekranda çok daha rahat oynanır. Aşağıdaki butona dokun veya telefonunu yan çevir.'}
        </p>
        <button id="btn-force-landscape" style="
            padding: 14px 24px; font-size: 15px; font-weight: 900; border: none;
            border-radius: 14px; background: linear-gradient(90deg, #52b788, #80ed99);
            color: #0b1320; cursor: pointer; box-shadow: 0 6px 22px rgba(128,237,153,0.35);
        ">${isIOS ? '🔄 EKRANI HİZALA' : '🔄 TAM EKRAN & YATAY OYNA'}</button>
        <button id="btn-dismiss-portrait" style="
            margin-top: 14px; background: transparent; border: none;
            color: #94a3b8; font-size: 12px; text-decoration: underline; cursor: pointer;
        ">Şimdilik dikey devam et</button>
    `;
    document.body.appendChild(rotateOv);

    const fsBtn = document.createElement('button');
    fsBtn.id = 'btn-mobile-fs';
    fsBtn.innerText = isIOS ? '🔄' : '⛶';
    fsBtn.title = isIOS ? 'Ekranı Yeniden Hizala' : 'Tam Ekran / Yatay';
    fsBtn.style.cssText = `
        position: fixed; top: 10px; right: max(10px, env(safe-area-inset-right)); z-index: 95;
        width: 38px; height: 38px; border-radius: 10px;
        border: 1.5px solid #475569; background: rgba(15, 23, 42, 0.8);
        color: #fff; font-size: 18px; font-weight: bold; cursor: pointer;
    `;
    document.body.appendChild(fsBtn);

    function checkOrientationOverlay() {
        const { w, h } = getRealViewport();
        const isPortrait = h > w;
        rotateOv.style.display = (isPortrait && !userDismissedPortrait) ? 'flex' : 'none';
    }

    document.getElementById('btn-force-landscape').addEventListener('click', () => enterLandscapeFullscreen());
    document.getElementById('btn-dismiss-portrait').addEventListener('click', () => {
        userDismissedPortrait = true;
        rotateOv.style.display = 'none';
        scheduleViewportSync();
    });
    fsBtn.addEventListener('click', () => enterLandscapeFullscreen());
    document.getElementById('btn-launch-game')?.addEventListener('click', () => enterLandscapeFullscreen());

    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', scheduleViewportSync);
        window.visualViewport.addEventListener('scroll', () => window.scrollTo(0, 0));
    }
    window.addEventListener('orientationchange', scheduleViewportSync);
    window.addEventListener('resize', scheduleViewportSync);
    scheduleViewportSync();
})();