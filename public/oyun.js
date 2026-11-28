// ============================================================================
// MODÜL 4: KONTROLLER, LOBİ, ANA DÖNGÜ, BOT AI VE 6. AŞAMA CEZA/PUANLAMA
// ============================================================================

const socket = typeof io !== 'undefined' ? io() : { emit: () => {}, on: () => {} };

let secilenKarakterim = "Mertoli";
let benHostMuyum = true;
let macBaslatildiMi = false;

let lobiSunucuVerisi = {
    oyunModu: "hybrid",
    sure: 120,
    botDoldur: true,
    kisiSayisi: 8
};

// 6. AŞAMA OYUNCU BAYILMA & 10 SN TERASTAN ATILMA CEZASI DEĞİŞKENLERİ
window.myKnockedTimer = 0;
window.playerRespawnTimer = 0;
window.playerCarriedByBot = null;
window.playerIsThrown = false;
window.playerThrowFrames = 0;
window.playerThrowVx = 0;
window.playerThrowVy = 0;
window.playerThrowVz = 0;
window.playerThrownByBot = null;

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
                ⚠️ CEZA: Görevin 0/3 sıfırlandı & -50 Kaos Puanı!
            </div>
            <div id="respawn-timer-num" style="font-size:44px; font-weight:900; color:#80ed99; line-height:1;">10</div>
            <div style="font-size:12px; color:#94a3b8; margin-top:4px; font-weight:bold;">saniye sonra koruma kalkanıyla eve döneceksin...</div>
        </div>
    `;
    document.body.appendChild(ov);
})();

// Oyuncu Canı 0 Olunca 5 Sn Bayılma Sarmalayıcısı (Botlar omuzlayıp terastan atabilsin)
(function wrapPlayerDamageForKnockout() {
    const origDmg = typeof window.damagePlayer === 'function' ? window.damagePlayer : null;
    if (!origDmg) return;
    window.damagePlayer = function(dmg, dirX, dirZ, sourceName) {
        if (window.playerRespawnTimer > 0 || window.myKnockedTimer > 0 || window.playerIsThrown) return;
        if (typeof myShieldTimer !== 'undefined' && myShieldTimer > 0) {
            origDmg(dmg, dirX, dirZ, sourceName);
            return;
        }
        if (typeof myHp !== 'undefined' && myHp - dmg <= 0) {
            myHp = 0;
            window.myKnockedTimer = 300; // 5 saniye yerde baygın
            if (typeof myHitCooldown !== 'undefined') myHitCooldown = 60;
            if (typeof heldItem !== 'undefined' && heldItem) {
                heldItem.vx = (dirX || 0) * 0.25; heldItem.vz = (dirZ || 0) * 0.25; heldItem.vy = 0.15;
                heldItem.isThrown = true; heldItem = null;
                if (typeof syncActionButtonsUI === 'function') syncActionButtonsUI();
            }
            if (typeof carriedBot !== 'undefined' && carriedBot) {
                carriedBot.actor.rootGroup.position.y = 0;
                carriedBot = null;
                if (typeof syncActionButtonsUI === 'function') syncActionButtonsUI();
            }
            if (myActor?.dizzyStars) myActor.dizzyStars.visible = true;
            if (myActor?.hud) myActor.hud.redraw(0, "💫 BAYILDIN! 5.0s", myTeam);
            const heldEl = document.getElementById('heldItemText');
            if (heldEl) heldEl.innerText = `💥 ${sourceName || 'Rakip'} seni bayılttı! Dikkat, seni terastan atabilirler!`;
            return;
        }
        origDmg(dmg, dirX, dirZ, sourceName);
    };
})();

function isPlayerIncapacitated() {
    return window.myKnockedTimer > 0 || window.playerRespawnTimer > 0 || window.playerIsThrown;
}

// Hem Türkçe isimleri hem de alt çizgili key formatlarını tanıyan akıllı eşleştirici
function charKeyCozumle(rawStr) {
    if (!rawStr) return "mertoli";
    const s = String(rawStr).toLowerCase().trim();
    if (s.includes("sukru") || s.includes("şükrü") || s.includes("siber")) return "siber_sukru";
    if (s.includes("zaff") || s.includes("zafer")) return "zaffline";
    if (s.includes("ugur") || s.includes("uğur") || s.includes("zabit")) return "zabitator_ugur";
    if (s.includes("osman") || s.includes("madik")) return "madik_osman";
    if (s.includes("berlin") || s.includes("gorkem") || s.includes("görkem")) return "berlinyo";
    if (s.includes("svedo") || s.includes("oguz") || s.includes("oğuz")) return "svedoguz";
    if (s.includes("ozan") || s.includes("yaban")) return "yaban_ozan";
    if (s.includes("mert")) return "mertoli";
    return "mertoli";
}

function karttanKarakterOku(card) {
    if (!card) return secilenKarakterim || "Mertoli";
    const attr = card.getAttribute('data-char') || card.getAttribute('data-key') || card.getAttribute('data-character') || card.id;
    const nameEl = card.querySelector('.char-name') || card.querySelector('h3') || card.querySelector('h4') || card.querySelector('strong');
    if (attr && attr.trim() !== "") return attr.trim();
    if (nameEl && nameEl.innerText.trim() !== "") return nameEl.innerText.trim();
    return card.innerText.split('\n')[0].trim() || "Mertoli";
}

function karakterimiUygula(charName) {
    if (!charName) return;
    secilenKarakterim = charName;
    const mappedKey = charKeyCozumle(charName);

    window.selectedCharKey = mappedKey;
    if (typeof selectedCharKey !== 'undefined') selectedCharKey = mappedKey;

    if (typeof selectCharacter === 'function') selectCharacter(mappedKey);
    if (typeof setPlayerCharacter === 'function') setPlayerCharacter(mappedKey);
    if (typeof initPlayerActor === 'function') initPlayerActor(mappedKey);

    const defs = (typeof CHARACTER_DEFS !== 'undefined') ? CHARACTER_DEFS : ((typeof CHAR_CONFIGS !== 'undefined') ? CHAR_CONFIGS : null);
    if (defs && defs[mappedKey] && typeof createActor === 'function' && typeof myActor !== 'undefined' && myActor && myActor.rootGroup) {
        if (myActor.charKey !== mappedKey) {
            const oldPos = myActor.rootGroup.position.clone();
            const oldRot = myActor.rootGroup.rotation.y;
            scene.remove(myActor.rootGroup);
            myActor = createActor(defs[mappedKey], true);
            myActor.charKey = mappedKey;
            myActor.rootGroup.position.copy(oldPos);
            myActor.rootGroup.rotation.y = oldRot;
        }
    }

    if (typeof updateSuperButtonUI === 'function') updateSuperButtonUI();
}

function oyunButonlariniGoster() {
    const joyZone = document.getElementById('joystick-zone');
    const actionBtns = document.getElementById('action-buttons');
    const hudTop = document.getElementById('hud-top-center');
    const missionCard = document.getElementById('mission-card');
    const heldText = document.getElementById('heldItemText');

    if (joyZone) joyZone.style.display = 'flex';
    if (actionBtns) actionBtns.style.display = 'block';
    if (hudTop) hudTop.style.display = 'flex';
    if (missionCard) missionCard.style.display = 'block';
    if (heldText) heldText.style.display = 'block';
}

function yerelMaciBaslat() {
    if (macBaslatildiMi) return;
    macBaslatildiMi = true;

    const goOverlay = document.getElementById('gameover-overlay');
    if (goOverlay) goOverlay.style.display = 'none';

    const seciliKart = document.querySelector('.char-card.selected');
    if (seciliKart) {
        karakterimiUygula(karttanKarakterOku(seciliKart));
    } else {
        karakterimiUygula(secilenKarakterim);
    }

    const lobbyOverlay = document.getElementById('lobby-overlay');
    if (lobbyOverlay) lobbyOverlay.style.display = 'none';

    if (typeof startNewRoundFlow === 'function') {
        startNewRoundFlow();
    } else {
        if (typeof gameState !== 'undefined') gameState = 'PLAYING';
    }

    [60, 1000, 5000, 10100, 10600].forEach(gecikme => {
        setTimeout(() => {
            karakterimiUygula(secilenKarakterim);
            oyunButonlariniGoster();
        }, gecikme);
    });

    oyunButonlariniGoster();
}

window.dogrudanOyunuBaslat = function() {
    const seciliKart = document.querySelector('.char-card.selected');
    if (seciliKart) {
        karakterimiUygula(karttanKarakterOku(seciliKart));
    }
    macBaslatildiMi = false;
    socket.emit('oyunuBaslat', secilenKarakterim);
    yerelMaciBaslat();
};

window.lobiyeGeriDon = function() {
    macBaslatildiMi = false;
    if (typeof roundInterval !== 'undefined' && roundInterval) clearInterval(roundInterval);
    if (typeof gameState !== 'undefined') gameState = 'LOBBY';
    window.gameState = 'LOBBY';
    socket.emit('lobiyeDon');

    const respOverlay = document.getElementById('player-respawn-overlay');
    if (respOverlay) respOverlay.style.display = 'none';
    const goOverlay = document.getElementById('gameover-overlay');
    if (goOverlay) goOverlay.style.display = 'none';
    const lobbyOverlay = document.getElementById('lobby-overlay');
    if (lobbyOverlay) lobbyOverlay.style.display = 'flex';
};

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

    const launchBtn = document.getElementById('btn-launch-game');
    if (launchBtn) {
        launchBtn.disabled = false;
        launchBtn.removeAttribute('disabled');
        launchBtn.style.pointerEvents = 'auto';
        launchBtn.style.opacity = '1';
        launchBtn.style.cursor = 'pointer';
        launchBtn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            window.dogrudanOyunuBaslat();
        };
    }
}

lobiKilitleriniAc();
window.addEventListener('DOMContentLoaded', lobiKilitleriniAc);
setTimeout(lobiKilitleriniAc, 300);

socket.on('lobiGuncellendi', (veri) => {
    benHostMuyum = (socket.id === veri.hostId);

    if (veri.ayarlar) {
        lobiSunucuVerisi.oyunModu = veri.ayarlar.oyunModu || "hybrid";
        lobiSunucuVerisi.sure = parseInt(veri.ayarlar.sure) || 120;
    }

    const modeSelect = document.getElementById('lobbyModeSelect');
    const timeSelect = document.getElementById('lobbyTimeSelect');
    if (modeSelect) { modeSelect.disabled = false; modeSelect.value = lobiSunucuVerisi.oyunModu; }
    if (timeSelect) { timeSelect.disabled = false; timeSelect.value = String(lobiSunucuVerisi.sure); }

    const benimKey = charKeyCozumle(secilenKarakterim);

    document.querySelectorAll('.char-card').forEach(card => {
        const cRaw = karttanKarakterOku(card);
        const cKey = charKeyCozumle(cRaw);
        const seceSocketId = veri.secilenKarakterler ? (veri.secilenKarakterler[cRaw] || veri.secilenKarakterler[cKey]) : null;
        let statusDiv = card.querySelector('.char-status-label');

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

socket.on('macBasliyor', () => {
    yerelMaciBaslat();
});

document.getElementById('lobbyModeSelect')?.addEventListener('change', (e) => {
    socket.emit('ayarlariGuncelle', { oyunModu: e.target.value });
});

document.getElementById('lobbyTimeSelect')?.addEventListener('change', (e) => {
    socket.emit('ayarlariGuncelle', { sure: e.target.value });
});

document.getElementById('btn-rematch')?.addEventListener('click', () => {
    window.dogrudanOyunuBaslat();
});

document.getElementById('btn-back-lobby')?.addEventListener('click', () => {
    window.lobiyeGeriDon();
});

document.getElementById('sabotage-btn')?.addEventListener('click', () => { if (!isPlayerIncapacitated() && typeof window.triggerSabotage === 'function') window.triggerSabotage(); });
document.getElementById('btn-super')?.addEventListener('click', () => {
    if (isPlayerIncapacitated()) return;
    window._lastPlayerAttackTime = Date.now();
    if (typeof window.handleMySuperPower === 'function') window.handleMySuperPower();
});
document.getElementById('btn-tut')?.addEventListener('click', () => { if (!isPlayerIncapacitated() && typeof window.handleTutFirlat === 'function') window.handleTutFirlat(); });
document.getElementById('btn-birak')?.addEventListener('click', () => { if (!isPlayerIncapacitated() && typeof window.handleYereDizBirak === 'function') window.handleYereDizBirak(); });
document.getElementById('btn-vur')?.addEventListener('click', () => {
    if (isPlayerIncapacitated()) return;
    window._lastPlayerAttackTime = Date.now();
    if (typeof window.handleVur === 'function') window.handleVur();
});
document.getElementById('btn-kos')?.addEventListener('pointerdown', () => isRunning = true);
document.getElementById('btn-kos')?.addEventListener('pointerup', () => isRunning = false);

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
    if (isPlayerIncapacitated()) return;
    if (k === 'e' || e.code === 'Space') { if (typeof window.handleTutFirlat === 'function') window.handleTutFirlat(); }
    if (k === 'g') { if (typeof window.handleYereDizBirak === 'function') window.handleYereDizBirak(); }
    if (k === 'f') {
        window._lastPlayerAttackTime = Date.now();
        if (typeof window.handleVur === 'function') window.handleVur();
    }
    if (k === 'r') {
        window._lastPlayerAttackTime = Date.now();
        if (typeof window.handleMySuperPower === 'function') window.handleMySuperPower();
    }
    if (k === 'q') { if (typeof window.triggerSabotage === 'function') window.triggerSabotage(); }
    if (e.key === 'Shift') isRunning = true;
});
window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
    if (e.key === 'Shift') isRunning = false;
});

const joyZone = document.getElementById('joystick-zone');
const joyKnob = document.getElementById('joystick-knob');
let joyVec = { x: 0, z: 0 }, joyActive = false;

if (joyZone) {
    joyZone.addEventListener('pointerdown', (e) => { joyActive = true; updateJoystick(e); });
    window.addEventListener('pointermove', (e) => { if (joyActive) updateJoystick(e); });
    window.addEventListener('pointerup', () => {
        joyActive = false; joyVec = { x: 0, z: 0 };
        if (joyKnob) joyKnob.style.transform = `translate(0px, 0px)`;
    });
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
// 5. & 6. AŞAMA: BOT YAPAY ZEKASI, CEZALAR VE KAOS PUANI FORMÜLÜ
// ============================================================================

const BOT_COMBO_POOL = [
    {
        title: '💥 Ağır Yıkım',
        stages: [
            { type: 'THROW_ITEM', target: 3, progress: 0 },
            { type: 'SABOTAGE', target: 1, progress: 0 },
            { type: 'TERRACE_THROW', target: 1, progress: 0 }
        ]
    },
    {
        title: '🍵 Çay Baronu',
        stages: [
            { type: 'DRINK_TEA', target: 2, progress: 0 },
            { type: 'KNOCKOUT', target: 2, progress: 0 },
            { type: 'TERRACE_THROW', target: 1, progress: 0 }
        ]
    },
    {
        title: '🕵️‍♂️ Kaos Ajanı',
        stages: [
            { type: 'SABOTAGE', target: 1, progress: 0 },
            { type: 'THROW_ITEM', target: 3, progress: 0 },
            { type: 'TERRACE_THROW', target: 1, progress: 0 }
        ]
    },
    {
        title: '🥊 Ağır Abi',
        stages: [
            { type: 'KNOCKOUT', target: 2, progress: 0 },
            { type: 'DRINK_TEA', target: 2, progress: 0 },
            { type: 'TERRACE_THROW', target: 1, progress: 0 }
        ]
    }
];

function initAllBotsPhase5AI() {
    if (typeof npcBots === 'undefined') return;
    npcBots.forEach((bot, idx) => {
        const template = BOT_COMBO_POOL[(idx + Math.floor(Math.random() * BOT_COMBO_POOL.length)) % BOT_COMBO_POOL.length];
        bot.p5Mission = JSON.parse(JSON.stringify(template));
        bot.p5Mission.currentStage = 0;
        bot.p5AlarmTriggered = false;
        bot.alerted80 = true;
        bot.missionTitle = `${bot.p5Mission.title} [1/3]`;
        bot.missionProgress = 0;
        bot.respawnTimer = 0;
        bot.timesThrownOut = 0;
        bot.carryingBot = null;
        bot.carryingPlayer = false;
        bot.carriedByBot = null;
        bot.sabotageChannelNode = null;
        bot.sabotageChannelTicks = 0;
        bot.thrownByBot = null;
        bot._wasKnocked = false;
        bot._lastHitByPlayer = 0;
        bot._lastHitByBot = null;
        bot._lastHitByBotTime = 0;
        bot._stuckTicks = 0;
        bot._lastCheckX = bot.actor.rootGroup.position.x;
        bot._lastCheckZ = bot.actor.rootGroup.position.z;
        bot.actor.rootGroup.visible = true;
    });
}

function awardBotChaos(bot, points) {
    if (!bot) return;
    bot.chaosScore = Math.max(0, (bot.chaosScore || 0) + points);
    if (bot.team === 'BLUE' || bot.team === 'RED') {
        if (typeof window.addChaosPoints === 'function') {
            window.addChaosPoints(points, bot.team);
        }
    }
}

function resetBotMissionToZero(bot) {
    if (!bot) return;
    bot.timesThrownOut = (bot.timesThrownOut || 0) + 1;
    const penalty = window.CHAOS_RULES?.PENALTY_THROWN_OUT || -50;
    awardBotChaos(bot, penalty);

    if (bot.p5Mission) {
        bot.p5Mission.currentStage = 0;
        bot.p5Mission.stages.forEach(s => { s.progress = 0; });
        bot.p5AlarmTriggered = false;
        bot.missionTitle = `${bot.p5Mission.title} [1/3]`;
        bot.missionProgress = 0;
    }

    if (typeof alarmTargetBot !== 'undefined' && alarmTargetBot === bot) {
        alarmTargetType = null;
        alarmTargetBot = null;
        const banner = document.getElementById('alarm-banner');
        if (banner) banner.style.display = 'none';
    }
}

function registerBotComboAction(bot, actionType, amount = 1) {
    if (!bot || !bot.p5Mission || typeof gameState === 'undefined' || gameState !== 'PLAYING') return;
    if (typeof currentMode !== 'undefined' && currentMode === 'team') return;

    const m = bot.p5Mission;
    const stgIdx = m.currentStage || 0;
    const stg = m.stages[stgIdx];
    if (!stg || stg.type !== actionType) return;

    stg.progress = Math.min(stg.target, (stg.progress || 0) + amount);

    if (stg.progress >= stg.target) {
        m.currentStage++;
        awardBotChaos(bot, window.CHAOS_RULES?.STAGE_CLEAR || 100);

        if (m.currentStage === 2 && !bot.p5AlarmTriggered) {
            bot.p5AlarmTriggered = true;
            const bPos = bot.actor.rootGroup.position;
            const bRoom = (typeof getRoomInfoAt === 'function' ? getRoomInfoAt(bPos.x, bPos.z)?.name : null) || 'EV';
            if (typeof trigger80PercentAlarm === 'function') {
                trigger80PercentAlarm(bot.name, bRoom, 'BOT', bot);
            }
        }

        if (m.currentStage >= 3) {
            awardBotChaos(bot, window.CHAOS_RULES?.MISSION_COMPLETE || 300);
            bot.missionTitle = `${m.title} [3/3 BİTTİ!]`;
            bot.missionProgress = 100;
            if (typeof endRound === 'function') {
                endRound(bot.name, `🤖 ${bot.name}, "${m.title}" 3 aşamalı kombo görevini senden önce tamamlayarak maçı kazandı!`);
            }
            return;
        }
    }

    const activeIdx = Math.min(2, m.currentStage);
    const activeStg = m.stages[activeIdx];
    bot.missionTitle = `${m.title} [${activeIdx + 1}/3]`;
    bot.missionProgress = Math.min(99, Math.round(((m.currentStage + (activeStg.progress / activeStg.target)) / 3) * 100));
}

function executeBotSabotageEffect(bot, targetNode) {
    if (!bot || !targetNode) return;
    targetNode.isBroken = !targetNode.isBroken;
    targetNode.nodeCooldown = 20 * 60;
    if (targetNode.banner) {
        targetNode.banner.updateBanner(false, 20, targetNode.isBroken, "🔒 Kilitli: 20 sn");
    }

    const heldEl = document.getElementById('heldItemText');

    if (targetNode.id === 'valve') {
        if (targetNode.isBroken) {
            if (typeof floodTimer !== 'undefined') floodTimer = 25 * 60;
            if (typeof addWaterPuddle === 'function') {
                addWaterPuddle(0.0, 3.0, 2.3, "Salon Su Baskını", false, 'water');
                addWaterPuddle(-2.0, -4.0, 1.9, "Koridor Su Baskını", false, 'water');
                addWaterPuddle(-14.0, -11.0, 2.0, "Yatak Odası Su Baskını", false, 'water');
                addWaterPuddle(-14.5, 5.0, 1.9, "Oyun Odası Su Baskını", false, 'water');
            }
            if (typeof playSoundEffect === 'function') playSoundEffect('alarm');
            if (heldEl) heldEl.innerText = `🌊 ${bot.name} BANYO VANASINI PATLATTI! Evin her yerini su bastı!`;
        } else {
            if (typeof floodTimer !== 'undefined') floodTimer = 0;
            if (typeof clearAllWaterPuddles === 'function') clearAllWaterPuddles();
            if (typeof slipperyPuddles !== 'undefined') {
                for (let i = slipperyPuddles.length - 1; i >= 0; i--) {
                    const p = slipperyPuddles[i];
                    if (p.style === 'water' || p.isFlood) {
                        if (p.mesh && typeof scene !== 'undefined') scene.remove(p.mesh);
                        slipperyPuddles.splice(i, 1);
                    }
                }
            }
            if (heldEl) heldEl.innerText = `🚰 ${bot.name} banyo vanasını tamir etti, sular çekildi!`;
        }
    } else if (targetNode.id === 'breaker') {
        if (targetNode.isBroken) {
            if (typeof blackoutTimer !== 'undefined') blackoutTimer = 25 * 60;
            if (typeof hemiLight !== 'undefined') hemiLight.intensity = 0.04;
            if (typeof dirLight !== 'undefined') dirLight.intensity = 0.04;
            if (typeof mySpotLight !== 'undefined') mySpotLight.intensity = 0.05;
            if (typeof flashlight !== 'undefined') flashlight.intensity = 2.8;
            if (typeof playSoundEffect === 'function') playSoundEffect('alarm');
            if (heldEl) heldEl.innerText = `⚡ ${bot.name} ŞALTERİ İNDİRDİ! Ev karanlığa gömüldü!`;
        } else {
            if (typeof blackoutTimer !== 'undefined') blackoutTimer = 0;
            if (typeof hemiLight !== 'undefined') hemiLight.intensity = 0.45;
            if (typeof dirLight !== 'undefined') dirLight.intensity = 0.58;
            if (typeof mySpotLight !== 'undefined') mySpotLight.intensity = 0.55;
            if (typeof flashlight !== 'undefined') flashlight.intensity = 0.0;
            if (heldEl) heldEl.innerText = `💡 ${bot.name} şalteri kaldırdı, elektrikler geldi!`;
        }
    } else if (targetNode.id === 'socket') {
        if (targetNode.isBroken) {
            if (typeof reverseCtrlTimer !== 'undefined') reverseCtrlTimer = 20 * 60;
            if (typeof healStations !== 'undefined') {
                healStations.forEach(st => { st.isSabotaged = true; if (st.banner) st.banner.updateBanner(true, 0, true); });
            }
            if (typeof playSoundEffect === 'function') playSoundEffect('alarm');
            if (heldEl) heldEl.innerText = `🔌 ${bot.name} KOMBİ/PRİZİ BOZDU! Kontroller ters döndü!`;
        } else {
            if (typeof reverseCtrlTimer !== 'undefined') reverseCtrlTimer = 0;
            if (typeof healStations !== 'undefined') {
                healStations.forEach(st => { st.isSabotaged = false; if (st.banner) st.banner.updateBanner(true, 0, false); });
            }
            if (heldEl) heldEl.innerText = `🔧 ${bot.name} kombi/prizi tamir etti, kontroller düzeldi!`;
        }
    }

    awardBotChaos(bot, window.CHAOS_RULES?.SABOTAGE || 40);
    registerBotComboAction(bot, 'SABOTAGE', 1);
    if (bot.actor?.hud) bot.actor.hud.redraw(bot.hp, "⚡ SABOTAJ!", bot.team);
}

// ============================================================================
// ANA OYUN DÖNGÜSÜ (ANIMATE)
// ============================================================================

const clock = new THREE.Clock();
let prevHeldItem = null;
let prevGameState = 'LOBBY';

function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.1);
    const now = clock.getElapsedTime();

    if (typeof myActor === 'undefined' || !myActor || !myActor.rootGroup) {
        if (typeof renderer !== 'undefined' && typeof scene !== 'undefined' && typeof camera !== 'undefined') {
            renderer.render(scene, camera);
        }
        return;
    }

    const meGroup = myActor.rootGroup;

    if (typeof gameState === 'undefined' || gameState !== 'PLAYING') {
        prevHeldItem = null;
        prevGameState = typeof gameState !== 'undefined' ? gameState : 'LOBBY';
        const respOv = document.getElementById('player-respawn-overlay');
        if (respOv) respOv.style.display = 'none';
        if (typeof animateActorVertices === 'function') {
            animateActorVertices(myActor, now);
            if (typeof npcBots !== 'undefined') npcBots.forEach(b => animateActorVertices(b.actor, now));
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
        prevGameState = 'PLAYING';
    }

    const hedefKey = charKeyCozumle(secilenKarakterim);
    if (myActor.charKey !== hedefKey) {
        karakterimiUygula(secilenKarakterim);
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
                sabotageNodes.forEach(n => {
                    if (n.id === 'valve') { n.isBroken = false; n.banner.updateBanner(true, 0, false); }
                });
            }
            document.getElementById('heldItemText').innerText = `🚰 Su baskını sona erdi, kuru odalar normale döndü!`;
        }
    }

    if (typeof reverseCtrlTimer !== 'undefined' && reverseCtrlTimer > 0) reverseCtrlTimer--;

    if (typeof blackoutTimer !== 'undefined' && blackoutTimer > 0) {
        blackoutTimer--;
        if (blackoutTimer === 0) {
            hemiLight.intensity = 0.45;
            dirLight.intensity = 0.58;
            mySpotLight.intensity = 0.55;
            flashlight.intensity = 0.0;
            if (typeof sabotageNodes !== 'undefined') {
                sabotageNodes.forEach(n => { if (n.id === 'breaker') n.isBroken = false; });
            }
            document.getElementById('heldItemText').innerText = `💡 Elektrikler Geldi!`;
        }
    }

    if (typeof flashlight !== 'undefined' && flashlight && typeof flashTarget !== 'undefined') {
        flashlight.position.set(meGroup.position.x, 1.35, meGroup.position.z);
        flashTarget.position.set(meGroup.position.x + lastMoveDir.x * 6, 0.5, meGroup.position.z + lastMoveDir.z * 6);
    }

    if (typeof sabotageNodes !== 'undefined') {
        sabotageNodes.forEach(node => {
            const showArrow = !isPlayerIncapacitated() && (node.isBroken || (activeMission?.stages?.[activeMission.currentStage]?.type === 'SABOTAGE'));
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

    // ------------------------------------------------------------------------
    // OYUNCU DURUMU: 10 SN CEZA BEKLEME / TERASTAN UÇMA / BAYGINLIK / NORMAL HAREKET
    // ------------------------------------------------------------------------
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
            myHp = 100;
            myShieldTimer = 180; // 3 saniye doğma koruması
            myActor.hud.redraw(100, "🛡️ GERİ DÖNDÜN!", myTeam);
            document.getElementById('heldItemText').innerText = `🔄 10 sn ceza bitti! Koruma kalkanıyla eve döndün (Görev: 0/3).`;
        }
    } else if (window.playerIsThrown) {
        window.playerThrowFrames++;
        const nx = meGroup.position.x + window.playerThrowVx;
        const nz = meGroup.position.z + window.playerThrowVz;
        if (nz > 13.5 || canMoveTo(nx, nz, true)) {
            meGroup.position.x = nx;
            meGroup.position.z = nz;
        } else {
            window.playerThrowVx *= -0.45;
            window.playerThrowVz *= -0.45;
        }
        meGroup.position.y += window.playerThrowVy;
        window.playerThrowVy -= 0.016;
        myActor.bodyPostureGroup.rotation.x += 0.18;
        myActor.bodyPostureGroup.rotation.z = Math.PI / 2;

        if (window.playerThrowFrames > 20 && (meGroup.position.z > 15.8 || meGroup.position.y < -1.0)) {
            const attackerBot = window.playerThrownByBot;
            window.playerIsThrown = false;
            window.playerThrowFrames = 0;
            window.myKnockedTimer = 0;
            window.playerCarriedByBot = null;
            window.playerThrownByBot = null;
            window.playerRespawnTimer = 10 * 60; // 10 saniye bekleme cezası!

            meGroup.visible = false;
            meGroup.position.set(0, -20, 0);
            if (myActor.dizzyStars) myActor.dizzyStars.visible = false;

            const attText = document.getElementById('respawn-attacker-text');
            if (attText) attText.innerText = `${attackerBot ? attackerBot.name : 'Rakip'} seni Dar Teras'tan aşağı uçurdu!`;

            if (attackerBot) {
                awardBotChaos(attackerBot, window.CHAOS_RULES?.TERRACE_THROW || 150);
                registerBotComboAction(attackerBot, 'TERRACE_THROW', 1);
            }
            if (typeof window.resetPlayerMissionToZero === 'function') {
                window.resetPlayerMissionToZero(attackerBot ? attackerBot.name : 'Rakip');
            }
        } else if (meGroup.position.y <= 0 && meGroup.position.z <= 15.8) {
            meGroup.position.y = 0;
            window.playerThrowVx *= 0.5;
            window.playerThrowVz *= 0.5;
            if (Math.hypot(window.playerThrowVx, window.playerThrowVz) < 0.03) {
                window.playerIsThrown = false;
                window.playerThrowFrames = 0;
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
        if (!window.playerCarriedByBot) {
            if (myActor.modelHolder) myActor.modelHolder.position.set(0, 0, 0);
            myActor.bodyPostureGroup.rotation.x = 0;
            myActor.bodyPostureGroup.rotation.z += (Math.PI / 2 - myActor.bodyPostureGroup.rotation.z) * 0.22;
        }
        if (window.myKnockedTimer === 0) {
            myHp = 55;
            myShieldTimer = 90;
            if (myActor.dizzyStars) myActor.dizzyStars.visible = false;
            if (myActor.modelHolder) myActor.modelHolder.position.set(0, 0, 0);
            myActor.bodyPostureGroup.rotation.set(0, 0, 0);
            if (window.playerCarriedByBot) {
                const cBot = window.playerCarriedByBot;
                cBot.carryingPlayer = false;
                window.playerCarriedByBot = null;
                meGroup.position.set(cBot.actor.rootGroup.position.x + 1.0, 0, cBot.actor.rootGroup.position.z - 1.0);
            }
            myActor.hud.redraw(myHp, "💪 AYILDIN!", myTeam);
            document.getElementById('heldItemText').innerText = `💪 Ayıldın! (55 HP) Hemen çay içip toparlan!`;
        }
    } else {
        // NORMAL OYUNCU HAREKETİ
        let inputX = joyVec.x, inputZ = joyVec.z;
        if (keys['w'] || keys['arrowup']) inputZ -= 1;
        if (keys['s'] || keys['arrowdown']) inputZ += 1;
        if (keys['a'] || keys['arrowleft']) inputX -= 1;
        if (keys['d'] || keys['arrowright']) inputX += 1;

        if (typeof reverseCtrlTimer !== 'undefined' && reverseCtrlTimer > 0) {
            inputX *= -1; inputZ *= -1;
        }

        const inputLen = Math.hypot(inputX, inputZ);
        if (inputLen > 1) { inputX /= inputLen; inputZ /= inputLen; }

        if (mySpeedBoostTimer > 0) mySpeedBoostTimer--;
        if (myPuddleCooldown > 0) myPuddleCooldown--;

        let maxSpeed = (isRunning || mySpeedBoostTimer > 0) ? 0.195 : 0.135;
        if (selectedCharKey === 'berlinyo') maxSpeed *= 1.08;
        if ((heldItem && heldItem.weight === 'heavy') || carriedBot) maxSpeed *= (selectedCharKey === 'mertoli' ? 0.85 : 0.72);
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
        const isMoving = speedNow > 0.008;

        if (isMoving) {
            if (canMoveTo(meGroup.position.x + velX, meGroup.position.z)) meGroup.position.x += velX;
            else velX *= -0.4;

            if (canMoveTo(meGroup.position.x, meGroup.position.z + velZ)) meGroup.position.z += velZ;
            else velZ *= -0.4;

            if (mySlipTimer === 0 && myActor.spinTimer <= 0) {
                lastMoveDir = { x: velX / speedNow, z: velZ / speedNow };
                const targetRotY = Math.atan2(velX, velZ);
                meGroup.rotation.y = lerpAngle(meGroup.rotation.y, targetRotY, isFloorSlipperyNow ? 0.12 : 0.24);
            }

            myActor.walkPhase += delta * (isRunning ? 17 : 13);
            myActor.walkIntensity += (1.0 - myActor.walkIntensity) * 0.22;
            meGroup.position.y = Math.abs(Math.sin(myActor.walkPhase)) * 0.08;
        } else {
            myActor.walkIntensity *= 0.82;
            meGroup.position.y = 0;
        }

        if (myActor.spinTimer > 0) {
            myActor.spinTimer--;
            meGroup.rotation.y += 0.45;
        }

        if (typeof placementPreview !== 'undefined' && placementPreview && (heldItem || carriedBot)) {
            const pt = getPlacementTarget();
            placementPreview.position.set(pt.x, 0.04, pt.z);
            placementPreview.rotation.y = pt.rotY;
            if (typeof prevPlane !== 'undefined' && prevPlane) {
                prevPlane.material.color.setHex(pt.snappedToDoor ? 0xffb800 : 0x80ed99);
            }
        }

        const targetCarryState = (heldItem || carriedBot) ? 1.0 : 0.0;
        myActor.armRaiseRatio += (targetCarryState - myActor.armRaiseRatio) * 0.18;

        let postureTiltX = 0, postureTiltZ = 0;
        if (mySlipTimer > 0) {
            postureTiltX = -0.45; postureTiltZ = Math.sin(now * 25) * 0.25;
        } else if (myActor.pickupBendTimer > 0) {
            postureTiltX = Math.sin((myActor.pickupBendTimer / 18) * Math.PI) * 0.55;
            myActor.pickupBendTimer--;
        } else if (carriedBot) {
            postureTiltX = 0.14; postureTiltZ = Math.sin(myActor.walkPhase) * 0.08 * myActor.walkIntensity;
        } else if (heldItem && heldItem.weight === 'heavy') {
            postureTiltX = -0.18; postureTiltZ = Math.sin(myActor.walkPhase) * 0.09 * myActor.walkIntensity;
        } else if (heldItem) {
            postureTiltX = -0.08;
        }

        if (myActor.punchTimer > 0) {
            window._lastPlayerAttackTime = Date.now();
            postureTiltX += Math.sin((myActor.punchTimer / 14) * Math.PI) * 0.35;
            myActor.punchTimer--;
        }

        myActor.bodyPostureGroup.rotation.x = postureTiltX;
        myActor.bodyPostureGroup.rotation.z = postureTiltZ;
        if (typeof animateActorVertices === 'function') animateActorVertices(myActor, now);
    }

    // KAYGAN SU / YAĞ / KÖPÜK BİRİKİNTİLERİ
    const playerSpeedNow = Math.hypot(velX, velZ);
    if (typeof slipperyPuddles !== 'undefined') {
        slipperyPuddles.forEach(puddle => {
            if (!isPlayerIncapacitated() && selectedCharKey !== 'zaffline' && myShieldTimer === 0 && mySlipTimer === 0 && myPuddleCooldown === 0 && playerSpeedNow > 0.07) {
                const dMe = Math.hypot(meGroup.position.x - puddle.x, meGroup.position.z - puddle.z);
                if (dMe < puddle.radius) {
                    mySlipTimer = 55; myPuddleCooldown = 140;
                    velX = lastMoveDir.x * 0.24; velZ = lastMoveDir.z * 0.24;
                    const slipMsg = puddle.style === 'oil' ? "YAĞDA KAYDI! 🛢️" : (puddle.style === 'foam' ? "KÖPÜKTE KAYDI! 🫧" : "SUDA KAYDI! 🌊");
                    myActor.hud.redraw(myHp, slipMsg, myTeam);
                    if (typeof spawnHealVisualEffect === 'function') spawnHealVisualEffect(meGroup.position.x, meGroup.position.z, 0x00d2ff);
                    if (heldItem) {
                        heldItem.vx = lastMoveDir.x * 0.35; heldItem.vz = lastMoveDir.z * 0.35; heldItem.vy = 0.18;
                        heldItem.isThrown = true; heldItem = null;
                        if (typeof syncActionButtonsUI === 'function') syncActionButtonsUI();
                    }
                }
            }

            if (typeof npcBots !== 'undefined') {
                npcBots.forEach(bot => {
                    if (bot.respawnTimer > 0) return;
                    if (bot.knockedTimer <= 0 && bot.staggerTimer <= 0 && bot.puddleCooldown <= 0 && bot !== carriedBot && !bot.carriedByBot) {
                        const bPos = bot.actor.rootGroup.position;
                        if (bot.hp > 65 && Math.hypot(bPos.x - puddle.x, bPos.z - puddle.z) < puddle.radius) {
                            bot.staggerTimer = 55; bot.puddleCooldown = 160;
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
                const isDrinkStageActive = m && m.isCombo && m.stages && m.stages[m.currentStage] && m.stages[m.currentStage].type === 'DRINK_TEA';

                if (distMe < 2.25 && (myHp < 100 || st.speedBoost > 0 || isDrinkStageActive)) {
                    const bonus = selectedCharKey === 'madik_osman' ? 10 : 0;
                    myHp = Math.min(100, myHp + st.heal + bonus);
                    if (st.speedBoost > 0) mySpeedBoostTimer = st.speedBoost;
                    myHealsUsedCount++;
                    if (window.myStats) window.myStats.drinks++;
                    if (typeof window.addChaosPoints === 'function') window.addChaosPoints(window.CHAOS_RULES?.DRINK_TEA || 20, 'PLAYER', `${st.title} İçildi!`);
                    if (typeof window.registerComboAction === 'function') window.registerComboAction('DRINK_TEA', 1);
                    myActor.hud.redraw(myHp, `+${st.heal + bonus} HP ŞİFA!`, myTeam);
                    if (typeof spawnHealVisualEffect === 'function') spawnHealVisualEffect(meGroup.position.x, meGroup.position.z);
                    st.cooldownTimer = st.maxCooldown;
                    st.isSabotaged = false;
                    if (st.auraRing) st.auraRing.material.color.setHex(0xe63946);
                    if (st.banner) st.banner.updateBanner(false, Math.ceil(st.maxCooldown / 60));
                    document.getElementById('heldItemText').innerText = `🍵 ${st.title} İçildi! (Canın: ${myHp} HP)`;
                    return;
                }
            }

            if (typeof npcBots !== 'undefined') {
                for (const bot of npcBots) {
                    if (bot.respawnTimer > 0) continue;
                    const botNeedsTeaForMission = bot.p5Mission && bot.p5Mission.stages[bot.p5Mission.currentStage]?.type === 'DRINK_TEA';
                    if (bot.knockedTimer <= 0 && bot !== carriedBot && !bot.carriedByBot && !bot.carryingBot && !bot.carryingPlayer && (bot.hp < 85 || botNeedsTeaForMission)) {
                        const distBot = Math.hypot(bot.actor.rootGroup.position.x - st.x, bot.actor.rootGroup.position.z - st.z);
                        if (distBot < 2.35) {
                            if (st.isSabotaged) {
                                bot.hp = 0; bot.knockedTimer = 420;
                                bot.actor.dizzyStars.visible = true;
                                bot.actor.hud.redraw(0, "ZEHİRLENDİ! ☠️", bot.team);
                                document.getElementById('heldItemText').innerText = `🕵️‍♂️ TUZAK İŞLEDİ! ${bot.name} ilaçlı çayı içip bayıldı!`;
                            } else {
                                bot.hp = Math.min(100, bot.hp + st.heal);
                                awardBotChaos(bot, window.CHAOS_RULES?.DRINK_TEA || 20);
                                registerBotComboAction(bot, 'DRINK_TEA', 1);
                                bot.actor.hud.redraw(bot.hp, `+${st.heal} HP İÇTİ! 🍵`, bot.team);
                                if (typeof spawnHealVisualEffect === 'function') spawnHealVisualEffect(bot.actor.rootGroup.position.x, bot.actor.rootGroup.position.z);
                            }
                            st.isSabotaged = false;
                            st.cooldownTimer = st.maxCooldown;
                            if (st.auraRing) st.auraRing.material.color.setHex(0xe63946);
                            if (st.banner) st.banner.updateBanner(false, Math.ceil(st.maxCooldown / 60));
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

    // OYUNCU EŞYA FIRLATMA KESİN ALGILAMA
    if (typeof heldItem !== 'undefined') {
        if (prevHeldItem && heldItem === null) {
            const isActuallyThrown = prevHeldItem.isThrown || Math.hypot(prevHeldItem.vx || 0, prevHeldItem.vz || 0) > 0.05;
            if (isActuallyThrown && !prevHeldItem._throwCounted) {
                prevHeldItem._throwCounted = true;
                prevHeldItem.thrownBy = 'PLAYER';
                if (window.myStats) window.myStats.throws++;
                if (typeof window.addChaosPoints === 'function') window.addChaosPoints(window.CHAOS_RULES?.THROW_ITEM || 15, 'PLAYER', 'Eşya Fırlatıldı');
                if (typeof window.registerComboAction === 'function') window.registerComboAction('THROW_ITEM', 1);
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
        if (carriedBot.carriedByBot) {
            carriedBot.carriedByBot.carryingBot = null;
            carriedBot.carriedByBot = null;
        }
        const cGroup = carriedBot.actor.rootGroup;
        const cPosture = carriedBot.actor.bodyPostureGroup;
        const cHolder = carriedBot.actor.modelHolder;
        const isStruggling = carriedBot.knockedTimer < 120;
        const struggleShake = isStruggling ? Math.sin(now * 38) * 0.18 : 0;
        const rightVecX = Math.cos(meGroup.rotation.y) * 0.22;
        const rightVecZ = -Math.sin(meGroup.rotation.y) * 0.22;
        const shoulderY = meGroup.position.y + FIXED_CHAR_HEIGHT * 0.62 + Math.abs(Math.sin(myActor.walkPhase)) * 0.06 * myActor.walkIntensity;
        cGroup.position.set(meGroup.position.x + rightVecX, shoulderY, meGroup.position.z + rightVecZ);
        cGroup.rotation.y = meGroup.rotation.y;
        cHolder.position.set(FIXED_CHAR_HEIGHT * 0.42, 0, 0);
        cPosture.rotation.set(0.25 + struggleShake, 0, Math.PI / 2 + struggleShake);
        if (typeof animateActorVertices === 'function') animateActorVertices(carriedBot.actor, now);
    }

    // FIRLATILAN EŞYALAR FİZİK VE HASAR
    if (typeof worldItems !== 'undefined') {
        worldItems.forEach(item => {
            if (item.isThrown) {
                const nx = item.group.position.x + item.vx, nz = item.group.position.z + item.vz;
                if (canMoveTo(nx, nz, false, true)) {
                    item.group.position.x = nx; item.group.position.z = nz;
                } else {
                    item.vx *= -0.45; item.vz *= -0.45;
                }
                item.group.position.y += item.vy; item.vy -= 0.016; item.group.rotation.x += 0.14;

                const dmg = item.weight === 'heavy' ? 40 : (item.weight === 'medium' ? 30 : 20);
                const spd = Math.hypot(item.vx, item.vz) || 1;
                const throwerTeam = item.thrownBy === 'PLAYER' ? myTeam : (item.thrownBy ? item.thrownBy.team : null);

                if (!isPlayerIncapacitated() && item.thrownBy !== 'PLAYER' && !areTeammates(throwerTeam, myTeam)) {
                    const distMe = Math.hypot(meGroup.position.x - item.group.position.x, meGroup.position.z - item.group.position.z);
                    if (distMe < 1.35 && myHitCooldown <= 0) {
                        damagePlayer(Math.round(dmg * 0.65), item.vx / spd, item.vz / spd, item.thrownBy ? `${item.thrownBy.name} (${item.name})` : item.name);
                        item.vx *= -0.25; item.vz *= -0.25; item.vy = 0.08;
                    }
                }

                if (typeof npcBots !== 'undefined') {
                    npcBots.forEach(bot => {
                        if (bot.respawnTimer > 0) return;
                        if (bot === carriedBot || bot.carriedByBot || bot === item.thrownBy) return;
                        const dist = Math.hypot(bot.actor.rootGroup.position.x - item.group.position.x, bot.actor.rootGroup.position.z - item.group.position.z);
                        if (dist < 1.35 && bot.knockedTimer <= 0 && bot.hitCooldown <= 0) {
                            if (item.thrownBy === 'PLAYER') {
                                bot._lastHitByPlayer = Date.now();
                            } else if (item.thrownBy) {
                                bot._lastHitByBot = item.thrownBy;
                                bot._lastHitByBotTime = Date.now();
                            }
                            damageBot(bot, dmg, item.vx / spd, item.vz / spd, item.name, throwerTeam);
                            item.vx *= -0.25; item.vz *= -0.25; item.vy = 0.08;
                        }
                    });
                }

                if (item.group.position.y <= 0) {
                    item.group.position.y = 0; item.group.rotation.x = 0;
                    const itemRoom = getRoomInfoAt(item.group.position.x, item.group.position.z) || { isSlippery: false };
                    const slideKeep = itemRoom.isSlippery ? 0.78 : 0.48;
                    item.vx *= slideKeep; item.vz *= slideKeep;
                    if (Math.hypot(item.vx, item.vz) < 0.025) {
                        item.isThrown = false;
                        item._throwCounted = false;
                        item.thrownBy = null;
                    }
                }
            }
        });
    }

    // BOT FİZİK, 10 SN TERASTAN ATILMA CEZASI VE YAPAY ZEKA
    if (typeof npcBots !== 'undefined') {
        npcBots.forEach(bot => {
            const bGroup = bot.actor.rootGroup;
            const bPosture = bot.actor.bodyPostureGroup;
            const bHolder = bot.actor.modelHolder;

            // 6. AŞAMA: BOT 10 SANİYE CEZA BEKLEMESİ
            if (bot.respawnTimer > 0) {
                bot.respawnTimer--;
                if (bot.respawnTimer === 0) {
                    const spawnX = (typeof bot.origX === 'number') ? bot.origX : 0;
                    const spawnZ = (typeof bot.origZ === 'number') ? bot.origZ : 0;
                    bGroup.position.set(spawnX, 0, spawnZ);
                    bGroup.visible = true;
                    bot.hp = 100;
                    bot.knockedTimer = 0;
                    bot.shieldTimer = 180; // 3 sn koruma
                    if (bPosture) bPosture.rotation.set(0, 0, 0);
                    if (bHolder) bHolder.position.set(0, 0, 0);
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
            if (bot.actor.spinTimer > 0) {
                bot.actor.spinTimer--;
                bGroup.rotation.y += 0.45;
            }

            // FIRLATILAN BOT FİZİĞİ VE TERASTAN DÜŞME CEZASI (10 SN + 0/3 SIFIRLAMA)
            if (bot.isThrownBot) {
                bot.throwFrames = (bot.throwFrames || 0) + 1;
                const nx = bGroup.position.x + bot.throwVx;
                const nz = bGroup.position.z + bot.throwVz;

                if (nz > 13.5 || canMoveTo(nx, nz, true)) {
                    bGroup.position.x = nx;
                    bGroup.position.z = nz;
                } else {
                    bot.throwVx *= -0.45;
                    bot.throwVz *= -0.45;
                }

                bGroup.position.y += bot.throwVy;
                bot.throwVy -= 0.016;
                bPosture.rotation.x += 0.18;
                bPosture.rotation.z = Math.PI / 2;

                if (bot.throwFrames > 20 && (bGroup.position.z > 15.8 || bGroup.position.y < -1.0)) {
                    const attackerBot = bot.thrownByBot || null;
                    bot.isThrownBot = false;
                    bot.thrownByBot = null;
                    bot.throwFrames = 0;
                    bot.knockedTimer = 0;
                    bot._wasKnocked = false;

                    // 6. AŞAMA CEZASI: 10 saniye bekleme + Görevi 0/3 sıfırlama + -50 Puan!
                    bot.respawnTimer = 10 * 60;
                    bGroup.visible = false;
                    bGroup.position.set(0, -20, 0);
                    resetBotMissionToZero(bot);

                    try {
                        const heldEl = document.getElementById('heldItemText');
                        if (attackerBot) {
                            awardBotChaos(attackerBot, window.CHAOS_RULES?.TERRACE_THROW || 150);
                            registerBotComboAction(attackerBot, 'TERRACE_THROW', 1);
                            if (heldEl) heldEl.innerText = `😱 ${attackerBot.name}, ${bot.name} karakterini TERASTAN ATTI! (10 sn ceza & 0/3 sıfırlandı!)`;
                        } else {
                            if (typeof myThrowOutCount !== 'undefined') myThrowOutCount++;
                            if (window.myStats) window.myStats.terraceThrows++;
                            if (typeof window.addChaosPoints === 'function') {
                                window.addChaosPoints(window.CHAOS_RULES?.TERRACE_THROW || 150, 'PLAYER', `${bot.name} Terastan Atıldı!`);
                            }
                            if (heldEl) heldEl.innerText = `🏆 ${bot.name} DAR TERASTAN AŞAĞI ATILDI! (10 sn ceza & görevi 0/3 sıfırlandı!)`;
                            if (typeof window.registerComboAction === 'function') {
                                window.registerComboAction('TERRACE_THROW', 1);
                            }
                        }
                    } catch (err) {
                        console.error("Terastan atma hatası:", err);
                    }
                    return;
                }

                if (bGroup.position.y <= 0 && bGroup.position.z <= 15.8) {
                    bGroup.position.y = 0;
                    bot.throwVx *= 0.5;
                    bot.throwVz *= 0.5;
                    if (Math.hypot(bot.throwVx, bot.throwVz) < 0.03) {
                        bot.isThrownBot = false;
                        bot.thrownByBot = null;
                        bot.throwFrames = 0;
                        bPosture.rotation.set(0, 0, 0);
                        bHolder.position.set(0, 0, 0);
                    }
                }
                return;
            }

            // BAYILMA ANINI YAKALAMA
            if (bot.knockedTimer > 0 && !bot._wasKnocked) {
                bot._wasKnocked = true;
                if (bot.carryingBot) {
                    bot.carryingBot.carriedByBot = null;
                    bot.carryingBot = null;
                }
                if (bot.carryingPlayer) {
                    bot.carryingPlayer = false;
                    window.playerCarriedByBot = null;
                    meGroup.position.y = 0;
                }
                bot.sabotageChannelNode = null;
                bot.sabotageChannelTicks = 0;

                const distMeBot = Math.hypot(meGroup.position.x - bGroup.position.x, meGroup.position.z - bGroup.position.z);
                const hitByMyItem = (Date.now() - (bot._lastHitByPlayer || 0)) < 2500;
                const hitByMyAttack = (Date.now() - (window._lastPlayerAttackTime || 0)) < 1800 && distMeBot < 6.5;

                if (hitByMyItem || hitByMyAttack) {
                    if (window.myStats) window.myStats.knockouts++;
                    if (typeof window.addChaosPoints === 'function') window.addChaosPoints(window.CHAOS_RULES?.KNOCKOUT || 50, 'PLAYER', `${bot.name} Bayıltıldı!`);
                    if (typeof window.registerComboAction === 'function') window.registerComboAction('KNOCKOUT', 1);
                } else if (bot._lastHitByBot && (Date.now() - (bot._lastHitByBotTime || 0)) < 2500) {
                    awardBotChaos(bot._lastHitByBot, window.CHAOS_RULES?.KNOCKOUT || 50);
                    registerBotComboAction(bot._lastHitByBot, 'KNOCKOUT', 1);
                }
            } else if (bot.knockedTimer <= 0) {
                bot._wasKnocked = false;
            }

            // BAYGIN BOT DURUMU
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
                    bot.hp = 55;
                    bot.actor.isLimp = false; bot.actor.dizzyStars.visible = false;
                    bHolder.position.set(0, 0, 0); bPosture.rotation.set(0, 0, 0);
                    if (typeof animateActorVertices === 'function') animateActorVertices(bot.actor, now);
                    bot.actor.hud.redraw(bot.hp, "🍵 ÇAYA KOŞUYOR!", bot.team);
                    if (carriedBot === bot) {
                        bGroup.position.set(meGroup.position.x - lastMoveDir.x * 1.4, 0, meGroup.position.z - lastMoveDir.z * 1.4);
                        velX = -lastMoveDir.x * 0.25; velZ = -lastMoveDir.z * 0.25;
                        carriedBot = null;
                        if (typeof syncActionButtonsUI === 'function') syncActionButtonsUI();
                    }
                    if (bot.carriedByBot) {
                        const cPos = bot.carriedByBot.actor.rootGroup.position;
                        bGroup.position.set(cPos.x + 1.0, 0, cPos.z + 1.0);
                        bot.carriedByBot.carryingBot = null;
                        bot.carriedByBot = null;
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
                if (bot.carryingBot) {
                    bot.carryingBot.carriedByBot = null;
                    bot.carryingBot.actor.rootGroup.position.y = 0;
                    bot.carryingBot = null;
                }
                if (bot.carryingPlayer) {
                    bot.carryingPlayer = false;
                    window.playerCarriedByBot = null;
                    meGroup.position.y = 0;
                }
                bot.sabotageChannelNode = null;
                bot.sabotageChannelTicks = 0;

                bPosture.rotation.x = -0.38 * Math.sin((bot.staggerTimer / 25) * Math.PI);
                bPosture.rotation.z = Math.sin(now * 25) * 0.22;
                if (bot.staggerTimer === 0) {
                    bPosture.rotation.set(0, 0, 0);
                    bot.actor.hud.redraw(bot.hp, bot.hp <= 65 ? "🍵 ÇAYA KOŞUYOR!" : "", bot.team);
                }
                return;
            }

            // BOT OMZUNDA BAYGIN RAKİP VEYA OYUNCU TAŞIYORSA KONUMUNU GÜNCELLE
            if (bot.carryingPlayer) {
                if (window.myKnockedTimer <= 0 || window.playerIsThrown || window.playerRespawnTimer > 0) {
                    bot.carryingPlayer = false;
                    if (window.playerCarriedByBot === bot) window.playerCarriedByBot = null;
                } else {
                    const rightX = Math.cos(bGroup.rotation.y) * 0.22;
                    const rightZ = -Math.sin(bGroup.rotation.y) * 0.22;
                    meGroup.position.set(bGroup.position.x + rightX, FIXED_CHAR_HEIGHT * 0.62, bGroup.position.z + rightZ);
                    meGroup.rotation.y = bGroup.rotation.y;
                    if (myActor.modelHolder) myActor.modelHolder.position.set(FIXED_CHAR_HEIGHT * 0.42, 0, 0);
                    myActor.bodyPostureGroup.rotation.set(0.25, 0, Math.PI / 2);
                }
            } else if (bot.carryingBot) {
                const vic = bot.carryingBot;
                if (vic.knockedTimer <= 0 || vic.isThrownBot || vic === carriedBot || vic.respawnTimer > 0) {
                    vic.carriedByBot = null;
                    bot.carryingBot = null;
                } else {
                    const vGroup = vic.actor.rootGroup;
                    const rightX = Math.cos(bGroup.rotation.y) * 0.22;
                    const rightZ = -Math.sin(bGroup.rotation.y) * 0.22;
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

            // --- BOT KARAR AĞACI ---
            const activeStageType = bot.p5Mission?.stages?.[bot.p5Mission.currentStage]?.type || null;
            let hasTarget = false;
            let moveSpeed = 0.088;

            // ÖNCELİK 1: OMZUNDA OYUNCU VEYA BOT VARSA DAR TERAS'A TAŞI VE AŞAĞI AT!
            if (bot.carryingPlayer || bot.carryingBot) {
                hasTarget = true;
                moveSpeed = 0.095;
                if (bGroup.position.z > 13.3 && bGroup.position.x >= -2.2 && bGroup.position.x <= 7.2) {
                    bot.actor.punchTimer = 14;
                    bGroup.rotation.y = 0;
                    bot.actor.hud.redraw(bot.hp, "🚀 AŞAĞI ATTI!", bot.team);
                    bot.vx = 0; bot.vz = 0;

                    if (bot.carryingPlayer) {
                        bot.carryingPlayer = false;
                        window.playerCarriedByBot = null;
                        window.playerIsThrown = true;
                        window.playerThrownByBot = bot;
                        window.playerThrowFrames = 0;
                        window.playerThrowVx = (Math.random() - 0.5) * 0.06;
                        window.playerThrowVz = 0.34;
                        window.playerThrowVy = 0.24;
                    } else if (bot.carryingBot) {
                        const victim = bot.carryingBot;
                        bot.carryingBot = null;
                        victim.carriedByBot = null;
                        victim.isThrownBot = true;
                        victim.thrownByBot = bot;
                        victim.throwFrames = 0;
                        victim.throwVx = (Math.random() - 0.5) * 0.06;
                        victim.throwVz = 0.34;
                        victim.throwVy = 0.24;
                    }
                } else {
                    const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, 2.5, 14.5, 'DAR TERAS');
                    const dx = nextPt.x - bGroup.position.x, dz = nextPt.z - bGroup.position.z;
                    const dist = Math.hypot(dx, dz) || 1;
                    bot.vx = (dx / dist) * moveSpeed;
                    bot.vz = (dz / dist) * moveSpeed;
                    if (Math.random() < 0.02) bot.actor.hud.redraw(bot.hp, "🚀 TERASA TAŞIYOR!", bot.team);
                }
            }

            // ÖNCELİK 2: SABOTAJ PANOSU KURCALAMA (3 SANİYE)
            if (!hasTarget && bot.sabotageChannelNode) {
                const node = bot.sabotageChannelNode;
                const distNode = Math.hypot(node.x - bGroup.position.x, node.z - bGroup.position.z);
                if (distNode > 3.2 || (node.nodeCooldown && node.nodeCooldown > 0)) {
                    bot.sabotageChannelNode = null;
                    bot.sabotageChannelTicks = 0;
                } else {
                    hasTarget = true;
                    bot.vx = 0; bot.vz = 0;
                    bot.sabotageChannelTicks++;
                    if (bot.sabotageChannelTicks % 20 === 0) {
                        const p = Math.min(100, Math.round((bot.sabotageChannelTicks / 180) * 100));
                        bot.actor.hud.redraw(bot.hp, node.isBroken ? `🔧 TAMİR %${p}` : `⚡ SABOTAJ %${p}`, bot.team);
                    }
                    if (bot.sabotageChannelTicks >= 180) {
                        bot.sabotageChannelNode = null;
                        bot.sabotageChannelTicks = 0;
                        executeBotSabotageEffect(bot, node);
                    }
                }
            }

            // ÖNCELİK 3: CANI AZSA VEYA GÖREVİ ÇAY İÇMEKSE ŞİFA İSTASYONUNA KOŞ
            if (!hasTarget && (bot.hp <= 65 || activeStageType === 'DRINK_TEA')) {
                let bestSt = null, minStDist = 999;
                if (typeof healStations !== 'undefined') {
                    healStations.forEach(st => {
                        if (st.cooldownTimer === 0 && !st.isSabotaged) {
                            const d = Math.hypot(st.x - bGroup.position.x, st.z - bGroup.position.z);
                            if (d < minStDist) { minStDist = d; bestSt = st; }
                        }
                    });
                }
                if (bestSt) {
                    hasTarget = true;
                    moveSpeed = 0.112;
                    const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, bestSt.x, bestSt.z, bestSt.room);
                    const dx = nextPt.x - bGroup.position.x, dz = nextPt.z - bGroup.position.z;
                    const dist = Math.hypot(dx, dz) || 1;
                    bot.vx = (dx / dist) * moveSpeed;
                    bot.vz = (dz / dist) * moveSpeed;
                }
            }

            // ÖNCELİK 4: YERDE BAYGIN OYUNCU VEYA BOT VARSA OMUZLA VE TERASA GÖTÜR!
            if (!hasTarget && !bot.carryingBot && !bot.carryingPlayer) {
                let bestVictim = null;
                let victimIsPlayer = false;
                let maxSearchDist = (activeStageType === 'TERRACE_THROW' || (typeof currentMode !== 'undefined' && currentMode === 'team')) ? 24.0 : 7.0;

                if (window.myKnockedTimer > 60 && !window.playerCarriedByBot && !window.playerIsThrown && window.playerRespawnTimer <= 0 && !areTeammates(bot.team, myTeam)) {
                    const dP = Math.hypot(meGroup.position.x - bGroup.position.x, meGroup.position.z - bGroup.position.z);
                    if (dP < maxSearchDist) {
                        maxSearchDist = dP;
                        victimIsPlayer = true;
                    }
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
                        if (victimIsPlayer) {
                            bot.carryingPlayer = true;
                            window.playerCarriedByBot = bot;
                            document.getElementById('heldItemText').innerText = `😱 ${bot.name} seni omzuna aldı, Dar Teras'a götürüyor!`;
                        } else {
                            bot.carryingBot = bestVictim;
                            bestVictim.carriedByBot = bot;
                        }
                        bot.actor.hud.redraw(bot.hp, "💪 OMUZLADI!", bot.team);
                    } else {
                        moveSpeed = 0.115;
                        const vRoom = (getRoomInfoAt(vPos.x, vPos.z) || { name: '' }).name;
                        const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, vPos.x, vPos.z, vRoom);
                        const dx = nextPt.x - bGroup.position.x, dz = nextPt.z - bGroup.position.z;
                        const dist = Math.hypot(dx, dz) || 1;
                        bot.vx = (dx / dist) * moveSpeed;
                        bot.vz = (dz / dist) * moveSpeed;
                    }
                }
            }

            // ÖNCELİK 5: GÖREVİ SABOTAJSA VEYA BOZUK PANO VARSA PANOYA GİT
            if (!hasTarget && typeof sabotageNodes !== 'undefined' && (activeStageType === 'SABOTAGE' || Math.random() < 0.004)) {
                let bestNode = null, minNodeDist = 999;
                sabotageNodes.forEach(n => {
                    if (!n.nodeCooldown || n.nodeCooldown <= 0) {
                        const d = Math.hypot(n.x - bGroup.position.x, n.z - bGroup.position.z);
                        if (d < minNodeDist) { minNodeDist = d; bestNode = n; }
                    }
                });
                if (bestNode) {
                    hasTarget = true;
                    if (minNodeDist < 2.6) {
                        bot.sabotageChannelNode = bestNode;
                        bot.sabotageChannelTicks = 0;
                        bot.vx = 0; bot.vz = 0;
                    } else {
                        moveSpeed = 0.105;
                        const nRoom = (getRoomInfoAt(bestNode.x, bestNode.z) || { name: '' }).name;
                        const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, bestNode.x, bestNode.z, nRoom);
                        const dx = nextPt.x - bGroup.position.x, dz = nextPt.z - bGroup.position.z;
                        const dist = Math.hypot(dx, dz) || 1;
                        bot.vx = (dx / dist) * moveSpeed;
                        bot.vz = (dz / dist) * moveSpeed;
                    }
                }
            }

            // ÖNCELİK 6: KIRMIZI ALARM HEDEFİ, EŞYA TOPLAMA VE SAVAŞ
            let enemyX = null, enemyZ = null, enemyRoom = null, enemyObj = null, isEnemyPlayer = false;

            if (!hasTarget) {
                if (typeof alarmTargetType !== 'undefined' && alarmTargetType === 'PLAYER' && !isPlayerIncapacitated() && !areTeammates(bot.team, myTeam)) {
                    enemyX = meGroup.position.x; enemyZ = meGroup.position.z;
                    enemyRoom = currentRoom.name; isEnemyPlayer = true;
                    moveSpeed = 0.125;
                } else if (typeof alarmTargetType !== 'undefined' && alarmTargetType === 'BOT' && alarmTargetBot && alarmTargetBot !== bot && alarmTargetBot.respawnTimer <= 0 && alarmTargetBot.knockedTimer <= 0 && !areTeammates(bot.team, alarmTargetBot.team)) {
                    enemyX = alarmTargetBot.actor.rootGroup.position.x;
                    enemyZ = alarmTargetBot.actor.rootGroup.position.z;
                    enemyRoom = (getRoomInfoAt(enemyX, enemyZ) || { name: '' }).name;
                    enemyObj = alarmTargetBot;
                    moveSpeed = 0.12;
                } else {
                    let minEnemyDist = 12.5;
                    if (!isPlayerIncapacitated() && !areTeammates(bot.team, myTeam)) {
                        const dMe = Math.hypot(meGroup.position.x - bGroup.position.x, meGroup.position.z - bGroup.position.z);
                        if (dMe < minEnemyDist) {
                            minEnemyDist = dMe;
                            enemyX = meGroup.position.x; enemyZ = meGroup.position.z;
                            enemyRoom = currentRoom.name; isEnemyPlayer = true;
                        }
                    }
                    npcBots.forEach(other => {
                        if (other !== bot && other.respawnTimer <= 0 && other.knockedTimer <= 0 && !areTeammates(bot.team, other.team)) {
                            const dO = Math.hypot(other.actor.rootGroup.position.x - bGroup.position.x, other.actor.rootGroup.position.z - bGroup.position.z);
                            if (dO < minEnemyDist) {
                                minEnemyDist = dO;
                                enemyX = other.actor.rootGroup.position.x;
                                enemyZ = other.actor.rootGroup.position.z;
                                enemyRoom = (getRoomInfoAt(enemyX, enemyZ) || { name: '' }).name;
                                enemyObj = other; isEnemyPlayer = false;
                            }
                        }
                    });
                }

                if (!bot.heldItem && typeof worldItems !== 'undefined') {
                    let bestItem = null, minItDist = (activeStageType === 'THROW_ITEM') ? 10.0 : 2.5;
                    for (const it of worldItems) {
                        if (!it.isThrown && !it.isBarricade && it !== heldItem && !npcBots.some(b => b.heldItem === it)) {
                            const dIt = Math.hypot(it.group.position.x - bGroup.position.x, it.group.position.z - bGroup.position.z);
                            if (dIt < minItDist) { minItDist = dIt; bestItem = it; }
                        }
                    }
                    if (bestItem) {
                        if (minItDist < 2.2) {
                            bot.heldItem = bestItem;
                        } else if (activeStageType === 'THROW_ITEM') {
                            hasTarget = true;
                            const itRoom = (getRoomInfoAt(bestItem.group.position.x, bestItem.group.position.z) || { name: '' }).name;
                            const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, bestItem.group.position.x, bestItem.group.position.z, itRoom);
                            const dx = nextPt.x - bGroup.position.x, dz = nextPt.z - bGroup.position.z;
                            const dist = Math.hypot(dx, dz) || 1;
                            bot.vx = (dx / dist) * 0.105;
                            bot.vz = (dz / dist) * 0.105;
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
                        bot.heldItem = null;
                        bot.actor.punchTimer = 14;
                        bot.attackCooldown = 115;
                        thrown.vx = dirX * 0.45;
                        thrown.vz = dirZ * 0.45;
                        thrown.vy = 0.16;
                        thrown.isThrown = true;
                        thrown.thrownBy = bot;
                        awardBotChaos(bot, window.CHAOS_RULES?.THROW_ITEM || 15);
                        registerBotComboAction(bot, 'THROW_ITEM', 1);
                        bGroup.rotation.y = Math.atan2(dirX, dirZ);
                    } else if (distToEnemy < 2.3 && bot.attackCooldown <= 0) {
                        bot.actor.punchTimer = 14;
                        bot.attackCooldown = 90;
                        bGroup.rotation.y = Math.atan2(dirX, dirZ);
                        if (isEnemyPlayer) {
                            if (typeof damagePlayer === 'function') damagePlayer(14, dirX, dirZ, bot.name);
                        } else if (enemyObj) {
                            enemyObj._lastHitByBot = bot;
                            enemyObj._lastHitByBotTime = Date.now();
                            if (typeof damageBot === 'function') damageBot(enemyObj, 22, dirX, dirZ, `${bot.name} Yumruğu`, bot.team);
                        }
                    } else {
                        const nextPt = getSmartNextPoint(bGroup.position.x, bGroup.position.z, enemyX, enemyZ, enemyRoom);
                        const ndx = nextPt.x - bGroup.position.x, ndz = nextPt.z - bGroup.position.z;
                        const ndist = Math.hypot(ndx, ndz) || 1;
                        bot.vx = (ndx / ndist) * moveSpeed;
                        bot.vz = (ndz / ndist) * moveSpeed;
                    }
                }
            }

            if (!hasTarget) {
                bot.timer--;
                if (bot.timer <= 0) {
                    bot.vx = (Math.random() - 0.5) * 0.09;
                    bot.vz = (Math.random() - 0.5) * 0.09;
                    bot.timer = 60 + Math.floor(Math.random() * 70);
                }
            }

            // SIKIŞMA ÖNLEYİCİ
            if (Math.hypot(bot.vx, bot.vz) > 0.02 && !bot.sabotageChannelNode) {
                const movedSinceCheck = Math.hypot(bGroup.position.x - (bot._lastCheckX || 0), bGroup.position.z - (bot._lastCheckZ || 0));
                if (movedSinceCheck < 0.08) {
                    bot._stuckTicks = (bot._stuckTicks || 0) + 1;
                    if (bot._stuckTicks > 40) {
                        bot.vx = (Math.random() - 0.5) * 0.14;
                        bot.vz = (Math.random() - 0.5) * 0.14;
                        bot._stuckTicks = 0;
                    }
                } else {
                    bot._stuckTicks = 0;
                    bot._lastCheckX = bGroup.position.x;
                    bot._lastCheckZ = bGroup.position.z;
                }
            }

            bHolder.position.set(0, 0, 0);
            bPosture.rotation.x = bot.actor.punchTimer > 0 ? 0.32 : ((bot.carryingBot || bot.carryingPlayer) ? 0.14 : 0);
            bPosture.rotation.z = hasTarget ? Math.sin(bot.actor.walkPhase) * 0.08 : 0;

            let moved = false;
            if (canMoveTo(bGroup.position.x + bot.vx, bGroup.position.z)) {
                bGroup.position.x += bot.vx; moved = true;
            } else if (!hasTarget) {
                bot.vx *= -1;
            }

            if (canMoveTo(bGroup.position.x, bGroup.position.z + bot.vz)) {
                bGroup.position.z += bot.vz; moved = true;
            } else if (!hasTarget) {
                bot.vz *= -1;
            }

            if (moved && Math.hypot(bot.vx, bot.vz) > 0.005) {
                if (bot.actor.spinTimer <= 0) {
                    bGroup.rotation.y = lerpAngle(bGroup.rotation.y, Math.atan2(bot.vx, bot.vz), 0.18);
                }
                bot.actor.walkPhase += delta * (hasTarget ? 14 : 11);
                bot.actor.walkIntensity = 0.9;
                if (typeof animateActorVertices === 'function') animateActorVertices(bot.actor, now);
            }
        });
    }

    // KAPILAR
    if (typeof doors !== 'undefined') {
        doors.forEach(d => {
            let near = !isPlayerIncapacitated() && Math.hypot(meGroup.position.x - d.centerX, meGroup.position.z - d.centerZ) < 2.8;
            if (!near && typeof npcBots !== 'undefined') {
                for (const b of npcBots) {
                    if (b.respawnTimer > 0) continue;
                    if (Math.hypot(b.actor.rootGroup.position.x - d.centerX, b.actor.rootGroup.position.z - d.centerZ) < 2.6) {
                        near = true; break;
                    }
                }
            }
            d.targetAngle = near ? -Math.PI * 0.55 : 0;
            d.currentAngle += (d.targetAngle - d.currentAngle) * 0.15;
            d.pivot.rotation.y = d.currentAngle;
        });
    }

    let surfaceLabel = 'AHŞAP PARKE 🪵';
    if (currentRoom.slipLabel) {
        surfaceLabel = currentRoom.slipLabel;
    } else if (typeof floodTimer !== 'undefined' && floodTimer > 0) {
        surfaceLabel = 'SABOTAJ: ISLAK ZEMİN 🌊';
    } else if (currentRoom.floorType === 'tile') {
        surfaceLabel = 'KURU SERAMİK';
    }
    const roomEl = document.getElementById('currentRoomName');
    if (roomEl) {
        roomEl.innerText = window.playerRespawnTimer > 0
            ? `💀 TERASTAN DÜŞTÜN (İzleyici Modu)`
            : `${currentRoom.name} (${surfaceLabel})`;
    }
    if (typeof mySpotLight !== 'undefined') mySpotLight.position.set(meGroup.position.x, 8.5, meGroup.position.z + 3);

    // KAMERA TAKİBİ (10 sn ceza sırasında evin üzerinde gezen izleyici kamerası)
    if (typeof camera !== 'undefined' && typeof FIXED_CAM_DIST !== 'undefined') {
        if (window.playerRespawnTimer > 0) {
            camera.position.x += (Math.sin(now * 0.45) * 9 - camera.position.x) * 0.04;
            camera.position.y += (18 - camera.position.y) * 0.05;
            camera.position.z += (14 + Math.cos(now * 0.45) * 5 - camera.position.z) * 0.04;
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

    window.triggerSabotage = function() {
        if (typeof gameState === 'undefined' || gameState !== 'PLAYING' || isPlayerIncapacitated()) return;
        if (typeof myActor === 'undefined' || !myActor || !myActor.rootGroup) return;
        if (typeof sabotageNodes === 'undefined') return;
        if (activeChannelNode) return;

        const mePos = myActor.rootGroup.position;
        let nearest = null;
        let minDist = 3.2;

        sabotageNodes.forEach(n => {
            const d = Math.hypot(n.x - mePos.x, n.z - mePos.z);
            if (d < minDist) { minDist = d; nearest = n; }
        });

        if (!nearest) {
            document.getElementById('heldItemText').innerText = `⚠️ Yakınında kurcalanacak bir sabotaj panosu yok!`;
            return;
        }

        if (nearest.nodeCooldown && nearest.nodeCooldown > 0) {
            const sec = Math.ceil(nearest.nodeCooldown / 60);
            document.getElementById('heldItemText').innerText = `⏳ ${nearest.name} kilitli! (${sec} sn bekle)`;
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
            const dist = Math.hypot(activeChannelNode.x - mePos.x, activeChannelNode.z - mePos.z);

            if (dist > 3.2 || (typeof mySlipTimer !== 'undefined' && mySlipTimer > 0)) {
                barWrap.style.display = 'none';
                document.getElementById('heldItemText').innerText = `❌ Uzaklaştığın için kurcalama iptal oldu!`;
                activeChannelNode = null;
                channelTicks = 0;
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
                titleEl.innerText = isRepairing
                    ? `🔧 TAMİR EDİLİYOR: ${activeChannelNode.name} (${secLeft}s)`
                    : `⚡ SABOTE EDİLİYOR: ${activeChannelNode.name} (${secLeft}s)`;
            }
            if (fillEl) {
                fillEl.style.width = `${pct}%`;
                fillEl.style.background = isRepairing
                    ? 'linear-gradient(90deg, #52b788, #80ed99)'
                    : 'linear-gradient(90deg, #ffb703, #ff006e)';
            }

            if (channelTicks >= CHANNEL_DURATION) {
                const targetNode = activeChannelNode;
                barWrap.style.display = 'none';
                activeChannelNode = null;
                channelTicks = 0;

                if (typeof window.executeSabotageNode === 'function') {
                    window.executeSabotageNode(targetNode);
                }
                targetNode.nodeCooldown = NODE_COOLDOWN_TICKS;
                if (targetNode.banner) {
                    targetNode.banner.updateBanner(false, 20, targetNode.isBroken, "🔒 Kilitli: 20 sn");
                }
            }
        }
    }
    updateSabotageLoop();
})();