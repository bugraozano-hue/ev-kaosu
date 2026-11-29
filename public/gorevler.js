// ============================================================================
// MODÜL 3: ÇOK OYUNCULU GÖREVLER, CEZALAR, KAOS PUANI & UNVAN KARTLARI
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

function emitNet(eventName, payload) {
    if (window.socket && typeof window.socket.emit === 'function') {
        window.socket.emit(eventName, payload);
    }
}

// MERKEZİ KAOS PUANI FORMÜLÜ
const CHAOS_RULES = {
    THROW_ITEM: 15,
    DRINK_TEA: 20,
    SABOTAGE: 40,
    KNOCKOUT: 50,
    STAGE_CLEAR: 100,
    TERRACE_THROW: 150,
    MISSION_COMPLETE: 300,
    PENALTY_THROWN_OUT: -50
};
window.CHAOS_RULES = CHAOS_RULES;

window.myStats = { throws: 0, sabotages: 0, drinks: 0, knockouts: 0, terraceThrows: 0, timesThrownOut: 0, slips: 0 };

// 3 AŞAMALI ZİNCİRLEME KOMBO GÖREV HAVUZU
const MISSIONS = [
    {
        id: 'combo_demolition',
        title: '💥 AĞIR YIKIM EKİBİ',
        desc: 'Eşya fırlat, sabotaj yap ve rakipleri terastan at!',
        isCombo: true,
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

function updateLiveChaosHUD() {
    let pill = document.getElementById('live-chaos-pill');
    const hudTop = document.getElementById('hud-top-center');
    if (!pill && hudTop) {
        pill = document.createElement('div');
        pill.id = 'live-chaos-pill';
        pill.style.cssText = `
            background: rgba(255, 183, 3, 0.18); border: 1.5px solid #ffb703;
            color: #ffb703; font-weight: 900; font-size: 13px; padding: 4px 12px;
            border-radius: 20px; margin-left: 8px; white-space: nowrap;
        `;
        hudTop.appendChild(pill);
    }
    if (pill) {
        pill.innerText = window.isSpectatorMode ? `👁️ İZLEYİCİ` : `🔥 KAOS: ${myChaosScore}`;
    }
}

function updateTeamScoreUI() {
    const blueEl = document.getElementById('scoreBlueText');
    const redEl = document.getElementById('scoreRedText');
    if (blueEl) blueEl.innerText = `🔵 MAVİ: ${blueTeamScore}`;
    if (redEl) redEl.innerText = `${redTeamScore} :KIRMIZI 🔴`;
}

// Takım skorlarını tüm gerçek oyuncular + botlardan anlık hesapla
function recalcTeamScores() {
    if (currentMode !== 'team') return;
    let bSum = 0, rSum = 0;

    if (!window.isSpectatorMode) {
        if (myTeam === 'BLUE') bSum += myChaosScore;
        else if (myTeam === 'RED') rSum += myChaosScore;
    }
    if (typeof remotePlayers !== 'undefined') {
        Object.values(remotePlayers).forEach(rp => {
            if (rp.team === 'BLUE') bSum += (rp.chaosScore || 0);
            else if (rp.team === 'RED') rSum += (rp.chaosScore || 0);
        });
    }
    if (typeof npcBots !== 'undefined') {
        npcBots.forEach(b => {
            if (b.team === 'BLUE') bSum += (b.chaosScore || 0);
            else if (b.team === 'RED') rSum += (b.chaosScore || 0);
        });
    }

    blueTeamScore = bSum;
    redTeamScore = rSum;
    updateTeamScoreUI();
}
window.recalcTeamScores = recalcTeamScores;

window.areTeammates = function (teamA, teamB) {
    if (currentMode !== 'team') return false;
    if (!teamA || !teamB || teamA === 'NONE' || teamB === 'NONE') return false;
    return teamA === teamB;
};

window.addChaosPoints = function (points, team, reasonText) {
    if (team === 'PLAYER') {
        myChaosScore = Math.max(0, myChaosScore + points);
        window.myChaosScore = myChaosScore;
    }
    if (currentMode === 'team') {
        recalcTeamScores();
    } else {
        updateTeamScoreUI();
    }
    updateLiveChaosHUD();

    if (reasonText && team === 'PLAYER') {
        const heldEl = document.getElementById('heldItemText');
        if (heldEl) {
            const sign = points >= 0 ? `+${points}` : `${points}`;
            const icon = points >= 0 ? '🔥' : '⚠️';
            heldEl.innerText = `${icon} ${sign} KAOS PUANI: ${reasonText} (Toplam: ${myChaosScore})`;
        }
    }
};

window.resetPlayerMissionToZero = function (attackerName) {
    window.myStats.timesThrownOut = (window.myStats.timesThrownOut || 0) + 1;
    window.addChaosPoints(CHAOS_RULES.PENALTY_THROWN_OUT, 'PLAYER', `Terastan Atılma Cezası (${attackerName || 'Rakip'})`);

    if (currentMode !== 'team' && activeMission && activeMission.stages) {
        activeMission.currentStage = 0;
        activeMission.stages.forEach(s => { s.progress = 0; });
    }

    myAlerted80 = false;
    if (alarmTargetType === 'PLAYER') {
        alarmTargetType = null;
        const banner = document.getElementById('alarm-banner');
        if (banner) banner.style.display = 'none';
    }
    updateMissionUI();
};

function trigger80PercentAlarm(actorName, roomName, targetType, botRef = null, isFromNetwork = false) {
    alarmTargetType = targetType;
    alarmTargetBot = botRef;

    const banner = document.getElementById('alarm-banner');
    if (banner) {
        banner.innerText = `🚨 KIRMIZI ALARM: ${String(actorName).toUpperCase()} SON AŞAMADA (2/3)! | Bölge: ${roomName} — BÜTÜN EV ONA SALDIRIYOR!`;
        banner.style.display = 'block';
    }
    if (typeof playSoundEffect === 'function') playSoundEffect('alarm');

    if (!isFromNetwork) {
        emitNet('kirmiziAlarm', { actorName, roomName, targetType });
    }

    if (typeof npcBots !== 'undefined') {
        npcBots.forEach(b => {
            if (b !== botRef && b.knockedTimer <= 0 && !b.respawnTimer && !window.areTeammates(b.team, targetType === 'PLAYER' ? myTeam : botRef?.team)) {
                b.actor.hud.redraw(b.hp, `🚨 DURDUR: ${actorName}!`, b.team);
            }
        });
    }

    if (alarmTimeout) clearTimeout(alarmTimeout);
    alarmTimeout = setTimeout(() => {
        if (banner) banner.style.display = 'none';
    }, 9000);
}
window.trigger80PercentAlarm = trigger80PercentAlarm;

window.registerComboAction = function (actionType, amount = 1) {
    if (gameState !== 'PLAYING' || window.isSpectatorMode) return;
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
        window.addChaosPoints(CHAOS_RULES.STAGE_CLEAR, 'PLAYER', `${stgIdx + 1}. Görev Aşaması Tamamlandı!`);
        if (typeof playSoundEffect === 'function') playSoundEffect('go');

        if (activeMission.currentStage === 2 && !myAlerted80) {
            myAlerted80 = true;
            const myRoom = (typeof getRoomInfoAt === 'function' && myActor?.rootGroup)
                ? (getRoomInfoAt(myActor.rootGroup.position.x, myActor.rootGroup.position.z)?.name || 'EV')
                : 'EV';
            trigger80PercentAlarm(myActor?.displayName || 'Oyuncu', myRoom, 'PLAYER', null, false);
        }

        if (activeMission.currentStage >= 3) {
            window.addChaosPoints(CHAOS_RULES.MISSION_COMPLETE, 'PLAYER', '3/3 KOMBO GÖREV TAMAMLANDI!');
            updateMissionUI();
            const wName = myActor?.displayName || 'Oyuncu';
            const rText = `"${activeMission.title}" 3 aşamalı zincirleme görevini %100 tamamlayarak zafere ulaştı!`;
            emitNet('macBitti', { winnerName: wName, reasonText: rText });
            endRound(wName, rText);
            return;
        }
    }

    updateMissionUI();
};

function updateMissionUI() {
    if (gameState !== 'PLAYING') return;
    updateLiveChaosHUD();

    const barEl = document.getElementById('mission-bar');
    const pctEl = document.getElementById('mission-pct');
    const titleEl = document.getElementById('mission-title');
    const descEl = document.getElementById('mission-desc');

    if (window.isSpectatorMode) {
        if (titleEl) titleEl.innerText = '👁️ İZLEYİCİ MODU';
        if (descEl) descEl.innerText = 'Maç devam ediyor; tur bittiğinde otomatik lobiye katılacaksın.';
        if (barEl) barEl.style.width = '100%';
        if (pctEl) pctEl.innerText = 'Canlı İzleniyor';
        return;
    }

    if (currentMode === 'team') {
        recalcTeamScores();
        const myScore = myTeam === 'BLUE' ? blueTeamScore : redTeamScore;
        const pct = Math.min(100, Math.round((myScore / 500) * 100));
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

// HEM YEREL HEM AĞDAN GELEN SABOTAJ / TAMİR DURUMUNU UYGULAR
window.applySabotageState = function (targetNode, nextBroken, actorName = 'Oyuncu', isPlayerAction = false) {
    if (!targetNode) return;
    targetNode.isBroken = Boolean(nextBroken);
    targetNode.nodeCooldown = 20 * 60;
    if (targetNode.banner) {
        targetNode.banner.updateBanner(false, 20, targetNode.isBroken, "🔒 Kilitli: 20 sn");
    }

    const heldEl = document.getElementById('heldItemText');
    const who = actorName ? `${actorName} ` : '';

    if (targetNode.id === 'valve') {
        if (targetNode.isBroken) {
            floodTimer = 25 * 60;
            if (typeof addWaterPuddle === 'function') {
                addWaterPuddle(0.0, 3.0, 2.3, "Salon Su Baskını", false, 'water');
                addWaterPuddle(-2.0, -4.0, 1.9, "Koridor Su Baskını", false, 'water');
                addWaterPuddle(-14.0, -11.0, 2.0, "Yatak Odası Su Baskını", false, 'water');
                addWaterPuddle(-14.5, 5.0, 1.9, "Oyun Odası Su Baskını", false, 'water');
                addWaterPuddle(8.0, -11.5, 1.6, "Çamaşır Odası Su Baskını", false, 'water');
            }
            if (typeof playSoundEffect === 'function') playSoundEffect('alarm');
            if (heldEl) heldEl.innerText = `🌊 ${who}BANYO VANASINI PATLATTI! Evin her yerini su bastı (25 sn)!`;
        } else {
            floodTimer = 0;
            if (typeof clearAllWaterPuddles === 'function') clearAllWaterPuddles();
            if (typeof playSoundEffect === 'function') playSoundEffect('go');
            if (heldEl) heldEl.innerText = `🚰 ${who}vanayı tamir etti, evdeki sular çekildi!`;
        }
    } else if (targetNode.id === 'breaker') {
        if (targetNode.isBroken) {
            blackoutTimer = 25 * 60;
            if (typeof hemiLight !== 'undefined') hemiLight.intensity = 0.04;
            if (typeof dirLight !== 'undefined') dirLight.intensity = 0.04;
            if (typeof mySpotLight !== 'undefined') mySpotLight.intensity = 0.05;
            if (typeof flashlight !== 'undefined') flashlight.intensity = 2.8;
            if (typeof playSoundEffect === 'function') playSoundEffect('alarm');
            if (heldEl) heldEl.innerText = `⚡ ${who}ŞALTERİ İNDİRDİ! Ev karanlığa gömüldü (25 sn)!`;
        } else {
            blackoutTimer = 0;
            if (typeof hemiLight !== 'undefined') hemiLight.intensity = 0.54;
            if (typeof dirLight !== 'undefined') dirLight.intensity = 0.68;
            if (typeof mySpotLight !== 'undefined') mySpotLight.intensity = 0.58;
            if (typeof flashlight !== 'undefined') flashlight.intensity = 0.0;
            if (typeof playSoundEffect === 'function') playSoundEffect('go');
            if (heldEl) heldEl.innerText = `💡 ${who}şalteri kaldırdı, elektrikler geldi!`;
        }
    } else if (targetNode.id === 'socket') {
        if (targetNode.isBroken) {
            reverseCtrlTimer = 20 * 60;
            if (typeof healStations !== 'undefined') {
                healStations.forEach(st => { st.isSabotaged = true; if (st.banner) st.banner.updateBanner(true, 0, true); });
            }
            if (typeof playSoundEffect === 'function') playSoundEffect('alarm');
            if (heldEl) heldEl.innerText = `🔌 ${who}KOMBİ/PRİZİ BOZDU! Kontroller ters döndü (20 sn)!`;
        } else {
            reverseCtrlTimer = 0;
            if (typeof healStations !== 'undefined') {
                healStations.forEach(st => { st.isSabotaged = false; if (st.banner) st.banner.updateBanner(true, 0, false); });
            }
            if (typeof playSoundEffect === 'function') playSoundEffect('go');
            if (heldEl) heldEl.innerText = `🔧 ${who}kombi/prizi tamir etti, kontroller düzeldi!`;
        }
    }

    if (isPlayerAction) {
        mySabotageCount++;
        window.myStats.sabotages++;
        window.addChaosPoints(CHAOS_RULES.SABOTAGE, 'PLAYER', `${targetNode.name} Kurcalandı!`);
        window.registerComboAction('SABOTAGE', 1);
    }
};

window.executeSabotageNode = function (targetNode) {
    if (!targetNode) return;
    const nextBroken = !targetNode.isBroken;
    const myName = myActor?.displayName || 'Oyuncu';
    window.applySabotageState(targetNode, nextBroken, myName, true);
    emitNet('sabotajYapildi', { nodeId: targetNode.id, isBroken: nextBroken, actorName: myName });
};

function formatMMSS(sec) {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
}

function startNewRoundFlow(macVerisi = null) {
    if (roundInterval) clearInterval(roundInterval);
    const activeMatch = macVerisi || window.aktifMacVerisi || null;

    const p7Modal = document.getElementById('p7-gameover-modal');
    if (p7Modal) p7Modal.remove();

    heldItem = null; carriedBot = null;
    if (typeof carriedRemotePlayer !== 'undefined') carriedRemotePlayer = null;
    myHp = 100; mySpeedBoostTimer = 0; mySlipTimer = 0; myHitCooldown = 0;
    myUltCooldown = 0; myShieldTimer = 0; myDashTimer = 0;
    myThrowOutCount = 0; myHealsUsedCount = 0; mySabotageCount = 0; myKitchenAloneSeconds = 0;
    myAlerted80 = false; blackoutTimer = 0; floodTimer = 0; reverseCtrlTimer = 0;
    blueTeamScore = 0; redTeamScore = 0; myChaosScore = 0; window.myChaosScore = 0;
    alarmTargetType = null; alarmTargetBot = null;

    window.myKnockedTimer = 0;
    window.playerRespawnTimer = 0;
    window.playerCarriedByBot = null;
    window.playerCarriedByRemoteId = null;
    window.playerIsThrown = false;
    window.playerThrowFrames = 0;
    window.playerThrownByBot = null;
    window.playerThrownByRemoteId = null;
    const respOverlay = document.getElementById('player-respawn-overlay');
    if (respOverlay) respOverlay.style.display = 'none';

    window.myStats = { throws: 0, sabotages: 0, drinks: 0, knockouts: 0, terraceThrows: 0, timesThrownOut: 0, slips: 0 };

    if (typeof clearAllWaterPuddles === 'function') clearAllWaterPuddles();
    hemiLight.intensity = 0.54; dirLight.intensity = 0.68;
    mySpotLight.intensity = 0.58; flashlight.intensity = 0.0;
    const alarmEl = document.getElementById('alarm-banner');
    if (alarmEl) alarmEl.style.display = 'none';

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

    rebuildActorsForSelectedCharacter(activeMatch);
    if (myActor?.rootGroup) myActor.rootGroup.visible = !window.isSpectatorMode;
    syncActionButtonsUI();
    updateSuperButtonUI();
    updateLiveChaosHUD();

    currentMode = activeMatch?.ayarlar?.oyunModu || document.getElementById('lobbyModeSelect')?.value || 'hybrid';
    roundRemainingSeconds = parseInt(activeMatch?.ayarlar?.sure || document.getElementById('lobbyTimeSelect')?.value, 10) || 120;
    document.getElementById('timeDisplay').innerText = formatMMSS(roundRemainingSeconds);

    const cdOverlay = document.getElementById('countdown-overlay');

    if (currentMode === 'team') {
        const mySockId = window.socket ? window.socket.id : null;
        const myServerData = (activeMatch?.oyuncular && mySockId) ? activeMatch.oyuncular[mySockId] : null;
        const blueNames = [], redNames = [];

        if (activeMatch && myServerData && myServerData.takim) {
            myTeam = myServerData.takim;
            myActor.ringMesh.material.color.setHex(myTeam === 'BLUE' ? 0x00d2ff : 0xff2a36);
            myActor.hud.redraw(100, "", myTeam);
            if (!window.isSpectatorMode) {
                (myTeam === 'BLUE' ? blueNames : redNames).push(`${myActor.displayName} (Sen)`);
            }
            Object.values(remotePlayers || {}).forEach(rp => {
                (rp.team === 'BLUE' ? blueNames : redNames).push(rp.name);
            });
            npcBots.forEach(p => {
                const t = p.team || 'RED';
                p.team = t; p.chaosScore = 0; p.respawnTimer = 0;
                p.actor.rootGroup.visible = true;
                p.missionTitle = t === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım';
                p.actor.ringMesh.material.color.setHex(t === 'BLUE' ? 0x00d2ff : 0xff2a36);
                p.actor.hud.redraw(100, "", t);
                (t === 'BLUE' ? blueNames : redNames).push(`${p.name} 🤖`);
            });
        } else {
            const allParticipants = ['PLAYER', ...npcBots];
            for (let i = allParticipants.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [allParticipants[i], allParticipants[j]] = [allParticipants[j], allParticipants[i]];
            }
            const half = Math.ceil(allParticipants.length / 2);
            allParticipants.forEach((p, idx) => {
                const t = idx < half ? 'BLUE' : 'RED';
                if (p === 'PLAYER') {
                    myTeam = t;
                    myActor.ringMesh.material.color.setHex(t === 'BLUE' ? 0x00d2ff : 0xff2a36);
                    myActor.hud.redraw(100, "", t);
                    (t === 'BLUE' ? blueNames : redNames).push(`${myActor.displayName} (Sen)`);
                } else {
                    p.team = t; p.chaosScore = 0; p.respawnTimer = 0;
                    p.actor.rootGroup.visible = true;
                    p.missionTitle = t === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım';
                    p.actor.ringMesh.material.color.setHex(t === 'BLUE' ? 0x00d2ff : 0xff2a36);
                    p.actor.hud.redraw(100, "", t);
                    (t === 'BLUE' ? blueNames : redNames).push(`${p.name} 🤖`);
                }
            });
        }

        document.getElementById('team-score-box').style.display = 'flex';
        updateTeamScoreUI();

        document.getElementById('mission-header-label').innerText = "⚔️ TAKIM SAVAŞI HEDEFİN";
        document.getElementById('mission-title').innerText = myTeam === 'BLUE' ? "🔵 MAVİ TAKIMDASIN!" : "🔴 KIRMIZI TAKIMDASIN!";
        document.getElementById('mission-desc').innerText = `Dost ateşi kapalı! Rakipleri bayılt (+50), sabotaj yap (+40), terastan at (+150)!`;
        document.getElementById('sabotage-btn').style.display = 'block';
        document.getElementById('mission-card').style.borderColor = myTeam === 'BLUE' ? '#00d2ff' : '#ff5a5f';

        document.getElementById('brief-role-tag').innerText = "⚔️ TAKIM SAVAŞI BAŞLIYOR!";
        document.getElementById('brief-role-tag').style.background = myTeam === 'BLUE' ? '#00d2ff' : '#ff5a5f';
        document.getElementById('brief-role-tag').style.color = '#fff';
        document.getElementById('brief-title').innerText = myTeam === 'BLUE' ? "🔵 SEN MAVİ TAKIMSIN!" : "🔴 SEN KIRMIZI TAKIMSIN!";
        document.getElementById('brief-desc').innerHTML = `<b>🔵 Mavi:</b> ${blueNames.join(', ') || '-'}<br><b>🔴 Kırmızı:</b> ${redNames.join(', ') || '-'}`;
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
            b.team = null; b.chaosScore = 0; b.respawnTimer = 0;
            b.actor.rootGroup.visible = true;
            b.missionTitle = BOT_MISSION_NAMES[i % BOT_MISSION_NAMES.length];
            b.missionProgress = 0; b.alerted80 = true;
        });

        document.getElementById('mission-header-label').innerText = "🎯 3 AŞAMALI KOMBO GÖREVİN";
        document.getElementById('mission-title').innerText = `${activeMission.title} [1/3]`;
        document.getElementById('mission-desc').innerHTML = `<b>${activeMission.stages[0].title}:</b> ${activeMission.stages[0].desc}`;
        document.getElementById('sabotage-btn').style.display = 'block';
        document.getElementById('sabotage-btn').innerText = '⚡ PANO KURCALA / TAMİR ET [Q]';
        document.getElementById('mission-card').style.borderColor = '#ffb800';

        const realCount = 1 + Object.keys(remotePlayers || {}).length;
        const botCount = npcBots.length;

        document.getElementById('brief-role-tag').innerText = `🎯 3 AŞAMALI KOMBO GÖREV | 👤 ${realCount} Oyuncu  🤖 ${botCount} Bot`;
        document.getElementById('brief-role-tag').style.background = '#ffb703';
        document.getElementById('brief-role-tag').style.color = '#111';
        document.getElementById('brief-title').innerText = activeMission.title;
        document.getElementById('brief-desc').innerHTML =
            `Sırasıyla 3 aşamayı tamamla:<br>` +
            `<b>1)</b> ${activeMission.stages[0].desc}<br>` +
            `<b>2)</b> ${activeMission.stages[1].desc}<br>` +
            `<b>3)</b> ${activeMission.stages[2].desc}<br>` +
            `<span style="color:#ff5a5f;font-size:12px;">⚠️ Dikkat: Terastan atılırsan 10 sn ceza alır ve görevin 0/3 sıfırlanır!</span>`;
    }

    document.getElementById('lobby-overlay').style.display = 'none';
    document.getElementById('gameover-overlay').style.display = 'none';
    document.getElementById('hud-top-center').style.display = 'none';
    document.getElementById('mission-card').style.display = 'none';
    document.getElementById('joystick-zone').style.display = 'none';
    document.getElementById('action-buttons').style.display = 'none';

    if (window.isSpectatorMode) {
        cdOverlay.style.display = 'none';
        beginActiveGameplay();
        return;
    }

    let count = 6;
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
    document.getElementById('joystick-zone').style.display = window.isSpectatorMode ? 'none' : 'flex';
    document.getElementById('action-buttons').style.display = window.isSpectatorMode ? 'none' : 'block';
    updateMissionUI();

    roundInterval = setInterval(() => {
        if (gameState !== 'PLAYING') return;
        roundRemainingSeconds--;
        document.getElementById('timeDisplay').innerText = formatMMSS(Math.max(0, roundRemainingSeconds));
        if (currentMode === 'team') recalcTeamScores();

        if (roundRemainingSeconds <= 0) {
            if (window.aktifMacVerisi && window.benHostMuyum === false) return;

            let winnerName = '';
            let reasonText = '';

            if (currentMode === 'team') {
                recalcTeamScores();
                winnerName = blueTeamScore > redTeamScore ? '🔵 MAVİ TAKIM' : (redTeamScore > blueTeamScore ? '🔴 KIRMIZI TAKIM' : '🤝 BERABERE');
                reasonText = `Süre doldu! Kaos Puanı -> 🔵 Mavi: ${blueTeamScore} | 🔴 Kırmızı: ${redTeamScore}`;
            } else {
                let bestName = myActor.displayName, bestScore = window.isSpectatorMode ? -1 : myChaosScore;
                Object.values(remotePlayers || {}).forEach(rp => {
                    if ((rp.chaosScore || 0) > bestScore) { bestScore = rp.chaosScore || 0; bestName = rp.name; }
                });
                npcBots.forEach(b => {
                    if ((b.chaosScore || 0) > bestScore) { bestScore = b.chaosScore || 0; bestName = b.name; }
                });
                winnerName = bestName;
                reasonText = `Süre doldu! ${Math.max(0, bestScore)} Kaos Puanı ile rauntu zirvede tamamladı!`;
            }

            emitNet('macBitti', { winnerName, reasonText });
            endRound(winnerName, reasonText);
        }
    }, 1000);
}

// ============================================================================
// OYUN SONU MVP SKOR TABLOSU VE EĞLENCELİ UNVAN KARTLARI
// ============================================================================

function getPersonalTitleBadge(p) {
    const s = p.stats || {};
    if (p.completedMission) return { text: '🏆 Görev Şampiyonu', color: '#80ed99' };
    if (s.terraceThrows >= 2) return { text: '🚀 Balkon Celladı', color: '#ff5a5f' };
    if (s.knockouts >= 3) return { text: '🥊 Ağır Sıklet', color: '#ff9f1c' };
    if (s.sabotages >= 2) return { text: '⚡ Sabotaj Baronu', color: '#a855f7' };
    if (s.drinks >= 3) return { text: '🍵 Kaçak Çay Tiryakisi', color: '#38bdf8' };
    if (s.throws >= 4) return { text: '🪑 Eşya Bombardımanı', color: '#facc15' };
    if (s.timesThrownOut >= 2) return { text: '🪂 Uçan Misafir', color: '#f472b6' };
    if (s.slips >= 2) return { text: '🧼 Buz Patencisi', color: '#67e8f9' };
    if (s.terraceThrows === 1) return { text: '🌊 Teras Uğurlayıcısı', color: '#fb7185' };
    if (s.knockouts >= 1) return { text: '💥 Kavgacı', color: '#fb923c' };
    if (s.drinks >= 1) return { text: '☕ Keyifçi', color: '#7dd3fc' };
    return { text: '🕊️ Evin Barış Elçisi', color: '#94a3b8' };
}

function buildAwardTitleCards(participants) {
    const cards = [];
    const mvp = [...participants].sort((a, b) => b.score - a.score)[0];
    if (mvp) {
        cards.push({
            icon: '👑', title: 'EVİN HAKİMİ (MVP)', winner: mvp.displayName,
            detail: `${mvp.score} Kaos Puanı ile zirvede!`,
            accent: '#ffb703', bg: 'linear-gradient(135deg, rgba(255,183,3,0.22), rgba(255,120,0,0.08))'
        });
    }

    const awardPool = [
        { key: 'terraceThrows', icon: '🚀', title: 'BALKON CELLADI', format: v => `${v} rakibi Dar Teras'tan uçurdu!`, accent: '#ff5a5f', bg: 'linear-gradient(135deg, rgba(255,90,95,0.22), rgba(180,0,40,0.08))' },
        { key: 'knockouts', icon: '🥊', title: 'MEYDAN DAYAĞI USTASI', format: v => `${v} rakibi nakavt edip yere serdi!`, accent: '#fb923c', bg: 'linear-gradient(135deg, rgba(251,146,60,0.22), rgba(194,65,12,0.08))' },
        { key: 'sabotages', icon: '⚡', title: 'SABOTAJ BARONU', format: v => `${v} kez evin tesisatını altüst etti!`, accent: '#c084fc', bg: 'linear-gradient(135deg, rgba(192,132,252,0.22), rgba(107,33,168,0.08))' },
        { key: 'drinks', icon: '🍵', title: 'KAÇAK ÇAY TİRYAKİSİ', format: v => `Kaosun ortasında ${v} çay/kahve devirdi!`, accent: '#38bdf8', bg: 'linear-gradient(135deg, rgba(56,189,248,0.22), rgba(3,105,161,0.08))' },
        { key: 'throws', icon: '🪑', title: 'EŞYA BOMBARDIMANCISI', format: v => `Evin ${v} eşyasını havadan yağdırdı!`, accent: '#facc15', bg: 'linear-gradient(135deg, rgba(250,204,21,0.20), rgba(161,98,7,0.08))' },
        { key: 'timesThrownOut', icon: '🪂', title: 'UÇAN MİSAFİR', format: v => `${v} kez terastan aşağı uçarak rekor kırdı!`, accent: '#f472b6', bg: 'linear-gradient(135deg, rgba(244,114,182,0.22), rgba(157,23,77,0.08))' },
        { key: 'slips', icon: '🧼', title: 'BUZ PATENCİSİ', format: v => `Islak zeminde ${v} kez kayıp takla attı!`, accent: '#22d3ee', bg: 'linear-gradient(135deg, rgba(34,211,238,0.22), rgba(14,116,144,0.08))' }
    ];

    const usedWinners = new Set();
    if (mvp) usedWinners.add(mvp.id);

    for (const award of awardPool) {
        if (cards.length >= 4) break;
        const ranked = [...participants]
            .filter(p => (p.stats?.[award.key] || 0) > 0)
            .sort((a, b) => (b.stats?.[award.key] || 0) - (a.stats?.[award.key] || 0));
        if (ranked.length === 0) continue;
        const pick = ranked.find(p => !usedWinners.has(p.id)) || ranked[0];
        usedWinners.add(pick.id);
        cards.push({
            icon: award.icon, title: award.title, winner: pick.displayName,
            detail: award.format(pick.stats[award.key]), accent: award.accent, bg: award.bg
        });
    }

    if (cards.length < 4 && participants.length > 1) {
        const calmest = [...participants].sort((a, b) => a.score - b.score)[0];
        cards.push({
            icon: '🕊️', title: 'EVİN EN SAKİN MİSAFİRİ', winner: calmest.displayName,
            detail: 'Kaosun ortasında olaylara pek karışmadı.',
            accent: '#94a3b8', bg: 'linear-gradient(135deg, rgba(148,163,184,0.20), rgba(51,65,85,0.12))'
        });
    }
    return cards;
}

function endRound(winnerName, reasonText) {
    if (gameState === 'GAMEOVER') return;
    gameState = 'GAMEOVER';
    if (roundInterval) clearInterval(roundInterval);
    if (currentMode === 'team') recalcTeamScores();

    const alarmEl = document.getElementById('alarm-banner');
    if (alarmEl) alarmEl.style.display = 'none';
    const respOverlay = document.getElementById('player-respawn-overlay');
    if (respOverlay) respOverlay.style.display = 'none';
    const sabBar = document.getElementById('sabotage-channel-ui');
    if (sabBar) sabBar.style.display = 'none';
    const oldGo = document.getElementById('gameover-overlay');
    if (oldGo) oldGo.style.display = 'none';

    const existingModal = document.getElementById('p7-gameover-modal');
    if (existingModal) existingModal.remove();

    const participants = [];

    if (!window.isSpectatorMode) {
        const myCompleted = currentMode !== 'team' && activeMission && (activeMission.currentStage || 0) >= 3;
        const myStageLabel = currentMode === 'team'
            ? (myTeam === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım')
            : `${activeMission.title} (${Math.min(3, activeMission.currentStage || 0)}/3)`;

        participants.push({
            id: 'PLAYER',
            displayName: `👤 ${myActor?.displayName || 'Sen'} (SEN)`,
            isPlayer: true,
            team: myTeam,
            missionLabel: myStageLabel,
            completedMission: myCompleted,
            score: myChaosScore,
            sortVal: myChaosScore + (myCompleted ? 10000 : 0),
            stats: { ...window.myStats }
        });
    }

    Object.values(remotePlayers || {}).forEach(rp => {
        participants.push({
            id: rp.id,
            displayName: `👤 ${rp.name}`,
            isPlayer: false,
            team: rp.team,
            missionLabel: currentMode === 'team' ? (rp.team === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım') : (rp.missionTitle || 'Kombo Görev'),
            completedMission: Boolean(rp.completedMission),
            score: rp.chaosScore || 0,
            sortVal: (rp.chaosScore || 0) + (rp.completedMission ? 10000 : 0),
            stats: {
                throws: rp.stats?.throws || 0, sabotages: rp.stats?.sabotages || 0,
                drinks: rp.stats?.drinks || 0, knockouts: rp.stats?.knockouts || 0,
                terraceThrows: rp.stats?.terraceThrows || 0, timesThrownOut: rp.stats?.timesThrownOut || 0,
                slips: rp.stats?.slips || 0
            }
        });
    });

    if (typeof npcBots !== 'undefined') {
        npcBots.forEach((b, idx) => {
            const bCompleted = currentMode !== 'team' && b.p5Mission && (b.p5Mission.currentStage || 0) >= 3;
            participants.push({
                id: `BOT_${idx}`,
                displayName: `🤖 ${b.name}`,
                isPlayer: false,
                team: b.team,
                missionLabel: currentMode === 'team' ? (b.team === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım') : (b.missionTitle || 'Kombo Görev'),
                completedMission: bCompleted,
                score: b.chaosScore || 0,
                sortVal: (b.chaosScore || 0) + (bCompleted ? 10000 : 0),
                stats: {
                    throws: b.stats?.throws || 0, sabotages: b.stats?.sabotages || 0,
                    drinks: b.stats?.drinks || 0, knockouts: b.stats?.knockouts || 0,
                    terraceThrows: b.stats?.terraceThrows || 0, timesThrownOut: b.stats?.timesThrownOut || b.timesThrownOut || 0,
                    slips: b.stats?.slips || 0
                }
            });
        });
    }

    participants.sort((a, b) => b.sortVal - a.sortVal);
    const titleCards = buildAwardTitleCards(participants);

    const cardsHtml = titleCards.map(c => `
        <div style="background:${c.bg}; border:1.5px solid ${c.accent}; border-radius:14px; padding:12px 14px; text-align:left; display:flex; flex-direction:column; gap:4px; box-shadow:0 6px 18px rgba(0,0,0,0.35);">
            <div style="font-size:11px; font-weight:900; color:${c.accent}; letter-spacing:0.6px; text-transform:uppercase;">${c.icon} ${c.title}</div>
            <div style="font-size:16px; font-weight:900; color:#ffffff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${c.winner}</div>
            <div style="font-size:12px; color:#cbd5e1; line-height:1.3;">${c.detail}</div>
        </div>
    `).join('');

    const teamSummaryHtml = currentMode !== 'team' ? '' : `
        <div style="display:flex; justify-content:center; gap:20px; margin:10px 0 14px; flex-wrap:wrap;">
            <div style="background:rgba(0,210,255,0.16); border:1.5px solid #00d2ff; border-radius:12px; padding:8px 18px; font-weight:900; font-size:15px; color:#00d2ff;">🔵 MAVİ TAKIM: ${blueTeamScore} Puan</div>
            <div style="background:rgba(255,90,95,0.16); border:1.5px solid #ff5a5f; border-radius:12px; padding:8px 18px; font-weight:900; font-size:15px; color:#ff5a5f;">🔴 KIRMIZI TAKIM: ${redTeamScore} Puan</div>
        </div>
    `;

    const rowsHtml = participants.map((p, idx) => {
        const rankIcon = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `${idx + 1}.`));
        const badge = getPersonalTitleBadge(p);
        const rowBg = p.isPlayer ? 'rgba(255, 183, 3, 0.16)' : (idx % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'transparent');
        const rowBorder = p.isPlayer ? '1.5px solid rgba(255,183,3,0.65)' : '1px solid rgba(255,255,255,0.06)';
        const s = p.stats;

        return `
            <tr style="background:${rowBg}; border-bottom:${rowBorder};">
                <td style="padding:9px 8px; font-weight:900; font-size:15px; text-align:center;">${rankIcon}</td>
                <td style="padding:9px 8px; text-align:left;">
                    <div style="font-weight:${p.isPlayer ? '900' : '700'}; color:${p.isPlayer ? '#ffb703' : '#f8fafc'}; font-size:13.5px;">${p.displayName}</div>
                    <div style="font-size:11px; color:${badge.color}; font-weight:700; margin-top:2px;">${badge.text}</div>
                </td>
                <td style="padding:9px 8px; text-align:left; font-size:12px; color:#cbd5e1;">${p.missionLabel}</td>
                <td style="padding:9px 8px; text-align:center; font-size:11.5px; color:#e2e8f0; white-space:nowrap;">🥊${s.knockouts} &nbsp; 🚀${s.terraceThrows} &nbsp; ⚡${s.sabotages} &nbsp; 🍵${s.drinks}</td>
                <td style="padding:9px 8px; text-align:right; font-weight:900; font-size:14px; color:#80ed99; white-space:nowrap;">🔥 ${p.score}</td>
            </tr>
        `;
    }).join('');

    const modal = document.createElement('div');
    modal.id = 'p7-gameover-modal';
    modal.style.cssText = `
        position: fixed; inset: 0; background: rgba(8, 11, 22, 0.93);
        backdrop-filter: blur(6px); color: #fff; z-index: 99999;
        display: flex; align-items: center; justify-content: center;
        padding: 18px; overflow-y: auto; font-family: system-ui, -apple-system, sans-serif;
    `;
    modal.innerHTML = `
        <div style="background: linear-gradient(180deg, #161c33 0%, #0f1426 100%); border: 2px solid #ffb703; border-radius: 20px; padding: 22px 24px; max-width: 780px; width: 100%; max-height: 92vh; overflow-y: auto; box-shadow: 0 20px 60px rgba(0,0,0,0.85); text-align: center;">
            <div style="display:inline-block; background:rgba(255,183,3,0.16); border:1px solid #ffb703; color:#ffb703; font-size:11.5px; font-weight:900; padding:4px 14px; border-radius:20px; letter-spacing:1px; margin-bottom:8px;">🏁 MAÇ SONUCU & UNVAN TÖRENİ</div>
            <h1 style="margin:0 0 6px; font-size:26px; font-weight:900; color:#80ed99;">🏆 KAZANAN: ${String(winnerName).toUpperCase()}!</h1>
            <p style="margin:0 0 14px; font-size:14px; color:#cbd5e1;">${reasonText}</p>
            ${teamSummaryHtml}
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(165px, 1fr)); gap:10px; margin-bottom:18px;">${cardsHtml}</div>
            <div style="background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.08); border-radius:14px; overflow-x:auto; margin-bottom:18px;">
                <table style="width:100%; border-collapse:collapse; min-width:520px;">
                    <thead>
                        <tr style="background:rgba(255,255,255,0.05); color:#94a3b8; font-size:11.5px; text-transform:uppercase;">
                            <th style="padding:10px 8px; width:44px;">#</th>
                            <th style="padding:10px 8px; text-align:left;">Oyuncu & Unvan</th>
                            <th style="padding:10px 8px; text-align:left;">${currentMode === 'team' ? 'Takım' : 'Görev'}</th>
                            <th style="padding:10px 8px; text-align:center;">İstatistik (🥊 🚀 ⚡ 🍵)</th>
                            <th style="padding:10px 8px; text-align:right;">Kaos Puanı</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
            <div style="display:flex; gap:12px; justify-content:center; flex-wrap:wrap;">
                <button id="p7-btn-rematch" style="padding:12px 26px; font-size:15px; font-weight:900; border:none; border-radius:12px; background:linear-gradient(90deg, #52b788, #80ed99); color:#0b1320; cursor:pointer;">🔄 TEKRAR OYNA</button>
                <button id="p7-btn-lobby" style="padding:12px 26px; font-size:15px; font-weight:900; border:1.5px solid #475569; border-radius:12px; background:#1e293b; color:#f8fafc; cursor:pointer;">🏠 LOBİYE DÖN</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('p7-btn-rematch').onclick = () => {
        if (typeof window.dogrudanOyunuBaslat === 'function') window.dogrudanOyunuBaslat();
    };
    document.getElementById('p7-btn-lobby').onclick = () => {
        if (typeof window.lobiyeGeriDon === 'function') window.lobiyeGeriDon();
    };
}
window.endRound = endRound;