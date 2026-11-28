// ============================================================================
// MODÜL 3: 3 AŞAMALI KOMBO GÖREVLER, CEZA SİSTEMİ & MERKEZİ KAOS PUANI FORMÜLÜ
// ============================================================================

let gameState = 'LOBBY';
let currentMode = 'hybrid';
let roundRemainingSeconds = 120;
let roundInterval = null;

let myTeam = null;
let blueTeamScore = 0;
let redTeamScore = 0;
let myChaosScore = 0;

let alarmTargetType = null;
let alarmTargetBot = null;

let myThrowOutCount = 0, myHealsUsedCount = 0, mySabotageCount = 0, myKitchenAloneSeconds = 0;
let blackoutTimer = 0, floodTimer = 0, reverseCtrlTimer = 0, sabotageCooldown = 0;
let myAlerted80 = false;

// 6. AŞAMA: MERKEZİ KAOS PUANI FORMÜLÜ KATSAYILARI
const CHAOS_WEIGHTS = {
    throws: 15,
    drinks: 20,
    sabotages: 40,
    knockouts: 50,
    stagesCleared: 100,
    terraceThrows: 150,
    missionsCompleted: 300,
    terraceDeaths: -50
};
window.CHAOS_WEIGHTS = CHAOS_WEIGHTS;

function createEmptyStats() {
    return {
        throws: 0,
        drinks: 0,
        sabotages: 0,
        knockouts: 0,
        stagesCleared: 0,
        terraceThrows: 0,
        missionsCompleted: 0,
        terraceDeaths: 0,
        slips: 0
    };
}

window.createEmptyStats = createEmptyStats;
window.myStats = createEmptyStats();

// Tek merkezli Kaos Puanı hesaplayıcı (Puan 0'ın altına düşmez)
window.calculateChaosScore = function(stats) {
    if (!stats) return 0;
    const raw =
        (stats.throws || 0) * CHAOS_WEIGHTS.throws +
        (stats.drinks || 0) * CHAOS_WEIGHTS.drinks +
        (stats.sabotages || 0) * CHAOS_WEIGHTS.sabotages +
        (stats.knockouts || 0) * CHAOS_WEIGHTS.knockouts +
        (stats.stagesCleared || 0) * CHAOS_WEIGHTS.stagesCleared +
        (stats.terraceThrows || 0) * CHAOS_WEIGHTS.terraceThrows +
        (stats.missionsCompleted || 0) * CHAOS_WEIGHTS.missionsCompleted +
        (stats.terraceDeaths || 0) * CHAOS_WEIGHTS.terraceDeaths;
    return Math.max(0, raw);
};

// Canlı Kaos Puanı HUD Rozeti
function updateLiveChaosBadge() {
    let badge = document.getElementById('live-chaos-badge');
    if (!badge) {
        badge = document.createElement('div');
        badge.id = 'live-chaos-badge';
        badge.style.cssText = `
            position: fixed; top: 14px; left: 16px; z-index: 60;
            background: rgba(15, 18, 28, 0.9); border: 2px solid #ffb703;
            color: #fff; font-family: system-ui, sans-serif; font-weight: 900;
            font-size: 13.5px; padding: 7px 14px; border-radius: 12px;
            box-shadow: 0 4px 16px rgba(0,0,0,0.55); pointer-events: none; display: none;
        `;
        document.body.appendChild(badge);
    }
    badge.style.display = (gameState === 'PLAYING') ? 'block' : 'none';
    badge.innerHTML = `🔥 KAOS PUANI: <span style="color:#80ed99;">${myChaosScore}</span>`;
}

// Takım skorlarını tüm oyuncu ve botların formül puanlarından tam senkronize hesapla
window.recalculateTeamScores = function() {
    let bSum = 0, rSum = 0;
    if (myTeam === 'BLUE') bSum += myChaosScore;
    else if (myTeam === 'RED') rSum += myChaosScore;

    if (typeof npcBots !== 'undefined') {
        npcBots.forEach(b => {
            const sc = b.chaosScore || 0;
            if (b.team === 'BLUE') bSum += sc;
            else if (b.team === 'RED') rSum += sc;
        });
    }
    blueTeamScore = bSum;
    redTeamScore = rSum;
    updateTeamScoreUI();
};

// Oyuncu istatistiği ekle ve Kaos Puanını formülle güncelle
window.recordPlayerStat = function(statKey, amount = 1, reasonText = '') {
    if (!window.myStats) window.myStats = createEmptyStats();
    window.myStats[statKey] = (window.myStats[statKey] || 0) + amount;

    const prevScore = myChaosScore;
    myChaosScore = window.calculateChaosScore(window.myStats);
    window.myChaosScore = myChaosScore;
    const diff = myChaosScore - prevScore;

    window.recalculateTeamScores();
    updateLiveChaosBadge();

    if (reasonText) {
        const heldEl = document.getElementById('heldItemText');
        if (heldEl) {
            const signText = diff >= 0 ? `+${diff}` : `${diff}`;
            const icon = diff >= 0 ? '🔥' : '💀';
            heldEl.innerText = `${icon} ${signText} KAOS PUANI: ${reasonText} (Toplam: ${myChaosScore})`;
        }
    }
};

// Bot istatistiği ekle ve Kaos Puanını formülle güncelle
window.recordBotStat = function(bot, statKey, amount = 1) {
    if (!bot) return;
    if (!bot.stats) bot.stats = createEmptyStats();
    bot.stats[statKey] = (bot.stats[statKey] || 0) + amount;
    bot.chaosScore = window.calculateChaosScore(bot.stats);
    window.recalculateTeamScores();
};

// Geriye dönük uyumluluk sarmalayıcısı
window.addChaosPoints = function(points, team, reasonText) {
    if (team === 'PLAYER') {
        myChaosScore = Math.max(0, myChaosScore + points);
        window.myChaosScore = myChaosScore;
        updateLiveChaosBadge();
        if (reasonText) {
            const heldEl = document.getElementById('heldItemText');
            if (heldEl) heldEl.innerText = `🔥 ${points >= 0 ? '+' : ''}${points} KAOS PUANI: ${reasonText} (Toplam: ${myChaosScore})`;
        }
    }
    window.recalculateTeamScores();
};

// 3 AŞAMALI ZİNCİRLEME KOMBO GÖREV HAVUZU
const MISSIONS = [
    {
        id: 'combo_demolition',
        title: '💥 AĞIR YIKIM EKİBİ',
        desc: 'Eşya fırlat, sabotaj yap ve rakipleri terastan at!',
        isCombo: true,
        isSaboteur: false,
        stages: [
            { title: '1/3: Eşya Bombardımanı', desc: 'Yerden 4 eşya kap ve fırlat [E]', type: 'THROW_ITEM', target: 4, progress: 0 },
            { title: '2/3: Çifte Sabotaj', desc: '2 kez sabotaj panosu kurcala (Banyo/Mutfak/Oyun) [Q]', type: 'SABOTAGE', target: 2, progress: 0 },
            { title: '3/3: Terastan İnfaz!', desc: '2 rakibi bayıltıp Dar Terastan aşağı at!', type: 'TERRACE_THROW', target: 2, progress: 0 }
        ]
    },
    {
        id: 'combo_tea_baron',
        title: '🍵 KAÇAK ÇAY BARONU',
        desc: 'Çay iç, rakipleri bayılt ve terastan uğurla!',
        isCombo: true,
        isSaboteur: false,
        stages: [
            { title: '1/3: Çifte Demleme', desc: 'Mutfak veya Kış Bahçesinden 2 kez Çay/Kahve iç', type: 'DRINK_TEA', target: 2, progress: 0 },
            { title: '2/3: Meydan Dayağı', desc: 'Yumruk, eşya veya süper güçle 3 rakibi bayılt', type: 'KNOCKOUT', target: 3, progress: 0 },
            { title: '3/3: Terastan Uğurlama', desc: '1 rakibi Dar Terastan aşağı at!', type: 'TERRACE_THROW', target: 1, progress: 0 }
        ]
    },
    {
        id: 'combo_chaos_agent',
        title: '🕵️‍♂️ KAOS AJANI PROTOKOLÜ',
        desc: 'Sistemleri çökert, eşya yağdır ve balkondan uçur!',
        isCombo: true,
        isSaboteur: false,
        stages: [
            { title: '1/3: Sistem Çökertme', desc: '2 kez sabotaj panosunu 3 sn kurcala [Q]', type: 'SABOTAGE', target: 2, progress: 0 },
            { title: '2/3: Cephane Yağmuru', desc: '5 kez eşya fırlat [E]', type: 'THROW_ITEM', target: 5, progress: 0 },
            { title: '3/3: Balkondan Uçur!', desc: '2 baygın rakibi Dar Terastan aşağı at!', type: 'TERRACE_THROW', target: 2, progress: 0 }
        ]
    },
    {
        id: 'combo_brawler',
        title: '🥊 EVİN AĞIR ABİSİ',
        desc: 'Rakipleri indir, doping yap ve terası temizle!',
        isCombo: true,
        isSaboteur: false,
        stages: [
            { title: '1/3: Seri Nakavt', desc: '3 rakibi bayılt (Yumruk/Eşya/Süper Güç)', type: 'KNOCKOUT', target: 3, progress: 0 },
            { title: '2/3: Doping Zamanı', desc: 'Mutfak veya Kış Bahçesinden 2 kez Çay/Kahve iç', type: 'DRINK_TEA', target: 2, progress: 0 },
            { title: '3/3: Teras Temizliği', desc: '2 baygın rakibi Dar Terastan aşağı at!', type: 'TERRACE_THROW', target: 2, progress: 0 }
        ]
    }
];

const BOT_MISSION_NAMES = [
    "💥 Ağır Yıkım Ekibi",
    "🍵 Kaçak Çay Baronu",
    "🕵️‍♂️ Kaos Ajanı",
    "🥊 Evin Ağır Abisi",
    "🚀 Teras Temizlikçisi"
];

let activeMission = JSON.parse(JSON.stringify(MISSIONS[0]));
activeMission.currentStage = 0;
let alarmTimeout = null;

window.areTeammates = function(teamA, teamB) {
    if (currentMode === 'solo' || currentMode === 'ffa') return false;
    if (!teamA || !teamB || teamA === 'NONE' || teamB === 'NONE') return false;
    return teamA === teamB;
};

// 6. AŞAMA: TERASTAN ATILMA CEZASI (OYUNCU GÖREVİ 0/3 SIFIRLA + -50 KAOS PUANI)
window.resetPlayerMissionPenalty = function(attackerName) {
    if (activeMission && activeMission.stages) {
        activeMission.currentStage = 0;
        activeMission.stages.forEach(s => { s.progress = 0; });
    }
    myAlerted80 = false;

    if (alarmTargetType === 'PLAYER') {
        alarmTargetType = null;
        const banner = document.getElementById('alarm-banner');
        if (banner) banner.style.display = 'none';
    }

    const who = attackerName ? `${attackerName} seni terastan attı!` : 'Dar Terastan aşağı düştün!';
    window.recordPlayerStat('terraceDeaths', 1, `${who} Görevler 0/3 SIFIRLANDI!`);
    updateMissionUI();
};

// 6. AŞAMA: TERASTAN ATILMA CEZASI (BOT GÖREVİ 0/3 SIFIRLA + -50 KAOS PUANI)
window.resetBotMissionPenalty = function(bot) {
    if (!bot) return;
    if (bot.p5Mission && bot.p5Mission.stages) {
        bot.p5Mission.currentStage = 0;
        bot.p5Mission.stages.forEach(s => { s.progress = 0; });
        bot.p5AlarmTriggered = false;
        bot.missionTitle = `${bot.p5Mission.title} [1/3]`;
        bot.missionProgress = 0;
    }

    if (alarmTargetType === 'BOT' && alarmTargetBot === bot) {
        alarmTargetType = null;
        alarmTargetBot = null;
        const banner = document.getElementById('alarm-banner');
        if (banner) banner.style.display = 'none';
    }

    window.recordBotStat(bot, 'terraceDeaths', 1);
};

function trigger80PercentAlarm(actorName, roomName, targetType, botRef = null) {
    alarmTargetType = targetType;
    alarmTargetBot = botRef;

    const banner = document.getElementById('alarm-banner');
    if (banner) {
        banner.innerText = `🚨 KIRMIZI ALARM: ${actorName.toUpperCase()} SON AŞAMADA (2/3)! | Bölge: ${roomName} — BÜTÜN EV ONA SALDIRIYOR!`;
        banner.style.display = 'block';
    }
    if (typeof playSoundEffect === 'function') playSoundEffect('alarm');

    if (typeof npcBots !== 'undefined') {
        npcBots.forEach(b => {
            if (b !== botRef && b.knockedTimer <= 0 && (!b.respawnTimer || b.respawnTimer <= 0) && !window.areTeammates(b.team, targetType === 'PLAYER' ? myTeam : botRef?.team)) {
                b.actor.hud.redraw(b.hp, `🚨 DURDUR: ${actorName}!`, b.team);
            }
        });
    }

    if (alarmTimeout) clearTimeout(alarmTimeout);
    alarmTimeout = setTimeout(() => {
        if (banner) banner.style.display = 'none';
    }, 9000);
}

function updateTeamScoreUI() {
    const blueEl = document.getElementById('scoreBlueText');
    const redEl = document.getElementById('scoreRedText');
    if (blueEl) blueEl.innerText = `🔵 MAVİ: ${blueTeamScore}`;
    if (redEl) redEl.innerText = `${redTeamScore} :KIRMIZI 🔴`;
}

// TEK MERKEZLİ GÖREV İLERLETİCİ
window.registerComboAction = function(actionType, amount = 1) {
    if (gameState !== 'PLAYING') return;
    if (currentMode === 'team') {
        updateMissionUI();
        return;
    }
    if (!activeMission || !activeMission.stages) return;

    const stgIdx = activeMission.currentStage || 0;
    const stg = activeMission.stages[stgIdx];
    if (!stg || stg.type !== actionType) return;

    stg.progress = Math.min(stg.target, (stg.progress || 0) + amount);

    if (stg.progress >= stg.target) {
        activeMission.currentStage++;
        window.recordPlayerStat('stagesCleared', 1, `${stgIdx + 1}. Görev Aşaması Tamamlandı!`);
        if (typeof playSoundEffect === 'function') playSoundEffect('go');

        if (activeMission.currentStage === 2 && !myAlerted80) {
            myAlerted80 = true;
            const myRoom = (typeof getRoomInfoAt === 'function' && myActor?.rootGroup)
                ? (getRoomInfoAt(myActor.rootGroup.position.x, myActor.rootGroup.position.z)?.name || 'EV')
                : 'EV';
            trigger80PercentAlarm(myActor?.displayName || 'Oyuncu', myRoom, 'PLAYER', null);
        }

        if (activeMission.currentStage >= 3) {
            window.recordPlayerStat('missionsCompleted', 1, '3/3 KOMBO GÖREV TAMAMLANDI!');
            updateMissionUI();
            endRound(myActor?.displayName || 'Oyuncu', `"${activeMission.title}" 3 aşamalı zincirleme görevini %100 tamamlayarak zafere ulaştı!`);
            return;
        }
    }

    updateMissionUI();
};

function updateMissionUI() {
    if (gameState !== 'PLAYING') return;
    updateLiveChaosBadge();

    const barEl = document.getElementById('mission-bar');
    const pctEl = document.getElementById('mission-pct');
    const titleEl = document.getElementById('mission-title');
    const descEl = document.getElementById('mission-desc');

    if (currentMode === 'team') {
        const myScore = myTeam === 'BLUE' ? blueTeamScore : redTeamScore;
        const pct = Math.min(100, Math.round((myScore / 600) * 100));
        if (barEl) barEl.style.width = pct + '%';
        if (pctEl) pctEl.innerText = `Takım Kaos Puanı: ${myScore}`;
        return;
    }

    if (!activeMission || !activeMission.stages) return;

    const stgIdx = activeMission.currentStage || 0;
    if (stgIdx >= 3) {
        if (titleEl) titleEl.innerText = `🏆 ${activeMission.title} (3/3 BİTTİ!)`;
        if (descEl) descEl.innerText = `Tebrikler! Tüm aşamaları tamamladın!`;
        if (barEl) barEl.style.width = '100%';
        if (pctEl) pctEl.innerText = `3/3 TAMAMLANDI (%100)`;
        return;
    }

    const stg = activeMission.stages[stgIdx];
    const cur = stg.progress || 0;
    const totalPct = Math.min(100, Math.round(((stgIdx + (cur / stg.target)) / 3) * 100));

    if (titleEl) titleEl.innerText = `🎯 ${activeMission.title} [${stgIdx + 1}/3]`;
    if (descEl) descEl.innerHTML = `<b>${stg.title}:</b> ${stg.desc}`;
    if (barEl) barEl.style.width = `${totalPct}%`;
    if (pctEl) pctEl.innerText = `Aşama ${stgIdx + 1}/3 — İlerleme: ${cur} / ${stg.target} (%${totalPct})`;
}

// 3 SANİYELİK KURCALAMA BARI BİTİNCE ÇAĞRILAN TEK SABOTAJ/TAMİR MOTORU
window.executeSabotageNode = function(targetNode) {
    if (!targetNode) return;
    targetNode.isBroken = !targetNode.isBroken;
    const heldEl = document.getElementById('heldItemText');

    if (targetNode.id === 'valve') {
        if (targetNode.isBroken) {
            floodTimer = 25 * 60;
            if (typeof addWaterPuddle === 'function') {
                addWaterPuddle(0.0,   3.0,  2.3, "Salon Su Baskını",       false, 'water');
                addWaterPuddle(-2.0, -4.0,  1.9, "Koridor Su Baskını",     false, 'water');
                addWaterPuddle(-14.0,-11.0, 2.0, "Yatak Odası Su Baskını", false, 'water');
                addWaterPuddle(-14.5, 5.0,  1.9, "Oyun Odası Su Baskını",  false, 'water');
                addWaterPuddle(8.0,  -11.5, 1.6, "Çamaşır Odası Su Baskını", false, 'water');
            }
            if (typeof playSoundEffect === 'function') playSoundEffect('alarm');
            if (heldEl) heldEl.innerText = `🌊 BANYO VANASI PATLATILDI! Evin her yerini su bastı (25 sn)!`;
        } else {
            floodTimer = 0;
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
            if (typeof playSoundEffect === 'function') playSoundEffect('go');
            if (heldEl) heldEl.innerText = `🚰 Vana tamir edildi, evdeki tüm sular çekildi!`;
        }
    } else if (targetNode.id === 'breaker') {
        if (targetNode.isBroken) {
            blackoutTimer = 25 * 60;
            if (typeof hemiLight !== 'undefined') hemiLight.intensity = 0.04;
            if (typeof dirLight !== 'undefined') dirLight.intensity = 0.04;
            if (typeof mySpotLight !== 'undefined') mySpotLight.intensity = 0.05;
            if (typeof flashlight !== 'undefined') flashlight.intensity = 2.8;
            if (typeof playSoundEffect === 'function') playSoundEffect('alarm');
            if (heldEl) heldEl.innerText = `⚡ ŞALTER İNDİRİLDİ! Ev karanlığa gömüldü (25 sn)!`;
        } else {
            blackoutTimer = 0;
            if (typeof hemiLight !== 'undefined') hemiLight.intensity = 0.45;
            if (typeof dirLight !== 'undefined') dirLight.intensity = 0.58;
            if (typeof mySpotLight !== 'undefined') mySpotLight.intensity = 0.55;
            if (typeof flashlight !== 'undefined') flashlight.intensity = 0.0;
            if (typeof playSoundEffect === 'function') playSoundEffect('go');
            if (heldEl) heldEl.innerText = `💡 Şalter kaldırıldı, elektrikler geldi!`;
        }
    } else if (targetNode.id === 'socket') {
        if (targetNode.isBroken) {
            reverseCtrlTimer = 20 * 60;
            if (typeof healStations !== 'undefined') {
                healStations.forEach(st => { st.isSabotaged = true; if (st.banner) st.banner.updateBanner(true, 0, true); });
            }
            if (typeof playSoundEffect === 'function') playSoundEffect('alarm');
            if (heldEl) heldEl.innerText = `🔌 KOMBİ/PRİZ SABOTE EDİLDİ! Kontroller ters döndü & çaylar tuzaklandı (20 sn)!`;
        } else {
            reverseCtrlTimer = 0;
            if (typeof healStations !== 'undefined') {
                healStations.forEach(st => { st.isSabotaged = false; if (st.banner) st.banner.updateBanner(true, 0, false); });
            }
            if (typeof playSoundEffect === 'function') playSoundEffect('go');
            if (heldEl) heldEl.innerText = `🔧 Kombi/Priz tamir edildi, kontroller normale döndü!`;
        }
    }

    mySabotageCount++;
    window.recordPlayerStat('sabotages', 1, `${targetNode.name} Kurcalandı!`);
    window.registerComboAction('SABOTAGE', 1);
};

function formatMMSS(sec) {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
}

function startNewRoundFlow() {
    if (roundInterval) clearInterval(roundInterval);

    heldItem = null; carriedBot = null;
    myHp = 100; mySpeedBoostTimer = 0; mySlipTimer = 0; myHitCooldown = 0;
    myUltCooldown = 0; myShieldTimer = 0; myDashTimer = 0;
    myThrowOutCount = 0; myHealsUsedCount = 0; mySabotageCount = 0; myKitchenAloneSeconds = 0;
    myAlerted80 = false; blackoutTimer = 0; floodTimer = 0; reverseCtrlTimer = 0;
    blueTeamScore = 0; redTeamScore = 0; myChaosScore = 0; window.myChaosScore = 0;
    alarmTargetType = null; alarmTargetBot = null;
    window.myStats = createEmptyStats();

    hemiLight.intensity = 0.45; dirLight.intensity = 0.58;
    mySpotLight.intensity = 0.55; flashlight.intensity = 0.0;
    const alarmEl = document.getElementById('alarm-banner');
    if (alarmEl) alarmEl.style.display = 'none';
    const respOverlay = document.getElementById('player-respawn-overlay');
    if (respOverlay) respOverlay.style.display = 'none';

    worldItems.forEach(it => {
        it.group.position.set(it.origX, 0, it.origZ);
        it.group.rotation.set(0, 0, 0);
        it.vx = 0; it.vy = 0; it.vz = 0;
        it.isThrown = false; it.thrownBy = null; it.isBarricade = false; it._throwCounted = false;
    });

    healStations.forEach(st => {
        st.cooldownTimer = 0; st.isSabotaged = false;
        st.auraRing.material.color.setHex(0x80ed99);
        st.banner.updateBanner(true, 0);
    });

    sabotageNodes.forEach(node => {
        node.isBroken = false;
        node.nodeCooldown = 0;
        node.arrow.visible = false;
        node.banner.updateBanner(true, 0, false, "Yaklaş & Kurcala [Q] (3 sn)");
    });

    rebuildActorsForSelectedCharacter();
    if (myActor?.rootGroup) myActor.rootGroup.visible = true;
    syncActionButtonsUI();
    updateSuperButtonUI();

    currentMode = document.getElementById('lobbyModeSelect')?.value || 'hybrid';
    roundRemainingSeconds = parseInt(document.getElementById('lobbyTimeSelect')?.value, 10) || 120;
    document.getElementById('timeDisplay').innerText = formatMMSS(roundRemainingSeconds);

    const cdOverlay = document.getElementById('countdown-overlay');

    if (currentMode === 'team') {
        const allParticipants = ['PLAYER', ...npcBots];
        for (let i = allParticipants.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [allParticipants[i], allParticipants[j]] = [allParticipants[j], allParticipants[i]];
        }
        const half = Math.ceil(allParticipants.length / 2);
        const blueNames = [], redNames = [];

        allParticipants.forEach((p, idx) => {
            const t = idx < half ? 'BLUE' : 'RED';
            if (p === 'PLAYER') {
                myTeam = t;
                myActor.ringMesh.material.color.setHex(t === 'BLUE' ? 0x00d2ff : 0xff2a36);
                myActor.hud.redraw(100, "", t);
                if (t === 'BLUE') blueNames.push(`${myActor.displayName} (Sen)`);
                else redNames.push(`${myActor.displayName} (Sen)`);
            } else {
                p.team = t;
                p.stats = createEmptyStats();
                p.chaosScore = 0;
                p.respawnTimer = 0;
                if (p.actor?.rootGroup) p.actor.rootGroup.visible = true;
                p.missionTitle = t === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım';
                p.actor.ringMesh.material.color.setHex(t === 'BLUE' ? 0x00d2ff : 0xff2a36);
                p.actor.hud.redraw(100, "", t);
                if (t === 'BLUE') blueNames.push(p.name);
                else redNames.push(p.name);
            }
        });

        document.getElementById('team-score-box').style.display = 'flex';
        updateTeamScoreUI();

        document.getElementById('mission-header-label').innerText = "⚔️ TAKIM SAVAŞI HEDEFİN";
        document.getElementById('mission-title').innerText = myTeam === 'BLUE' ? "🔵 MAVİ TAKIMDASIN!" : "🔴 KIRMIZI TAKIMDASIN!";
        document.getElementById('mission-desc').innerText = `Dost ateşi kapalı! Rakipleri bayılt, sabotaj yap, terastan at ve en yüksek Kaos Puanını topla!`;
        document.getElementById('sabotage-btn').style.display = 'block';
        document.getElementById('mission-card').style.borderColor = myTeam === 'BLUE' ? '#00d2ff' : '#ff5a5f';

        document.getElementById('brief-role-tag').innerText = "⚔️ TAKIM SAVAŞI BAŞLIYOR!";
        document.getElementById('brief-role-tag').style.background = myTeam === 'BLUE' ? '#00d2ff' : '#ff5a5f';
        document.getElementById('brief-role-tag').style.color = '#fff';
        document.getElementById('brief-title').innerText = myTeam === 'BLUE' ? "🔵 SEN MAVİ TAKIMSIN!" : "🔴 SEN KIRMIZI TAKIMSIN!";
        document.getElementById('brief-desc').innerHTML = `<b>🔵 Mavi Takım:</b> ${blueNames.join(', ')}<br><b>🔴 Kırmızı Takım:</b> ${redNames.join(', ')}`;
    } else {
        myTeam = null;
        myActor.ringMesh.material.color.setHex(0xffb800);
        myActor.hud.redraw(100);
        document.getElementById('team-score-box').style.display = 'none';

        const picked = MISSIONS[Math.floor(Math.random() * MISSIONS.length)];
        activeMission = JSON.parse(JSON.stringify(picked));
        activeMission.currentStage = 0;
        window.activeMission = activeMission;

        npcBots.forEach((b, i) => {
            b.team = null;
            b.stats = createEmptyStats();
            b.chaosScore = 0;
            b.respawnTimer = 0;
            if (b.actor?.rootGroup) b.actor.rootGroup.visible = true;
            b.missionTitle = BOT_MISSION_NAMES[i % BOT_MISSION_NAMES.length];
            b.missionProgress = 0;
            b.alerted80 = true;
        });

        document.getElementById('mission-header-label').innerText = "🎯 3 AŞAMALI KOMBO GÖREVİN";
        document.getElementById('mission-title').innerText = `${activeMission.title} [1/3]`;
        document.getElementById('mission-desc').innerHTML = `<b>${activeMission.stages[0].title}:</b> ${activeMission.stages[0].desc}`;
        document.getElementById('sabotage-btn').style.display = 'block';
        document.getElementById('sabotage-btn').innerText = '⚡ PANO KURCALA / TAMİR ET [Q]';
        document.getElementById('mission-card').style.borderColor = '#ffb800';

        document.getElementById('brief-role-tag').innerText = "🎯 3 AŞAMALI ZİNCİRLEME KOMBO GÖREV";
        document.getElementById('brief-role-tag').style.background = '#ffb703';
        document.getElementById('brief-role-tag').style.color = '#111';
        document.getElementById('brief-title').innerText = activeMission.title;
        document.getElementById('brief-desc').innerHTML =
            `Sırasıyla 3 aşamayı tamamla (Terastan düşersen 10 sn ceza & 0/3 sıfırlama!):<br>` +
            `<b>1)</b> ${activeMission.stages[0].desc}<br>` +
            `<b>2)</b> ${activeMission.stages[1].desc}<br>` +
            `<b>3)</b> ${activeMission.stages[2].desc}`;
    }

    document.getElementById('lobby-overlay').style.display = 'none';
    document.getElementById('gameover-overlay').style.display = 'none';
    document.getElementById('hud-top-center').style.display = 'none';
    document.getElementById('mission-card').style.display = 'none';
    document.getElementById('joystick-zone').style.display = 'none';
    document.getElementById('action-buttons').style.display = 'none';
    updateLiveChaosBadge();

    let count = 10;
    const cdNumEl = document.getElementById('countdown-number');
    cdNumEl.innerText = count;
    cdOverlay.style.display = 'flex';
    gameState = 'COUNTDOWN';
    playSoundEffect('beep');

    roundInterval = setInterval(() => {
        count--;
        if (count > 0) {
            cdNumEl.innerText = count;
            playSoundEffect('beep');
        } else {
            clearInterval(roundInterval);
            playSoundEffect('go');
            cdOverlay.style.display = 'none';
            beginActiveGameplay();
        }
    }, 1000);
}

function beginActiveGameplay() {
    gameState = 'PLAYING';
    document.getElementById('hud-top-center').style.display = 'flex';
    document.getElementById('heldItemText').style.display = 'block';
    document.getElementById('mission-card').style.display = 'block';
    document.getElementById('joystick-zone').style.display = 'flex';
    document.getElementById('action-buttons').style.display = 'block';
    updateMissionUI();

    roundInterval = setInterval(() => {
        if (gameState !== 'PLAYING') return;
        roundRemainingSeconds--;
        document.getElementById('timeDisplay').innerText = formatMMSS(Math.max(0, roundRemainingSeconds));

        if (roundRemainingSeconds <= 0) {
            window.recalculateTeamScores();
            if (currentMode === 'team') {
                const winTeam = blueTeamScore > redTeamScore ? '🔵 MAVİ TAKIM' : (redTeamScore > blueTeamScore ? '🔴 KIRMIZI TAKIM' : '🤝 BERABERE');
                endRound(winTeam, `Süre doldu! Kaos Puanı -> 🔵 Mavi: ${blueTeamScore} | 🔴 Kırmızı: ${redTeamScore}`);
            } else {
                let bestName = myActor.displayName, bestScore = myChaosScore;
                npcBots.forEach(b => {
                    if ((b.chaosScore || 0) > bestScore) {
                        bestScore = b.chaosScore || 0;
                        bestName = b.name;
                    }
                });
                endRound(bestName, `Süre doldu! ${bestScore} Kaos Puanı ile rauntu zirvede tamamladı!`);
            }
        }
    }, 1000);
}

function endRound(winnerName, reasonText) {
    if (gameState === 'GAMEOVER') return;
    gameState = 'GAMEOVER';
    if (roundInterval) clearInterval(roundInterval);
    updateLiveChaosBadge();

    const alarmEl = document.getElementById('alarm-banner');
    if (alarmEl) alarmEl.style.display = 'none';
    const respOverlay = document.getElementById('player-respawn-overlay');
    if (respOverlay) respOverlay.style.display = 'none';

    document.getElementById('winner-title').innerText = `🏆 KAZANAN: ${winnerName.toUpperCase()}!`;
    document.getElementById('winner-reason').innerHTML =
        `${reasonText}<br><br>` +
        `<span style="font-size:13px; color:#ffb703;">🥊 Bayıltma: <b>${window.myStats.knockouts}</b> | 🚀 Teras: <b>${window.myStats.terraceThrows}</b> | ⚡ Sabotaj: <b>${window.myStats.sabotages}</b> | 🍵 Çay: <b>${window.myStats.drinks}</b> | 💀 Düşme: <b>${window.myStats.terraceDeaths}</b></span>`;

    const tbody = document.getElementById('mvp-tbody');
    if (tbody) {
        tbody.innerHTML = '';
        const myStageText = currentMode === 'team'
            ? (myTeam === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım')
            : `${activeMission.title} (${Math.min(3, activeMission.currentStage || 0)}/3)`;

        const rows = [
            {
                name: `⭐ ${myActor.displayName} (Sen)`,
                mission: myStageText,
                pct: `🔥 ${myChaosScore} Puan`,
                sortVal: myChaosScore + (activeMission?.currentStage >= 3 ? 10000 : 0),
                status: `🚀 ${window.myStats.terraceThrows} / 💀 ${window.myStats.terraceDeaths}`
            }
        ];

        npcBots.forEach(b => {
            const bStats = b.stats || createEmptyStats();
            const bWinBonus = (b.p5Mission?.currentStage >= 3) ? 10000 : 0;
            rows.push({
                name: b.name,
                mission: currentMode === 'team' ? (b.team === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım') : b.missionTitle,
                pct: `🔥 ${b.chaosScore || 0} Puan`,
                sortVal: (b.chaosScore || 0) + bWinBonus,
                status: `🚀 ${bStats.terraceThrows} / 💀 ${bStats.terraceDeaths}`
            });
        });

        rows.sort((a, b) => b.sortVal - a.sortVal);
        rows.forEach((r, idx) => {
            const medal = idx === 0 ? '🥇 ' : (idx === 1 ? '🥈 ' : (idx === 2 ? '🥉 ' : ''));
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="font-weight:bold; color:#fff;">${medal}${r.name}</td>
                <td style="color:#cbd5e0;">${r.mission}</td>
                <td style="color:#80ed99; font-weight:bold;">${r.pct}</td>
                <td style="color:#ffb703;">${r.status}</td>
            `;
            tbody.appendChild(tr);
        });
    }

    const goOverlay = document.getElementById('gameover-overlay');
    if (goOverlay) {
        goOverlay.style.setProperty('display', 'flex', 'important');
        goOverlay.style.zIndex = '9999';
    }
}