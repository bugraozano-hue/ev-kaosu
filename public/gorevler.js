// ============================================================================
// MODÜL 3: GİZLİ GÖREVLER, TAKIM SAVAŞI, %80 ALARM VE FİZİKSEL SABOTAJ / TAMİR
// ============================================================================

let gameState = 'LOBBY';
let currentMode = 'hybrid';
let roundRemainingSeconds = 120;
let roundInterval = null;

let myTeam = null;
let blueTeamScore = 0;
let redTeamScore = 0;

let alarmTargetType = null;
let alarmTargetBot = null;

let myThrowOutCount = 0, myHealsUsedCount = 0, mySabotageCount = 0, myKitchenAloneSeconds = 0;
let blackoutTimer = 0, floodTimer = 0, reverseCtrlTimer = 0, sabotageCooldown = 0;
let myAlerted80 = false;

const MISSIONS = [
    {
        id: 'hoarder',
        title: '📦 Ağır İstifçi (Yatak Odası)',
        desc: 'Yatak Odası\'na en az 2\'si Ağır Eşya (Klozet/Kanepe/Yatak/Buzdolabı) olmak üzere toplam 5 eşya taşı ve diz ([G] / 📦 DİZ)!',
        isSaboteur: false,
        evaluate: () => {
            let total = 0, heavyCount = 0;
            worldItems.forEach(it => {
                const px = it.group.position.x, pz = it.group.position.z;
                if (px >= -22 && px <= -6 && pz >= -18 && pz <= -6 && it !== heldItem) {
                    total++;
                    if (it.weight === 'heavy') heavyCount++;
                }
            });
            const validProgress = Math.min(total, 3 + Math.min(2, heavyCount));
            return { current: validProgress, target: 5, unit: 'Eşya' };
        }
    },
    {
        id: 'turf_king',
        title: '👑 Mutlak Bölge Hakimi (Mutfak)',
        desc: 'Mutfak\'ta 75 sn TEK BAŞINA kal! (DİKKAT: Mutfak\'ın 2 kapısı var ve Mutfak\'tan dışarı çıkarsan sayacın 0\'a SIFIRLANIR!)',
        isSaboteur: false,
        evaluate: () => ({ current: Math.floor(myKitchenAloneSeconds), target: 75, unit: 'sn' })
    },
    {
        id: 'barricade_master',
        title: '🚧 Koridor Darbesi (Barikat)',
        desc: 'Evdeki kapı geçişlerinin önüne sarı [📦 DİZ] veya [G] tuşuyla 3 adet Ağır/Orta eşya bırakarak kapıları trafiğe kapat!',
        isSaboteur: false,
        evaluate: () => {
            let count = 0;
            worldItems.forEach(it => { if (it.isBarricade) count++; });
            return { current: Math.min(3, count), target: 3, unit: 'Barikat' };
        }
    },
    {
        id: 'tea_monopoly',
        title: '🍵 Kaçak Çay & Kahve Tekeli',
        desc: 'Evdeki Şifa İstasyonlarını (Kaçak Çay, Türk Kahvesi, Enerji, Ecza) rakiplerinden önce tüketerek toplam 4 kez iç!',
        isSaboteur: false,
        evaluate: () => ({ current: Math.min(4, myHealsUsedCount), target: 4, unit: 'İkram' })
    },
    {
        id: 'tech_vandal',
        title: '📺 Siber Vandal (Teknoloji İmha)',
        desc: 'Evdeki elektronik eşyalardan (Tüplü TV, Plazma TV, Mikrodalga, Klavye) 3 tanesini kucakla ve Dar Teras\'a taşıyıp bırak!',
        isSaboteur: false,
        evaluate: () => {
            let c = 0;
            worldItems.forEach(it => {
                if (it.isTech && it.group.position.z >= 12 && it.group.position.x >= -1.5 && it.group.position.x <= 6.5) c++;
            });
            return { current: Math.min(3, c), target: 3, unit: 'Cihaz' };
        }
    },
    {
        id: 'saboteur',
        title: '🕵️‍♂️ GİZLİ ROL: EV SABOTAJCISI',
        desc: 'Ayağındaki okları takip edip Şalter, Su Vanası veya Priz\'in yanına giderek [Q] ile 2 kez Sabotaj yap VE 1 kişiyi Teras\'tan aşağı at!',
        isSaboteur: true,
        evaluate: () => {
            const p = Math.min(2, mySabotageCount) + Math.min(1, myThrowOutCount);
            return { current: p, target: 3, unit: 'Kaos' };
        }
    }
];

const BOT_MISSION_NAMES = [
    "📦 Ağır İstifçi (Yatak Odası)",
    "👑 Bölge Hakimi (Salon)",
    "🚧 Kapı Barikatçısı",
    "🍵 Kaçak Çay Tekeli",
    "📺 Siber Vandal",
    "🚽 Klozet Koleksiyoncusu",
    "🕵️‍♂️ Ev Sabotajcısı"
];

let activeMission = MISSIONS[0];
let alarmTimeout = null;

function trigger80PercentAlarm(actorName, roomName, targetType, botRef = null) {
    alarmTargetType = targetType;
    alarmTargetBot = botRef;

    const banner = document.getElementById('alarm-banner');
    banner.innerText = `🚨 ALARM: ${actorName.toUpperCase()} GÖREVİNİ BİTİRMEK ÜZERE (%80+)! | Bölge: ${roomName} — BÜTÜN EV ONA SALDIRIYOR!`;
    banner.style.display = 'block';
    playSoundEffect('alarm');

    npcBots.forEach(b => {
        if (b !== botRef && b.knockedTimer <= 0) {
            b.actor.hud.redraw(b.hp, `😡 HEDEF: ${actorName}!`, b.team);
        }
    });

    if (alarmTimeout) clearTimeout(alarmTimeout);
    alarmTimeout = setTimeout(() => {
        banner.style.display = 'none';
    }, 8000);
}

function updateTeamScoreUI() {
    document.getElementById('scoreBlueText').innerText = `🔵 MAVİ: ${blueTeamScore}`;
    document.getElementById('scoreRedText').innerText = `${redTeamScore} :KIRMIZI 🔴`;
}

function updateMissionUI() {
    if (gameState !== 'PLAYING') return;

    if (currentMode === 'team') {
        const myScore = myTeam === 'BLUE' ? blueTeamScore : redTeamScore;
        const targetScore = 5;
        const pct = Math.min(100, Math.round((myScore / targetScore) * 100));
        document.getElementById('mission-bar').style.width = pct + '%';
        document.getElementById('mission-pct').innerText = `Takım Skoru: ${myScore} / ${targetScore} Eleme`;
        if (blueTeamScore >= targetScore) endRound('🔵 MAVİ TAKIM', 'Karşı takımdan 5 kişiyi Dar Teras\'tan aşağı atarak meydan savaşını kazandı!');
        else if (redTeamScore >= targetScore) endRound('🔴 KIRMIZI TAKIM', 'Karşı takımdan 5 kişiyi Dar Teras\'tan aşağı atarak meydan savaşını kazandı!');
        return;
    }

    const res = activeMission.evaluate();
    const pct = Math.min(100, Math.round((res.current / res.target) * 100));
    document.getElementById('mission-bar').style.width = pct + '%';
    document.getElementById('mission-pct').innerText = `${res.current} / ${res.target} ${res.unit} (%${pct})`;

    if (pct >= 80 && pct < 100 && !myAlerted80) {
        myAlerted80 = true;
        const myRoom = getRoomInfoAt(myActor.rootGroup.position.x, myActor.rootGroup.position.z).name;
        trigger80PercentAlarm(myActor.displayName, myRoom, 'PLAYER', null);
    }

    if (pct >= 100) {
        endRound(myActor.displayName, `"${activeMission.title}" gizli görevini %100 tamamlayarak zafere ulaştı!`);
    }
}

// 3D Fiziksel Sabotaj Yapma & Masumların Tamir Etmesi
function triggerSabotage() {
    if (gameState !== 'PLAYING') return;
    const mePos = myActor.rootGroup.position;

    let nearestNode = null, minDist = 2.8;
    sabotageNodes.forEach(node => {
        const d = Math.hypot(mePos.x - node.x, mePos.z - node.z);
        if (d < minDist) { minDist = d; nearestNode = node; }
    });

    if (!nearestNode) {
        document.getElementById('heldItemText').innerText = `🧭 Uzaktan işlem yapılamaz! Ayağındaki renkli okları takip edip Şalter, Vana veya Priz'in yanına git!`;
        return;
    }

    // 1. Eğer nokta bozuksa -> TAMİR ET!
    if (nearestNode.isBroken) {
        nearestNode.isBroken = false;
        nearestNode.banner.updateBanner(true, 0, false, "Tamir Edildi! ✅");
        playSoundEffect('go');
        if (nearestNode.id === 'breaker') {
            blackoutTimer = 0;
            hemiLight.intensity = 0.45; dirLight.intensity = 0.58;
            mySpotLight.intensity = 0.55; flashlight.intensity = 0.0;
        } else if (nearestNode.id === 'valve') {
            floodTimer = 0;
        } else if (nearestNode.id === 'socket') {
            reverseCtrlTimer = 0;
        }
        document.getElementById('heldItemText').innerText = `🔧 TAMİR EDİLDİ: ${nearestNode.name} normale döndü!`;
        return;
    }

    // 2. Eğer Sabotajcıysan -> SABOTE ET!
    if (!activeMission.isSaboteur) {
        document.getElementById('heldItemText').innerText = `✅ ${nearestNode.name} şu an sağlam. Bozulursa buraya gelip [Q] ile tamir edebilirsin!`;
        return;
    }
    if (sabotageCooldown > 0) {
        document.getElementById('heldItemText').innerText = `⏳ Sabotaj bekleme süresi: ${Math.ceil(sabotageCooldown / 60)} sn!`;
        return;
    }

    sabotageCooldown = 14 * 60;
    nearestNode.isBroken = true;
    nearestNode.banner.updateBanner(false, 15, true, "🚨 ARIZALI! Tamir Et [Q]");
    mySabotageCount++;
    playSoundEffect('alarm');

    if (nearestNode.id === 'breaker') {
        blackoutTimer = 15 * 60;
        // Masumlar zifiri karanlıkta sadece El Feneri ile görür; Sabotajcı gece görüşüne sahiptir!
        hemiLight.intensity = activeMission.isSaboteur ? 0.25 : 0.02;
        dirLight.intensity = activeMission.isSaboteur ? 0.30 : 0.02;
        mySpotLight.intensity = 0.0;
        flashlight.intensity = 2.6;
        document.getElementById('heldItemText').innerText = `⚡ ŞALTER İNDİRİLDİ! Ev karanlığa gömüldü, el fenerleri açıldı!`;
    } else if (nearestNode.id === 'valve') {
        floodTimer = 15 * 60;
        // Normalde kuru olan odaları sabotaj sonrası su basar!
        addWaterPuddle(0.0,   3.0,  2.3, "Salon Su Baskını",       false, 'water');
        addWaterPuddle(-2.0, -4.0,  1.9, "Koridor Su Baskını",     false, 'water');
        addWaterPuddle(-14.0,-11.0, 2.0, "Yatak Odası Su Baskını", false, 'water');
        addWaterPuddle(-14.5, 5.0,  1.9, "Oyun Odası Su Baskını",  false, 'water');
        addWaterPuddle(8.0,  -11.5, 1.6, "Çamaşır Odası Su Baskını", false, 'water');
        document.getElementById('heldItemText').innerText = `🚰 SU VANASI PATLATILDI! 15 sn boyunca kuru odaları da su bastı, bütün ev kayıyor!`;
    } else if (nearestNode.id === 'socket') {
        reverseCtrlTimer = 12 * 60;
        healStations.forEach(st => { st.isSabotaged = true; st.banner.updateBanner(true, 0, true); });
        document.getElementById('heldItemText').innerText = `🔌 PRİZ KISA DEVRE OLDU! Kaçak Çay ocağı tuzaklandı!`;
    }
    updateMissionUI();
}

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
    blueTeamScore = 0; redTeamScore = 0;
    alarmTargetType = null; alarmTargetBot = null;

    hemiLight.intensity = 0.45; dirLight.intensity = 0.58;
    mySpotLight.intensity = 0.55; flashlight.intensity = 0.0;
    document.getElementById('alarm-banner').style.display = 'none';

    worldItems.forEach(it => {
        it.group.position.set(it.origX, 0, it.origZ);
        it.group.rotation.set(0, 0, 0);
        it.vx = 0; it.vy = 0; it.vz = 0;
        it.isThrown = false; it.thrownBy = null; it.isBarricade = false;
    });

    healStations.forEach(st => {
        st.cooldownTimer = 0; st.isSabotaged = false;
        st.auraRing.material.color.setHex(0x80ed99);
        st.banner.updateBanner(true, 0);
    });

    sabotageNodes.forEach(node => {
        node.isBroken = false;
        node.arrow.visible = false;
        node.banner.updateBanner(true, 0, false);
    });

    rebuildActorsForSelectedCharacter();
    syncActionButtonsUI();
    updateSuperButtonUI();

    currentMode = document.getElementById('lobbyModeSelect').value;
    roundRemainingSeconds = parseInt(document.getElementById('lobbyTimeSelect').value, 10) || 120;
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
                p.missionTitle = t === 'BLUE' ? '🔵 Mavi Takım Neferi' : '🔴 Kırmızı Takım Neferi';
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
        document.getElementById('mission-desc').innerText = `Karşı takımdaki rakipleri bayıltıp Dar Teras'tan aşağı at! İlk 5 eleme yapan takım kazanır.`;
        document.getElementById('sabotage-btn').style.display = 'none';
        document.getElementById('mission-card').style.borderColor = myTeam === 'BLUE' ? '#00d2ff' : '#ff5a5f';

        document.getElementById('brief-role-tag').innerText = "⚔️ RASTGELE TAKIMLAR KURULDU!";
        document.getElementById('brief-role-tag').style.background = myTeam === 'BLUE' ? '#00d2ff' : '#ff5a5f';
        document.getElementById('brief-role-tag').style.color = '#fff';
        document.getElementById('brief-title').innerText = myTeam === 'BLUE' ? "🔵 SEN MAVİ TAKIMSIN!" : "🔴 SEN KIRMIZI TAKIMSIN!";
        document.getElementById('brief-desc').innerHTML = `<b>🔵 Mavi Takım:</b> ${blueNames.join(', ')}<br><b>🔴 Kırmızı Takım:</b> ${redNames.join(', ')}`;
    } else {
        myTeam = null;
        myActor.ringMesh.material.color.setHex(0xffb800);
        myActor.hud.redraw(100);
        document.getElementById('team-score-box').style.display = 'none';

        if (currentMode === 'sabotage') {
            activeMission = MISSIONS.find(m => m.id === 'saboteur');
        } else if (currentMode === 'risk') {
            const normalMissions = MISSIONS.filter(m => !m.isSaboteur);
            activeMission = normalMissions[Math.floor(Math.random() * normalMissions.length)];
        } else {
            activeMission = MISSIONS[Math.floor(Math.random() * MISSIONS.length)];
        }

        npcBots.forEach((b, i) => {
            b.team = null;
            b.missionTitle = BOT_MISSION_NAMES[i % BOT_MISSION_NAMES.length];
            b.missionProgress = 0;
            b.alerted80 = false;
        });

        document.getElementById('mission-header-label').innerText = "🃏 GİZLİ GÖREVİN";
        document.getElementById('mission-title').innerText = activeMission.title;
        document.getElementById('mission-desc').innerText = activeMission.desc;
        document.getElementById('sabotage-btn').style.display = 'block';
        document.getElementById('sabotage-btn').innerText = activeMission.isSaboteur ? '⚡ YAKLAŞ & SABOTE ET [Q]' : '🔧 ARIZA OLURSA TAMİR ET [Q]';
        document.getElementById('mission-card').style.borderColor = activeMission.isSaboteur ? '#ff006e' : '#ffb800';

        document.getElementById('brief-role-tag').innerText = activeMission.isSaboteur
            ? "🕵️‍♂️ GİZLİ ROLÜN: İÇERİDEKİ HAİN (SABOTAJCI)"
            : "🃏 GİZLİ ZAFER KARTIN (SADECE SEN BİLİYORSUN)";
        document.getElementById('brief-role-tag').style.background = activeMission.isSaboteur ? '#ff006e' : '#ffb703';
        document.getElementById('brief-role-tag').style.color = activeMission.isSaboteur ? '#fff' : '#111';
        document.getElementById('brief-title').innerText = activeMission.title;
        document.getElementById('brief-desc').innerText = activeMission.desc;
    }

    document.getElementById('lobby-overlay').style.display = 'none';
    document.getElementById('gameover-overlay').style.display = 'none';
    document.getElementById('hud-top-center').style.display = 'none';
    document.getElementById('mission-card').style.display = 'none';
    document.getElementById('joystick-zone').style.display = 'none';
    document.getElementById('action-buttons').style.display = 'none';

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

        if (currentMode !== 'team') {
            npcBots.forEach(bot => {
                if (bot.knockedTimer <= 0 && bot.hp > 50) {
                    bot.missionProgress = Math.min(99, bot.missionProgress + Math.floor(Math.random() * 4));
                    if (bot.missionProgress >= 80 && !bot.alerted80) {
                        bot.alerted80 = true;
                        const bRoom = getRoomInfoAt(bot.actor.rootGroup.position.x, bot.actor.rootGroup.position.z).name;
                        trigger80PercentAlarm(bot.name, bRoom, 'BOT', bot);
                    }
                } else if (bot.knockedTimer > 0 && alarmTargetBot === bot) {
                    bot.missionProgress = Math.max(40, bot.missionProgress - 25);
                    bot.alerted80 = false;
                    alarmTargetType = null; alarmTargetBot = null;
                    document.getElementById('heldItemText').innerText = `💥 ${bot.name} durduruldu ve görev ilerlemesi geriledi!`;
                }
            });
        }

        if (roundRemainingSeconds <= 0) {
            if (currentMode === 'team') {
                const winTeam = blueTeamScore > redTeamScore ? '🔵 MAVİ TAKIM' : (redTeamScore > blueTeamScore ? '🔴 KIRMIZI TAKIM' : '🤝 BERABERE');
                endRound(winTeam, `Süre doldu! Maç Skoru -> Mavi: ${blueTeamScore} - Kırmızı: ${redTeamScore}`);
            } else {
                const myRes = activeMission.evaluate();
                const myPct = Math.min(100, Math.round((myRes.current / myRes.target) * 100));
                let bestName = myActor.displayName, bestPct = myPct, bestTitle = activeMission.title;

                npcBots.forEach(b => {
                    if (b.missionProgress > bestPct) {
                        bestPct = b.missionProgress; bestName = b.name; bestTitle = b.missionTitle;
                    }
                });
                endRound(bestName, `Süre doldu! "${bestTitle}" görevinde %${bestPct} ilerleme sağlayarak rauntu önde tamamladı!`);
            }
        }
    }, 1000);
}

function endRound(winnerName, reasonText) {
    if (gameState === 'GAMEOVER') return;
    gameState = 'GAMEOVER';
    if (roundInterval) clearInterval(roundInterval);

    document.getElementById('alarm-banner').style.display = 'none';
    document.getElementById('winner-title').innerText = `🏆 KAZANAN: ${winnerName.toUpperCase()}!`;
    document.getElementById('winner-reason').innerText = reasonText;

    const tbody = document.getElementById('mvp-tbody');
    tbody.innerHTML = '';

    const myRes = activeMission.evaluate();
    const myPct = currentMode === 'team' ? (myThrowOutCount * 20) : Math.min(100, Math.round((myRes.current / myRes.target) * 100));

    const rows = [
        {
            name: `⭐ ${myActor.displayName} (Sen)`,
            mission: currentMode === 'team' ? (myTeam === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım') : activeMission.title,
            pct: currentMode === 'team' ? `${myThrowOutCount} Eleme` : `%${myPct}`,
            sortVal: myPct,
            status: `${myHp} HP`
        }
    ];
    npcBots.forEach(b => {
        rows.push({
            name: b.name,
            mission: currentMode === 'team' ? (b.team === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım') : b.missionTitle,
            pct: currentMode === 'team' ? `${b.eliminations} Eleme` : `%${b.missionProgress}`,
            sortVal: currentMode === 'team' ? (b.eliminations * 20) : b.missionProgress,
            status: b.knockedTimer > 0 ? 'Baygın 💫' : `${b.hp} HP`
        });
    });

    rows.sort((a, b) => b.sortVal - a.sortVal);
    rows.forEach(r => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-weight:bold; color:#fff;">${r.name}</td>
            <td style="color:#cbd5e0;">${r.mission}</td>
            <td style="color:#80ed99; font-weight:bold;">${r.pct}</td>
            <td style="color:#ffb703;">${r.status}</td>
        `;
        tbody.appendChild(tr);
    });

    document.getElementById('gameover-overlay').style.display = 'flex';
}