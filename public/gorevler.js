// ============================================================================
// MODÜL 3: ZORLU KARMA GÖREVLER, RİSK GİZLİ KARTLARI, CEZALAR & UNVANLAR
// ============================================================================

let gameState = 'LOBBY';
let currentMode = 'hybrid'; // 'hybrid' | 'risk' | 'team'
let roundRemainingSeconds = 180;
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

// ============================================================================
// LOBİ MOD MENÜSÜNÜ SADELEŞTİR (Sabotajcı Modunu Kaldır -> 3 Ana Mod)
// ============================================================================
(function cleanLobbyModeSelector() {
    function applyModes() {
        const sel = document.getElementById('lobbyModeSelect');
        if (!sel || sel.dataset.modesCleaned === '1') return;
        const prev = sel.value;
        sel.innerHTML = `
            <option value="hybrid">🔥 Karma Kaos (Zorlu 3 Aşama + Sabotaj)</option>
            <option value="risk">🗺️ Risk Modu (Gizli Görev Kartı)</option>
            <option value="team">⚔️ Takım Savaşı (Mavi vs Kırmızı)</option>
        `;
        sel.value = (prev === 'risk' || prev === 'team') ? prev : 'hybrid';
        sel.dataset.modesCleaned = '1';
    }
    applyModes();
    window.addEventListener('DOMContentLoaded', applyModes);
    setTimeout(applyModes, 200);
})();

// ============================================================================
// YARDIMCI FONKSİYONLAR (ODA İSİMLERİ, AKTİF RAKİPLER, EŞYA TÜRÜ)
// ============================================================================
function normalizeTR(str) {
    return String(str || '')
        .replace(/İ/g, 'I').replace(/ı/g, 'I')
        .replace(/Ş/g, 'S').replace(/ş/g, 'S')
        .replace(/Ğ/g, 'G').replace(/ğ/g, 'G')
        .replace(/Ü/g, 'U').replace(/ü/g, 'U')
        .replace(/Ö/g, 'O').replace(/ö/g, 'O')
        .replace(/Ç/g, 'C').replace(/ç/g, 'C')
        .toUpperCase().trim();
}
window.normalizeTR = normalizeTR;

function getRoomNormAt(x, z) {
    if (typeof getRoomInfoAt !== 'function') return '';
    const r = getRoomInfoAt(x, z);
    return r && r.name ? normalizeTR(r.name) : '';
}

function getAllActiveOpponents() {
    const list = [];
    if (typeof remotePlayers !== 'undefined') {
        Object.values(remotePlayers).forEach(rp => {
            if (rp && rp.actor) {
                list.push({
                    key: rp.charKey || rp.id,
                    name: rp.name || 'Rakip',
                    isRemote: true,
                    id: rp.id
                });
            }
        });
    }
    if (typeof npcBots !== 'undefined') {
        npcBots.forEach(b => {
            if (b && b.actor) {
                list.push({
                    key: b.key,
                    name: b.name || b.key,
                    isRemote: false,
                    id: b.key
                });
            }
        });
    }
    return list;
}

function pickRandomOpponents(count = 1) {
    const pool = getAllActiveOpponents();
    // Önce gerçek oyuncuları hafifçe öne çıkar, sonra karıştır
    const remotes = pool.filter(p => p.isRemote).sort(() => Math.random() - 0.5);
    const bots = pool.filter(p => !p.isRemote).sort(() => Math.random() - 0.5);
    const merged = [...remotes, ...bots];
    return merged.slice(0, count);
}

function isTechOrHeavyItem(item) {
    if (!item) return false;
    if (item.weight === 'heavy') return true;
    const n = normalizeTR(item.name);
    return /TV|PLAZMA|MIKRODALGA|YAYINCI|HOPARLOR|BUZDOLABI|CAMASIR|KLOZET|KANEPE|YATAK|BILGISAYAR|MODEM/.test(n);
}

function isAnySabotageActive() {
    if (blackoutTimer > 0 || floodTimer > 0 || reverseCtrlTimer > 0) return true;
    if (typeof sabotageNodes !== 'undefined' && sabotageNodes.some(n => n.isBroken)) return true;
    return false;
}

function getActiveSabotageCount() {
    let count = 0;
    const activeIds = new Set();
    if (blackoutTimer > 0) activeIds.add('breaker');
    if (floodTimer > 0) activeIds.add('valve');
    if (reverseCtrlTimer > 0) activeIds.add('socket');
    if (typeof sabotageNodes !== 'undefined') {
        sabotageNodes.forEach(n => { if (n.isBroken) activeIds.add(n.id); });
    }
    count = activeIds.size;
    return count;
}

function isEnemyPresentInRoom(targetRoomNorm) {
    if (!targetRoomNorm) return false;
    if (typeof remotePlayers !== 'undefined') {
        for (const rp of Object.values(remotePlayers)) {
            if (!rp || rp.respawnTimer > 0 || rp.knockedTimer > 0) continue;
            if (window.areTeammates(myTeam, rp.team)) continue;
            const pos = rp.actor?.rootGroup?.position;
            if (pos && getRoomNormAt(pos.x, pos.z) === targetRoomNorm) return true;
        }
    }
    if (typeof npcBots !== 'undefined') {
        for (const b of npcBots) {
            if (!b || b.respawnTimer > 0 || b.knockedTimer > 0) continue;
            if (window.areTeammates(myTeam, b.team)) continue;
            const pos = b.actor?.rootGroup?.position;
            if (pos && getRoomNormAt(pos.x, pos.z) === targetRoomNorm) return true;
        }
    }
    return false;
}

// MERKEZİ KAOS PUANI FORMÜLÜ
const CHAOS_RULES = {
    THROW_ITEM: 15,
    ITEM_HIT: 25,
    DISARM: 35,
    BARRICADE: 25,
    DRINK_TEA: 20,
    SABOTAGE: 40,
    KNOCKOUT: 50,
    STAGE_CLEAR: 100,
    TERRACE_FURNITURE: 90,
    TERRACE_THROW: 150,
    MISSION_COMPLETE: 300,
    PENALTY_THROWN_OUT: -50
};
window.CHAOS_RULES = CHAOS_RULES;

window.myStats = { throws: 0, itemHits: 0, sabotages: 0, drinks: 0, knockouts: 0, terraceThrows: 0, furnitureThrows: 0, barricades: 0, timesThrownOut: 0, slips: 0 };

// ============================================================================
// 1) ZORLU KARMA KAOS GÖREV HAVUZU (5 PAKET — SIFIRLANABİLEN ZOR MEKANİKLER)
// ============================================================================
function buildHardcoreKarmaMission() {
    const opps = pickRandomOpponents(1);
    const surpriseTarget = opps[0] || null;
    const holdRoomA = Math.random() < 0.5 ? 'SALON' : 'MUTFAK';
    const holdRoomB = Math.random() < 0.5 ? 'OYUN ODASI' : 'YATAK ODASI';

    const templates = [
        {
            id: 'karma_king',
            title: '👑 EVİN TEK AĞASI',
            isCombo: true,
            stages: [
                {
                    title: '1/3: Kırılgan Kurye Turu',
                    desc: 'Yerden bir eşya kap; düşürmeden, kaymadan ve hasar almadan 4 farklı oda gez!',
                    type: 'COURIER_TOUR',
                    target: 4,
                    progress: 0,
                    visitedRooms: []
                },
                {
                    title: `2/3: ${holdRoomA} Hakimiyeti`,
                    desc: `${holdRoomA} içinde rakipleri dışarıda tutarak 30 sn tutun (rakip girerse durur, çıkarsan sıfırlanır!)`,
                    type: 'ROOM_CONTROL',
                    roomTarget: holdRoomA,
                    target: 30,
                    progress: 0
                },
                {
                    title: '3/3: Kesintisiz Seri (Bayılmadan!)',
                    desc: 'Hiç bayılmadan 2 rakibi bayılt ve 1 rakibi Dar Terastan aşağı at!',
                    resetOnKnockout: true,
                    requirements: [
                        { type: 'KNOCKOUT', label: 'Bayıltma', target: 2, progress: 0 },
                        { type: 'TERRACE_THROW', label: 'Terastan Atma', target: 1, progress: 0 }
                    ]
                }
            ]
        },
        {
            id: 'karma_doomsday',
            title: '🌪️ KIYAMET MÜHENDİSİ',
            isCombo: true,
            stages: [
                {
                    title: '1/3: İsabetli Bombardıman',
                    desc: 'Fırlattığın eşyalarla rakiplere 3 kez isabet ettir (boşa atış sayılmaz!)',
                    type: 'ITEM_HIT',
                    target: 3,
                    progress: 0
                },
                {
                    title: '2/3: Çifte Kıyamet',
                    desc: 'Evin zıt köşelerindeki 2 sabotaj panosunu AYNI ANDA bozuk tut [Q]!',
                    type: 'DOUBLE_SABOTAGE',
                    target: 2,
                    progress: 0
                },
                {
                    title: '3/3: Dar Teras Nöbeti!',
                    desc: 'En tehlikeli yer olan DAR TERAS üzerinde çıkmadan 25 sn hakimiyet kur!',
                    type: 'ROOM_CONTROL',
                    roomTarget: 'DAR TERAS',
                    target: 25,
                    progress: 0
                }
            ]
        },
        {
            id: 'karma_eviction',
            title: '🚛 EVDEN TAHLİYE',
            isCombo: true,
            stages: [
                {
                    title: '1/3: Kapı Kilitleme',
                    desc: 'Evin 2 farklı kapısına eşya dizerek barikat kur [G]',
                    type: 'BARRICADE_DOOR',
                    target: 2,
                    progress: 0,
                    barricadedKeys: []
                },
                {
                    title: '2/3: Canlı Ganimet Yığını',
                    desc: 'Başka odalardan 3 eşyayı aynı anda SALON içine topla (biri çalınırsa düşer!)',
                    type: 'LOOT_PILE',
                    roomTarget: 'SALON',
                    target: 3,
                    progress: 0
                },
                {
                    title: '3/3: Çifte Tahliye!',
                    desc: '1 ağır mobilyayı VE 1 baygın rakibi Dar Terastan aşağı uçur!',
                    requirements: [
                        { type: 'TERRACE_FURNITURE', label: 'Ağır Mobilya At', target: 1, progress: 0 },
                        { type: 'TERRACE_THROW', label: 'Rakip At', target: 1, progress: 0 }
                    ]
                }
            ]
        },
        {
            id: 'karma_acrobat',
            title: '😵 KAOS AKROBATI',
            isCombo: true,
            stages: [
                {
                    title: '1/3: Çifte İksir Turu',
                    desc: '2 farklı şifa istasyonundan iç (Mutfak Çay / Kış Bahçesi Kahve / Enerji / Ecza)',
                    type: 'DRINK_UNIQUE',
                    target: 2,
                    progress: 0,
                    usedStations: []
                },
                {
                    title: '2/3: Kaos Altında Operasyon',
                    desc: 'Karanlık, Su Baskını veya Ters Kontrol aktifken 1 eşyayı başka odaya diz [G] ve 1 rakibi bayılt!',
                    requirements: [
                        { type: 'SABOTAGE_PLACE_ITEM', label: 'Sabotajda Eşya Diz', target: 1, progress: 0 },
                        { type: 'SABOTAGE_KNOCKOUT', label: 'Sabotajda Bayılt', target: 1, progress: 0 }
                    ]
                },
                surpriseTarget
                    ? {
                        title: `3/3: Sürpriz Kontrat (${surpriseTarget.name})`,
                        desc: `Sürpriz hedefin ${surpriseTarget.name} karakterini bayıltıp Dar Terastan aşağı at!`,
                        type: 'TERRACE_TARGET',
                        targetKey: surpriseTarget.key,
                        targetName: surpriseTarget.name,
                        target: 1,
                        progress: 0
                    }
                    : {
                        title: '3/3: Balkon İnfazı',
                        desc: '2 baygın rakibi Dar Terastan aşağı at!',
                        type: 'TERRACE_THROW',
                        target: 2,
                        progress: 0
                    }
            ]
        },
        {
            id: 'karma_plumber',
            title: '🛡️ TESİSAT & İNFAZ',
            isCombo: true,
            stages: [
                {
                    title: '1/3: Saha Müdahalesi',
                    desc: '1 sabotaj panosu kurcala/tamir et [Q] ve rakiplere 2 kez eşya isabet ettir',
                    requirements: [
                        { type: 'SABOTAGE', label: 'Pano Kurcala/Tamir', target: 1, progress: 0 },
                        { type: 'ITEM_HIT', label: 'Eşya İsabeti', target: 2, progress: 0 }
                    ]
                },
                {
                    title: `2/3: ${holdRoomB} Hakimiyeti`,
                    desc: `${holdRoomB} içinde rakipleri dışarıda tutarak 30 sn tutun!`,
                    type: 'ROOM_CONTROL',
                    roomTarget: holdRoomB,
                    target: 30,
                    progress: 0
                },
                {
                    title: '3/3: Büyük Temizlik!',
                    desc: '2 ağır mobilyayı Dar Terastan at VE 1 rakibi terastan uçur!',
                    requirements: [
                        { type: 'TERRACE_FURNITURE', label: 'Ağır Mobilya At', target: 2, progress: 0 },
                        { type: 'TERRACE_THROW', label: 'Rakip At', target: 1, progress: 0 }
                    ]
                }
            ]
        }
    ];

    const chosen = templates[Math.floor(Math.random() * templates.length)];
    chosen.currentStage = 0;
    return chosen;
}

// ============================================================================
// 2) RİSK MODU GİZLİ GÖREV KARTLARI (7 BÜYÜK KART + B PLANI FALLBACK)
// ============================================================================
function buildRiskSecretCard() {
    const opps = pickRandomOpponents(2);
    const techRoom = Math.random() < 0.5 ? 'BANYO' : 'KIS BAHCESI';
    const techRoomLabel = techRoom === 'BANYO' ? 'BANYO' : 'KIŞ BAHÇESİ';

    const pool = [
        {
            id: 'risk_wet_wing',
            isRisk: true,
            title: '🌊 ISLAK KANAT İMPARATORLUĞU',
            desc: 'Banyo, Çamaşır Odası ve Mutfak odalarının her birinde rakipleri dışarıda tutarak 20\'şer sn hakimiyet kur!',
            type: 'RISK_CONTINENT',
            rooms: [
                { norm: 'BANYO', label: 'Banyo', target: 20, progress: 0, done: false },
                { norm: 'CAMASIR ODASI', label: 'Çamaşır O.', target: 20, progress: 0, done: false },
                { norm: 'MUTFAK', label: 'Mutfak', target: 20, progress: 0, done: false }
            ],
            pct: 0
        },
        {
            id: 'risk_balcony_siege',
            isRisk: true,
            title: '🏰 BALKON KUŞATMASI',
            desc: 'Salonda 25 sn, Dar Terasta 20 sn hakimiyet kur ve evdeki 2 kapıya barikat diz [G]!',
            type: 'RISK_BALCONY_SIEGE',
            rooms: [
                { norm: 'SALON', label: 'Salon', target: 25, progress: 0, done: false },
                { norm: 'DAR TERAS', label: 'Dar Teras', target: 20, progress: 0, done: false }
            ],
            barricadeTarget: 2,
            barricadeCount: 0,
            barricadedKeys: [],
            pct: 0
        },
        {
            id: 'risk_five_rooms',
            isRisk: true,
            title: '🚩 5 ODA İŞGALCİSİ',
            desc: 'Evdeki 5 farklı odaya başka odalardan getirdiğin en az 1\'er eşya diz [G] ve hepsini AYNI ANDA yerinde tut!',
            type: 'RISK_FIVE_ROOMS',
            target: 5,
            progress: 0,
            pct: 0
        },
        {
            id: 'risk_tech_monopoly',
            isRisk: true,
            title: '📺 TEKNOLOJİ & GANİMET TEKELİ',
            desc: `Başka odalardan 3 ağır/elektronik eşyayı ${techRoomLabel} içine topla ve 15 sn boyunca içeride koru!`,
            type: 'RISK_TECH_MONOPOLY',
            roomTarget: techRoom,
            roomLabel: techRoomLabel,
            itemTarget: 3,
            itemCount: 0,
            holdTarget: 15,
            holdSec: 0,
            pct: 0
        },
        {
            id: 'risk_embargo',
            isRisk: true,
            title: '🍵 KITLIK BARONU (AMBARGO)',
            desc: '4 şifa istasyonunun en az 3\'ünü aynı anda devre dışı bırak (iç veya zehirle) ve 15 sn koru + 150 Kaos Puanı!',
            type: 'RISK_EMBARGO',
            stationTarget: 3,
            disabledNow: 0,
            holdTarget: 15,
            holdSec: 0,
            chaosTarget: 150,
            pct: 0
        },
        {
            id: 'risk_shadow',
            isRisk: true,
            title: '🕊️ KAOSUN GÖLGESİ',
            desc: 'Kimseye yumruk atmadan ve bayılmadan (eşya/sabotaj/barikat/çay ile) 250 Kaos Puanına ulaş! (B Planı: Bozulursa 350 puan)',
            type: 'RISK_SHADOW',
            chaosTarget: 250,
            planBActive: false,
            pct: 0
        }
    ];

    if (opps.length >= 1) {
        pool.push({
            id: 'risk_bodyguard',
            isRisk: true,
            title: '🛡️ GİZLİ BODYGUARD',
            desc: `${opps[0].name} karakterinin 90 sn boyunca Terastan atılmamasını sağla + 150 Kaos Puanı topla! (Atılırsa B Planı: İntikam!)`,
            type: 'RISK_BODYGUARD',
            protectKey: opps[0].key,
            protectName: opps[0].name,
            surviveTarget: 90,
            surviveSec: 0,
            chaosTarget: 150,
            planBActive: false,
            revengeTarget: 2,
            revengeProgress: 0,
            pct: 0
        });
    }

    if (opps.length >= 2) {
        pool.push({
            id: 'risk_double_contract',
            isRisk: true,
            title: '🎭 ÇİFTE KONTRAT',
            desc: `${opps[0].name} ve ${opps[1].name} karakterlerini birer kez Dar Terastan aşağı at! (Biri ayrılırsa B Planı: 2 Ağır Mobilya At)`,
            type: 'RISK_DOUBLE_CONTRACT',
            targets: [
                { key: opps[0].key, name: opps[0].name, done: false },
                { key: opps[1].key, name: opps[1].name, done: false }
            ],
            planBActive: false,
            furnitureTarget: 2,
            furnitureProgress: 0,
            pct: 0
        });
    }

    return pool[Math.floor(Math.random() * pool.length)];
}

const BOT_MISSION_NAMES = [
    "👑 Evin Tek Ağası",
    "🌪️ Kıyamet Mühendisi",
    "🚛 Evden Tahliye",
    "😵 Kaos Akrobatı",
    "🛡️ Tesisat & İnfaz"
];

let activeMission = buildHardcoreKarmaMission();
window.activeMission = activeMission;
let alarmTimeout = null;
let liveMissionStatusHint = '';

// ============================================================================
// CANLI HUD, TAKIM SKORU VE KAOS PUANI
// ============================================================================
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
    if (currentMode === 'team') recalcTeamScores();
    else updateTeamScoreUI();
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

// ============================================================================
// CEZA, SIFIRLAMA VE KIRMIZI ALARM
// ============================================================================
function resetStageState(stg) {
    if (!stg) return;
    if (typeof stg.progress === 'number') stg.progress = 0;
    if (Array.isArray(stg.visitedRooms)) stg.visitedRooms = [];
    if (Array.isArray(stg.barricadedKeys)) stg.barricadedKeys = [];
    if (Array.isArray(stg.usedStations)) stg.usedStations = [];
    if (Array.isArray(stg.requirements)) {
        stg.requirements.forEach(r => { r.progress = 0; });
    }
}

window.resetPlayerMissionToZero = function (attackerName) {
    window.myStats.timesThrownOut = (window.myStats.timesThrownOut || 0) + 1;
    window.addChaosPoints(CHAOS_RULES.PENALTY_THROWN_OUT, 'PLAYER', `Terastan Atılma Cezası (${attackerName || 'Rakip'})`);
    liveMissionStatusHint = '';

    if (currentMode === 'hybrid' && activeMission && activeMission.stages) {
        activeMission.currentStage = 0;
        activeMission.stages.forEach(resetStageState);
    } else if (currentMode === 'risk' && activeMission) {
        // Risk modunda terastan atılma aktif oda/koruma sayaçlarını sıfırlar, tamamlanmış kıtalar/kontratlar hariç geriletir
        if (activeMission.type === 'RISK_CONTINENT' || activeMission.type === 'RISK_BALCONY_SIEGE') {
            activeMission.rooms.forEach(r => { if (!r.done) r.progress = 0; });
        } else if (activeMission.type === 'RISK_TECH_MONOPOLY' || activeMission.type === 'RISK_EMBARGO') {
            activeMission.holdSec = 0;
        } else if (activeMission.type === 'RISK_SHADOW' && !activeMission.planBActive) {
            activeMission.planBActive = true;
            activeMission.chaosTarget = 350;
        }
    }

    myAlerted80 = false;
    if (alarmTargetType === 'PLAYER') {
        alarmTargetType = null;
        const banner = document.getElementById('alarm-banner');
        if (banner) banner.style.display = 'none';
    }
    updateMissionUI();
};

// Hasar alma -> Kırılgan Kurye Turunu sıfırlar
window.onPlayerDamagedMissionHook = function () {
    if (gameState !== 'PLAYING' || window.isSpectatorMode) return;
    if (currentMode === 'hybrid' && activeMission?.stages) {
        const stg = activeMission.stages[activeMission.currentStage];
        if (stg && stg.type === 'COURIER_TOUR' && stg.progress > 0) {
            stg.progress = 0;
            stg.visitedRooms = [];
            liveMissionStatusHint = '💥 Hasar aldın! Kurye turu 0/4 sıfırlandı!';
            updateMissionUI();
        }
    }
};

// Bayılma -> Oda Hakimiyeti, Kurye Turu, Kesintisiz Seri ve Risk Gölgesi B Planı
window.onPlayerKnockedOutMissionHook = function () {
    if (gameState !== 'PLAYING' || window.isSpectatorMode) return;
    if (currentMode === 'hybrid' && activeMission?.stages) {
        const stg = activeMission.stages[activeMission.currentStage];
        if (stg) {
            if (stg.type === 'ROOM_CONTROL' && stg.progress > 0) {
                stg.progress = 0;
                liveMissionStatusHint = '💫 Bayıldın! Oda Hakimiyeti sıfırlandı!';
            } else if (stg.type === 'COURIER_TOUR' && stg.progress > 0) {
                stg.progress = 0; stg.visitedRooms = [];
                liveMissionStatusHint = '💫 Bayıldın! Kurye Turu sıfırlandı!';
            } else if (stg.resetOnKnockout) {
                resetStageState(stg);
                liveMissionStatusHint = '💫 Bayıldın! Kesintisiz Seri 0\'a döndü!';
            }
        }
    } else if (currentMode === 'risk' && activeMission) {
        if ((activeMission.type === 'RISK_CONTINENT' || activeMission.type === 'RISK_BALCONY_SIEGE') && activeMission.rooms) {
            activeMission.rooms.forEach(r => { if (!r.done) r.progress = 0; });
        } else if (activeMission.type === 'RISK_SHADOW' && !activeMission.planBActive) {
            activeMission.planBActive = true;
            activeMission.chaosTarget = 350;
            liveMissionStatusHint = '⚠️ Bayıldın! B Planı devreye girdi: Hedef 350 Kaos Puanı!';
        }
    }
    updateMissionUI();
};

// Yumruk atma -> Risk Kaosun Gölgesi B Planını tetikler
window.onPlayerPunchedMissionHook = function () {
    if (gameState !== 'PLAYING' || window.isSpectatorMode) return;
    if (currentMode === 'risk' && activeMission && activeMission.type === 'RISK_SHADOW' && !activeMission.planBActive) {
        activeMission.planBActive = true;
        activeMission.chaosTarget = 350;
        liveMissionStatusHint = '👊 Yumruk attın! B Planı aktif: Hedef 350 Kaos Puanı!';
        updateMissionUI();
    }
};

// Başka bir oyuncu/bot terastan atıldığında -> Gizli Bodyguard B Planı kontrolü
window.onTargetThrownOffTerraceHook = function (victimKey, victimName, attackerName) {
    if (gameState !== 'PLAYING' || window.isSpectatorMode) return;
    if (currentMode === 'risk' && activeMission && activeMission.type === 'RISK_BODYGUARD' && !activeMission.planBActive) {
        const matchKey = victimKey && normalizeTR(victimKey) === normalizeTR(activeMission.protectKey);
        const matchName = victimName && normalizeTR(victimName) === normalizeTR(activeMission.protectName);
        if (matchKey || matchName) {
            activeMission.planBActive = true;
            activeMission.revengeProgress = 0;
            liveMissionStatusHint = `🔥 ${activeMission.protectName} atıldı! B PLANI: 2 rakibi Terastan at!`;
            const heldEl = document.getElementById('heldItemText');
            if (heldEl) heldEl.innerText = `🛡️❌ Koruduğun ${activeMission.protectName} terastan atıldı! B PLANI AKTİF: İntikam için 2 rakibi terastan at!`;
            updateMissionUI();
        }
    }
};

function trigger80PercentAlarm(actorName, roomName, targetType, botRef = null, isFromNetwork = false) {
    alarmTargetType = targetType;
    alarmTargetBot = botRef;

    const banner = document.getElementById('alarm-banner');
    if (banner) {
        const phaseTxt = currentMode === 'risk' ? 'RİSK KARTINDA %75+' : 'FINAL AŞAMASINDA (3/3)';
        banner.innerText = `🚨 KIRMIZI ALARM: ${String(actorName).toUpperCase()} ${phaseTxt}! | Bölge: ${roomName} — HEMEN DURDURUN!`;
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
    }, 9500);
}
window.trigger80PercentAlarm = trigger80PercentAlarm;

function triggerMyRedAlarmIfNeeded() {
    if (myAlerted80) return;
    myAlerted80 = true;
    const myRoom = (typeof getRoomInfoAt === 'function' && myActor?.rootGroup)
        ? (getRoomInfoAt(myActor.rootGroup.position.x, myActor.rootGroup.position.z)?.name || 'EV')
        : 'EV';
    trigger80PercentAlarm(myActor?.displayName || 'Oyuncu', myRoom, 'PLAYER', null, false);
}

function finishPlayerVictory(reasonDesc) {
    window.addChaosPoints(CHAOS_RULES.MISSION_COMPLETE, 'PLAYER', 'GÖREV TAMAMLANDI!');
    updateMissionUI();
    const wName = myActor?.displayName || 'Oyuncu';
    emitNet('macBitti', { winnerName: wName, reasonText: reasonDesc });
    endRound(wName, reasonDesc);
}

// ============================================================================
// GÖREV AŞAMASI TAMAMLANMA KONTROLÜ & OLAY KAYDI
// ============================================================================
function isStageDone(stg) {
    if (!stg) return false;
    if (Array.isArray(stg.requirements)) {
        return stg.requirements.every(r => (r.progress || 0) >= r.target);
    }
    return (stg.progress || 0) >= (stg.target || 1);
}

function advanceKarmaStageIfCompleted() {
    if (currentMode !== 'hybrid' || !activeMission?.stages) return;
    const stgIdx = activeMission.currentStage || 0;
    const stg = activeMission.stages[stgIdx];
    if (!isStageDone(stg)) return;

    activeMission.currentStage++;
    liveMissionStatusHint = '';
    window.addChaosPoints(CHAOS_RULES.STAGE_CLEAR, 'PLAYER', `${stgIdx + 1}. Zorlu Aşama Geçildi!`);
    if (typeof playSoundEffect === 'function') playSoundEffect('go');

    if (activeMission.currentStage === 2) {
        triggerMyRedAlarmIfNeeded();
    }

    if (activeMission.currentStage >= 3) {
        finishPlayerVictory(`"${activeMission.title}" 3 aşamalı zorlu karma görevini tamamlayarak maçı kazandı!`);
    }
}

window.registerComboAction = function (actionType, amount = 1, meta = {}) {
    if (gameState !== 'PLAYING' || window.isSpectatorMode) return;
    if (currentMode === 'team') {
        updateMissionUI();
        return;
    }

    // --- RİSK MODU OLAY BAZLI KARTLAR ---
    if (currentMode === 'risk' && activeMission) {
        const m = activeMission;
        if (m.type === 'RISK_BALCONY_SIEGE' && actionType === 'BARRICADE_DOOR') {
            const bKey = meta.doorKey || `door_${m.barricadeCount}`;
            if (!m.barricadedKeys.includes(bKey)) {
                m.barricadedKeys.push(bKey);
                m.barricadeCount = Math.min(m.barricadeTarget, m.barricadedKeys.length);
            }
        } else if (m.type === 'RISK_BODYGUARD' && m.planBActive && actionType === 'TERRACE_THROW') {
            m.revengeProgress = Math.min(m.revengeTarget, (m.revengeProgress || 0) + amount);
            if (m.revengeProgress >= m.revengeTarget) {
                finishPlayerVictory(`"${m.title}" B Planı İntikam görevini tamamlayarak zafere ulaştı!`);
                return;
            }
        } else if (m.type === 'RISK_DOUBLE_CONTRACT') {
            if (!m.planBActive && actionType === 'TERRACE_THROW') {
                const vKey = normalizeTR(meta.targetKey || '');
                const vName = normalizeTR(meta.targetName || '');
                m.targets.forEach(t => {
                    if (!t.done && (normalizeTR(t.key) === vKey || normalizeTR(t.name) === vName)) {
                        t.done = true;
                    }
                });
                const doneCount = m.targets.filter(t => t.done).length;
                if (doneCount === 1) triggerMyRedAlarmIfNeeded();
                if (doneCount >= m.targets.length) {
                    finishPlayerVictory(`"${m.title}" gizli Risk kartındaki iki hedefi de Terastan atarak kazandı!`);
                    return;
                }
            } else if (m.planBActive && actionType === 'TERRACE_FURNITURE') {
                m.furnitureProgress = Math.min(m.furnitureTarget, (m.furnitureProgress || 0) + amount);
                if (m.furnitureProgress >= m.furnitureTarget) {
                    finishPlayerVictory(`"${m.title}" B Planı görevini tamamlayarak kazandı!`);
                    return;
                }
            }
        }
        updateMissionUI();
        return;
    }

    // --- KARMA KAOS 3 AŞAMALI GÖREVLER ---
    if (!activeMission || !activeMission.stages) return;
    const stgIdx = activeMission.currentStage || 0;
    const stg = activeMission.stages[stgIdx];
    if (!stg) return;

    const applyToRequirement = (req) => {
        if (req.type === actionType) {
            req.progress = Math.min(req.target, (req.progress || 0) + amount);
        } else if (req.type === 'SABOTAGE_KNOCKOUT' && actionType === 'KNOCKOUT' && isAnySabotageActive()) {
            req.progress = Math.min(req.target, (req.progress || 0) + amount);
        } else if (req.type === 'SABOTAGE_PLACE_ITEM' && actionType === 'PLACE_ITEM_OTHER_ROOM' && isAnySabotageActive()) {
            req.progress = Math.min(req.target, (req.progress || 0) + amount);
        }
    };

    if (Array.isArray(stg.requirements)) {
        stg.requirements.forEach(applyToRequirement);
    } else if (stg.type === 'DRINK_UNIQUE' && actionType === 'DRINK_TEA') {
        const sKey = meta.stationType || `st_${Date.now()}`;
        if (!stg.usedStations.includes(sKey)) {
            stg.usedStations.push(sKey);
            stg.progress = Math.min(stg.target, stg.usedStations.length);
        }
    } else if (stg.type === 'BARRICADE_DOOR' && actionType === 'BARRICADE_DOOR') {
        const dKey = meta.doorKey || `door_${stg.progress}`;
        if (!stg.barricadedKeys.includes(dKey)) {
            stg.barricadedKeys.push(dKey);
            stg.progress = Math.min(stg.target, stg.barricadedKeys.length);
        }
    } else if (stg.type === 'TERRACE_TARGET' && actionType === 'TERRACE_THROW') {
        const vKey = normalizeTR(meta.targetKey || '');
        const vName = normalizeTR(meta.targetName || '');
        if (normalizeTR(stg.targetKey) === vKey || normalizeTR(stg.targetName) === vName) {
            stg.progress = Math.min(stg.target, (stg.progress || 0) + amount);
        } else {
            liveMissionStatusHint = `⚠️ Yanlış kişi! Hedefin: ${stg.targetName}`;
        }
    } else if (stg.type === actionType) {
        stg.progress = Math.min(stg.target, (stg.progress || 0) + amount);
    }

    advanceKarmaStageIfCompleted();
    updateMissionUI();
};

// ============================================================================
// SÜREKLİ ÇALIŞAN CANLI GÖREV MEKANİKLERİ (oyun.js animate içinden çağrılır)
// ============================================================================
let missionTickAccum = 0;
let prevCourierHeldItem = null;

window.tickMissionMechanics = function (deltaSec) {
    if (gameState !== 'PLAYING' || window.isSpectatorMode || currentMode === 'team') return;
    if (typeof myActor === 'undefined' || !myActor?.rootGroup) return;

    missionTickAccum += deltaSec;
    if (missionTickAccum < 0.25) return;
    const dt = missionTickAccum;
    missionTickAccum = 0;

    const mePos = myActor.rootGroup.position;
    const myRoom = getRoomNormAt(mePos.x, mePos.z);
    const isIncap = (window.myKnockedTimer > 0 || window.playerRespawnTimer > 0 || window.playerIsThrown);

    // ------------------------------------------------------------------------
    // A) KARMA KAOS SÜREKLİ AŞAMALARI
    // ------------------------------------------------------------------------
    if (currentMode === 'hybrid' && activeMission?.stages) {
        const stg = activeMission.stages[activeMission.currentStage];
        if (!stg) return;

        // 1. KIRILGAN KURYE TURU (4 farklı odayı eşya düşürmeden/kaymadan gez)
        if (stg.type === 'COURIER_TOUR') {
            const curItem = typeof heldItem !== 'undefined' ? heldItem : null;
            if (!curItem || isIncap || (typeof mySlipTimer !== 'undefined' && mySlipTimer > 0)) {
                if (stg.progress > 0 && prevCourierHeldItem) {
                    stg.progress = 0;
                    stg.visitedRooms = [];
                    liveMissionStatusHint = '⚠️ Eşyayı bıraktın/kaydın! Kurye turu 0/4 sıfırlandı!';
                } else {
                    liveMissionStatusHint = '📦 Yerden bir eşya al ve 4 farklı odayı gez!';
                }
            } else {
                if (myRoom && myRoom !== 'KORIDOR' && !stg.visitedRooms.includes(myRoom)) {
                    stg.visitedRooms.push(myRoom);
                    stg.progress = Math.min(stg.target, stg.visitedRooms.length);
                    if (typeof playSoundEffect === 'function') playSoundEffect('beep');
                }
                liveMissionStatusHint = `📦 Taşınıyor (${curItem.name}) — Oda: ${stg.progress}/${stg.target}`;
            }
            prevCourierHeldItem = curItem;
        }

        // 2. ÇATIŞMALI ODA HAKİMİYETİ (30 sn — rakip içerideyse durur, çıkarsan sıfırlanır)
        else if (stg.type === 'ROOM_CONTROL') {
            const targetNorm = normalizeTR(stg.roomTarget);
            if (isIncap || myRoom !== targetNorm) {
                if (stg.progress > 0) {
                    stg.progress = 0;
                    liveMissionStatusHint = `⚠️ ${stg.roomTarget} dışına çıktın, sayaç sıfırlandı!`;
                } else {
                    liveMissionStatusHint = `📍 ${stg.roomTarget} odasına gir ve 30 sn tutun!`;
                }
            } else {
                const contested = isEnemyPresentInRoom(targetNorm);
                if (contested) {
                    liveMissionStatusHint = `⚔️ RAKİP İÇERİDE — Sayaç DURDU (${Math.floor(stg.progress)}/${stg.target} sn)!`;
                } else {
                    stg.progress = Math.min(stg.target, (stg.progress || 0) + dt);
                    liveMissionStatusHint = `👑 ${stg.roomTarget} TEMİZ: ${Math.floor(stg.progress)}/${stg.target} sn`;
                }
            }
        }

        // 3. ÇİFTE KIYAMET (Aynı anda 2 sabotaj panosu bozuk)
        else if (stg.type === 'DOUBLE_SABOTAGE') {
            const activeCount = getActiveSabotageCount();
            stg.progress = Math.min(stg.target, activeCount);
            liveMissionStatusHint = activeCount === 1
                ? '⚡ 1/2 Sabotaj aktif! Sönmeden 2. panoyu patlat!'
                : `⚡ Eşzamanlı Aktif Sabotaj: ${activeCount}/${stg.target}`;
        }

        // 4. CANLI GANİMET YIĞINI (3 başka oda eşyası aynı anda Salonda)
        else if (stg.type === 'LOOT_PILE' && typeof worldItems !== 'undefined') {
            const targetNorm = normalizeTR(stg.roomTarget);
            let insideCount = 0;
            worldItems.forEach(it => {
                if (it.isThrown) return;
                const origRoom = getRoomNormAt(it.origX, it.origZ);
                const nowRoom = getRoomNormAt(it.group.position.x, it.group.position.z);
                if (nowRoom === targetNorm && origRoom !== targetNorm) {
                    insideCount++;
                }
            });
            stg.progress = Math.min(stg.target, insideCount);
            liveMissionStatusHint = `🛋️ ${stg.roomTarget} içindeki taşınmış eşya: ${insideCount}/${stg.target}`;
        }

        advanceKarmaStageIfCompleted();
        updateMissionUI();
        return;
    }

    // ------------------------------------------------------------------------
    // B) RİSK MODU SÜREKLİ KART KONTROLLERİ
    // ------------------------------------------------------------------------
    if (currentMode === 'risk' && activeMission) {
        const m = activeMission;

        // 1 & 2. KITA FETHİ (Islak Kanat & Balkon Kuşatması)
        if (m.type === 'RISK_CONTINENT' || m.type === 'RISK_BALCONY_SIEGE') {
            let activeHint = '';
            m.rooms.forEach(r => {
                if (r.done) return;
                if (!isIncap && myRoom === r.norm) {
                    if (isEnemyPresentInRoom(r.norm)) {
                        activeHint = `⚔️ ${r.label} içinde rakip var — Sayaç DURDU (${Math.floor(r.progress)}/${r.target}s)!`;
                    } else {
                        r.progress = Math.min(r.target, r.progress + dt);
                        activeHint = `👑 ${r.label} Hakimiyeti: ${Math.floor(r.progress)}/${r.target}s`;
                        if (r.progress >= r.target) {
                            r.done = true;
                            window.addChaosPoints(CHAOS_RULES.STAGE_CLEAR, 'PLAYER', `${r.label} Fethedildi!`);
                            if (typeof playSoundEffect === 'function') playSoundEffect('go');
                        }
                    }
                } else if (r.progress > 0) {
                    r.progress = Math.max(0, r.progress - dt * 0.6); // Odadan çıkınca yavaşça geri sarar
                }
            });
            liveMissionStatusHint = activeHint || m.rooms.map(r => `${r.done ? '✅' : '⏳'} ${r.label} ${Math.floor(r.progress)}/${r.target}s`).join(' | ');

            const totalTarget = m.rooms.reduce((a, r) => a + r.target, 0) + (m.barricadeTarget ? m.barricadeTarget * 15 : 0);
            const totalNow = m.rooms.reduce((a, r) => a + r.progress, 0) + (m.barricadeCount ? m.barricadeCount * 15 : 0);
            m.pct = Math.min(100, Math.round((totalNow / totalTarget) * 100));

            if (m.pct >= 75) triggerMyRedAlarmIfNeeded();
            const allRoomsDone = m.rooms.every(r => r.done);
            const barDone = !m.barricadeTarget || m.barricadeCount >= m.barricadeTarget;
            if (allRoomsDone && barDone) {
                finishPlayerVictory(`"${m.title}" Risk Gizli Görev Kartını %100 fethederek kazandı!`);
                return;
            }
        }

        // 3. 5 ODA İŞGALCİSİ (5 farklı odada yabancı eşya aynı anda duracak)
        else if (m.type === 'RISK_FIVE_ROOMS' && typeof worldItems !== 'undefined') {
            const occupied = new Set();
            worldItems.forEach(it => {
                if (it.isThrown) return;
                const origR = getRoomNormAt(it.origX, it.origZ);
                const nowR = getRoomNormAt(it.group.position.x, it.group.position.z);
                if (nowR && nowR !== 'KORIDOR' && nowR !== origR) {
                    occupied.add(nowR);
                }
            });
            m.progress = Math.min(m.target, occupied.size);
            m.pct = Math.min(100, Math.round((m.progress / m.target) * 100));
            liveMissionStatusHint = `🚩 İşgal Edilen Odalar: ${m.progress}/${m.target}`;
            if (m.progress >= 4) triggerMyRedAlarmIfNeeded();
            if (m.progress >= m.target) {
                finishPlayerVictory(`"${m.title}" Risk kartıyla 5 farklı odayı aynı anda işgal ederek kazandı!`);
                return;
            }
        }

        // 4. TEKNOLOJİ & GANİMET TEKELİ (3 ağır/elektronik eşyayı hedef odada 15 sn koru)
        else if (m.type === 'RISK_TECH_MONOPOLY' && typeof worldItems !== 'undefined') {
            let count = 0;
            worldItems.forEach(it => {
                if (it.isThrown || !isTechOrHeavyItem(it)) return;
                const origR = getRoomNormAt(it.origX, it.origZ);
                const nowR = getRoomNormAt(it.group.position.x, it.group.position.z);
                if (nowR === m.roomTarget && origR !== m.roomTarget) count++;
            });
            m.itemCount = Math.min(m.itemTarget, count);
            if (m.itemCount >= m.itemTarget) {
                triggerMyRedAlarmIfNeeded();
                m.holdSec = Math.min(m.holdTarget, m.holdSec + dt);
                liveMissionStatusHint = `📺 ${m.roomLabel} DOLDU! Koru: ${Math.floor(m.holdSec)}/${m.holdTarget} sn`;
            } else {
                m.holdSec = 0;
                liveMissionStatusHint = `📺 ${m.roomLabel} içindeki ağır/elektronik eşya: ${m.itemCount}/${m.itemTarget}`;
            }
            m.pct = Math.min(100, Math.round(((m.itemCount / m.itemTarget) * 60) + ((m.holdSec / m.holdTarget) * 40)));
            if (m.holdSec >= m.holdTarget) {
                finishPlayerVictory(`"${m.title}" Risk kartıyla ${m.roomLabel} odasında teknoloji tekeli kurarak kazandı!`);
                return;
            }
        }

        // 5. KITLIK BARONU (En az 3 şifa istasyonu aynı anda devre dışı + 15 sn + 150 puan)
        else if (m.type === 'RISK_EMBARGO' && typeof healStations !== 'undefined') {
            const disabled = healStations.filter(st => st.cooldownTimer > 0 || st.isSabotaged).length;
            m.disabledNow = disabled;
            if (disabled >= m.stationTarget) {
                m.holdSec = Math.min(m.holdTarget, m.holdSec + dt);
                liveMissionStatusHint = `🍵 Ambargo Aktif (${disabled}/4 kapalı): ${Math.floor(m.holdSec)}/${m.holdTarget}s | Kaos: ${myChaosScore}/${m.chaosTarget}`;
            } else {
                m.holdSec = Math.max(0, m.holdSec - dt);
                liveMissionStatusHint = `🍵 Kapalı İstasyon: ${disabled}/${m.stationTarget} | Kaos: ${myChaosScore}/${m.chaosTarget}`;
            }
            m.pct = Math.min(100, Math.round(((m.holdSec / m.holdTarget) * 65) + (Math.min(1, myChaosScore / m.chaosTarget) * 35)));
            if (m.pct >= 75) triggerMyRedAlarmIfNeeded();
            if (m.holdSec >= m.holdTarget && myChaosScore >= m.chaosTarget) {
                finishPlayerVictory(`"${m.title}" Risk kartıyla evde içecek ambargosu ilan ederek kazandı!`);
                return;
            }
        }

        // 6. KAOSUN GÖLGESİ (Yumruksuz/bayılmadan 250 puan; B planı 350)
        else if (m.type === 'RISK_SHADOW') {
            m.pct = Math.min(100, Math.round((myChaosScore / m.chaosTarget) * 100));
            liveMissionStatusHint = m.planBActive
                ? `🔄 B PLANI AKTİF — Kaos Puanı: ${myChaosScore}/${m.chaosTarget}`
                : `🕊️ Yumruksuz/Bayılmadan: ${myChaosScore}/${m.chaosTarget} Kaos Puanı`;
            if (m.pct >= 75) triggerMyRedAlarmIfNeeded();
            if (myChaosScore >= m.chaosTarget) {
                finishPlayerVictory(`"${m.title}" Risk kartını tamamlayarak zafere ulaştı!`);
                return;
            }
        }

        // 7. GİZLİ BODYGUARD
        else if (m.type === 'RISK_BODYGUARD') {
            if (!m.planBActive) {
                m.surviveSec = Math.min(m.surviveTarget, m.surviveSec + dt);
                m.pct = Math.min(100, Math.round(((m.surviveSec / m.surviveTarget) * 65) + (Math.min(1, myChaosScore / m.chaosTarget) * 35)));
                liveMissionStatusHint = `🛡️ ${m.protectName} Güvende: ${Math.floor(m.surviveSec)}/${m.surviveTarget}s | Kaos: ${myChaosScore}/${m.chaosTarget}`;
                if (m.pct >= 75) triggerMyRedAlarmIfNeeded();
                if (m.surviveSec >= m.surviveTarget && myChaosScore >= m.chaosTarget) {
                    finishPlayerVictory(`"${m.title}" kartıyla ${m.protectName} karakterini gizlice koruyup zafere ulaştı!`);
                    return;
                }
            } else {
                m.pct = Math.min(100, Math.round((m.revengeProgress / m.revengeTarget) * 100));
                liveMissionStatusHint = `🔥 B PLANI İNTİKAM: ${m.revengeProgress}/${m.revengeTarget} rakibi Terastan at!`;
            }
        }

        // 8. ÇİFTE KONTRAT (Hedeflerden biri ayrılırsa B Planına geç)
        else if (m.type === 'RISK_DOUBLE_CONTRACT') {
            if (!m.planBActive) {
                const activeOpps = getAllActiveOpponents();
                const missingTarget = m.targets.some(t => !t.done && !activeOpps.some(o => normalizeTR(o.key) === normalizeTR(t.key)));
                if (missingTarget) {
                    m.planBActive = true;
                    liveMissionStatusHint = '🔄 Hedef ayrıldı! B PLANI: 2 ağır mobilyayı Terastan at!';
                } else {
                    const doneC = m.targets.filter(t => t.done).length;
                    m.pct = Math.round((doneC / m.targets.length) * 100);
                    liveMissionStatusHint = m.targets.map(t => `${t.done ? '✅' : '🎯'} ${t.name}`).join('  |  ');
                }
            } else {
                m.pct = Math.round((m.furnitureProgress / m.furnitureTarget) * 100);
                liveMissionStatusHint = `🔄 B PLANI: ${m.furnitureProgress}/${m.furnitureTarget} Ağır Mobilyayı Terastan At`;
            }
        }

        updateMissionUI();
    }
};

// ============================================================================
// GÖREV KARTI ARAYÜZÜ GÜNCELLEMESİ
// ============================================================================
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

    if (!activeMission) return;

    // RİSK MODU UI
    if (currentMode === 'risk') {
        const pct = activeMission.pct || 0;
        if (titleEl) titleEl.innerText = `🗺️ ${activeMission.title}`;
        if (descEl) {
            descEl.innerHTML = `${activeMission.desc}` +
                (liveMissionStatusHint ? `<br><span style="color:#ffb703;font-weight:900;">${liveMissionStatusHint}</span>` : '');
        }
        if (barEl) barEl.style.width = `${pct}%`;
        if (pctEl) pctEl.innerText = `Gizli Risk Kartı İlerlemesi: %${pct}`;
        return;
    }

    // KARMA KAOS 3 AŞAMALI UI
    if (!activeMission.stages) return;
    const stgIdx = activeMission.currentStage || 0;
    if (stgIdx >= 3) {
        if (titleEl) titleEl.innerText = `🏆 ${activeMission.title} (3/3 BİTTİ!)`;
        if (descEl) descEl.innerText = `Tebrikler! Tüm zorlu aşamaları tamamladın!`;
        if (barEl) barEl.style.width = '100%';
        if (pctEl) pctEl.innerText = `3/3 TAMAMLANDI (%100)`;
        return;
    }

    const stg = activeMission.stages[stgIdx];
    let stageRatio = 0;
    let progressLabel = '';

    if (Array.isArray(stg.requirements)) {
        const sumRatios = stg.requirements.reduce((acc, r) => acc + Math.min(1, (r.progress || 0) / r.target), 0);
        stageRatio = sumRatios / stg.requirements.length;
        progressLabel = stg.requirements.map(r => `${r.label}: ${r.progress}/${r.target}`).join(' • ');
    } else {
        const cur = Math.floor(stg.progress || 0);
        stageRatio = Math.min(1, (stg.progress || 0) / (stg.target || 1));
        progressLabel = `${cur} / ${stg.target}`;
    }

    const totalPct = Math.min(100, Math.round(((stgIdx + stageRatio) / 3) * 100));

    if (titleEl) titleEl.innerText = `🎯 ${activeMission.title} [${stgIdx + 1}/3]`;
    if (descEl) {
        descEl.innerHTML = `<b>${stg.title}:</b> ${stg.desc}` +
            (liveMissionStatusHint ? `<br><span style="color:#ffb703;font-weight:900;">${liveMissionStatusHint}</span>` : '');
    }
    if (barEl) barEl.style.width = `${totalPct}%`;
    if (pctEl) pctEl.innerText = `Aşama ${stgIdx + 1}/3 — ${progressLabel} (%${totalPct})`;
}

// ============================================================================
// SABOTAJ / TAMİR DURUMU
// ============================================================================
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

// ============================================================================
// YENİ TUR BAŞLATMA AKIŞI (KARMA KAOS | RİSK MODU | TAKIM SAVAŞI)
// ============================================================================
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
    liveMissionStatusHint = ''; prevCourierHeldItem = null;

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

    window.myStats = { throws: 0, itemHits: 0, sabotages: 0, drinks: 0, knockouts: 0, terraceThrows: 0, furnitureThrows: 0, barricades: 0, timesThrownOut: 0, slips: 0 };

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

    let rawMode = activeMatch?.ayarlar?.oyunModu || document.getElementById('lobbyModeSelect')?.value || 'hybrid';
    if (rawMode !== 'team' && rawMode !== 'risk') rawMode = 'hybrid';
    currentMode = rawMode;

    roundRemainingSeconds = parseInt(activeMatch?.ayarlar?.sure || document.getElementById('lobbyTimeSelect')?.value, 10) || 180;
    document.getElementById('timeDisplay').innerText = formatMMSS(roundRemainingSeconds);

    const cdOverlay = document.getElementById('countdown-overlay');
    const realCount = 1 + Object.keys(remotePlayers || {}).length;
    const botCount = npcBots.length;

    if (currentMode === 'team') {
        const mySockId = window.socket ? window.socket.id : null;
        const myServerData = (activeMatch?.oyuncular && mySockId) ? activeMatch.oyuncular[mySockId] : null;
        const blueNames = [], redNames = [];

        if (activeMatch && myServerData && myServerData.takim) {
            myTeam = myServerData.takim;
            myActor.ringMesh.material.color.setHex(myTeam === 'BLUE' ? 0x00d2ff : 0xff2a36);
            myActor.hud.redraw(100, "", myTeam);
            if (!window.isSpectatorMode) (myTeam === 'BLUE' ? blueNames : redNames).push(`${myActor.displayName} (Sen)`);
            Object.values(remotePlayers || {}).forEach(rp => (rp.team === 'BLUE' ? blueNames : redNames).push(rp.name));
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
    } else if (currentMode === 'risk') {
        myTeam = null;
        myActor.ringMesh.material.color.setHex(0xc084fc);
        myActor.hud.redraw(100);
        document.getElementById('team-score-box').style.display = 'none';

        activeMission = buildRiskSecretCard();
        window.activeMission = activeMission;

        npcBots.forEach((b, i) => {
            b.team = null; b.chaosScore = 0; b.respawnTimer = 0;
            b.actor.rootGroup.visible = true;
            b.missionTitle = `🗺️ Gizli Risk Kartı`;
            b.missionProgress = 0; b.alerted80 = true;
        });

        document.getElementById('mission-header-label').innerText = "🗺️ GİZLİ RİSK GÖREV KARTIN";
        document.getElementById('mission-title').innerText = `🗺️ ${activeMission.title}`;
        document.getElementById('mission-desc').innerHTML = activeMission.desc;
        document.getElementById('sabotage-btn').style.display = 'block';
        document.getElementById('sabotage-btn').innerText = '⚡ PANO KURCALA / TAMİR ET [Q]';
        document.getElementById('mission-card').style.borderColor = '#c084fc';

        document.getElementById('brief-role-tag').innerText = `🗺️ RİSK MODU (GİZLİ KART) | 👤 ${realCount} Oyuncu  🤖 ${botCount} Bot`;
        document.getElementById('brief-role-tag').style.background = '#c084fc';
        document.getElementById('brief-role-tag').style.color = '#0b1320';
        document.getElementById('brief-title').innerText = activeMission.title;
        document.getElementById('brief-desc').innerHTML =
            `<b>Gizli Kartın:</b> ${activeMission.desc}<br><br>` +
            `<span style="color:#ffb703;font-size:12px;">🚨 Kartın %75'e ulaşınca Kırmızı Alarm çalar ve odan ifşa olur! Botlar maçı erken bitiremez.</span>`;
    } else {
        myTeam = null;
        myActor.ringMesh.material.color.setHex(0xffb800);
        myActor.hud.redraw(100);
        document.getElementById('team-score-box').style.display = 'none';

        activeMission = buildHardcoreKarmaMission();
        window.activeMission = activeMission;

        npcBots.forEach((b, i) => {
            b.team = null; b.chaosScore = 0; b.respawnTimer = 0;
            b.actor.rootGroup.visible = true;
            b.missionTitle = BOT_MISSION_NAMES[i % BOT_MISSION_NAMES.length];
            b.missionProgress = 0; b.alerted80 = true;
        });

        document.getElementById('mission-header-label').innerText = "🔥 ZORLU 3 AŞAMALI KARMA GÖREV";
        document.getElementById('mission-title').innerText = `${activeMission.title} [1/3]`;
        document.getElementById('mission-desc').innerHTML = `<b>${activeMission.stages[0].title}:</b> ${activeMission.stages[0].desc}`;
        document.getElementById('sabotage-btn').style.display = 'block';
        document.getElementById('sabotage-btn').innerText = '⚡ PANO KURCALA / TAMİR ET [Q]';
        document.getElementById('mission-card').style.borderColor = '#ffb800';

        document.getElementById('brief-role-tag').innerText = `🔥 KARMA KAOS (ZOR SEVİYE) | 👤 ${realCount} Oyuncu  🤖 ${botCount} Bot`;
        document.getElementById('brief-role-tag').style.background = '#ffb703';
        document.getElementById('brief-role-tag').style.color = '#111';
        document.getElementById('brief-title').innerText = activeMission.title;
        document.getElementById('brief-desc').innerHTML =
            `<b>1)</b> ${activeMission.stages[0].desc}<br>` +
            `<b>2)</b> ${activeMission.stages[1].desc}<br>` +
            `<b>3)</b> ${activeMission.stages[2].desc}<br>` +
            `<span style="color:#ff5a5f;font-size:12px;">⚠️ Terastan atılırsan 10 sn ceza alır ve görevin 0/3 sıfırlanır! Botlar maçı erken bitiremez.</span>`;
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
    if (s.furnitureThrows >= 1) return { text: '🚛 Evden Tahliyeci', color: '#f59e0b' };
    if (s.knockouts >= 3) return { text: '🥊 Ağır Sıklet', color: '#ff9f1c' };
    if (s.sabotages >= 2) return { text: '⚡ Sabotaj Baronu', color: '#a855f7' };
    if (s.drinks >= 3) return { text: '🍵 Kaçak Çay Tiryakisi', color: '#38bdf8' };
    if (s.throws >= 4) return { text: '🪑 Eşya Bombardımanı', color: '#facc15' };
    if (s.timesThrownOut >= 2) return { text: '🪂 Uçan Misafir', color: '#f472b6' };
    if (s.slips >= 2) return { text: '🧼 Buz Patencisi', color: '#67e8f9' };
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
        const myCompleted = currentMode === 'hybrid'
            ? (activeMission && (activeMission.currentStage || 0) >= 3)
            : (currentMode === 'risk' && activeMission && (activeMission.pct || 0) >= 100);
        const myStageLabel = currentMode === 'team'
            ? (myTeam === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım')
            : (currentMode === 'risk'
                ? `${activeMission.title} (%${activeMission.pct || 0})`
                : `${activeMission.title} (${Math.min(3, activeMission.currentStage || 0)}/3)`);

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
            missionLabel: currentMode === 'team' ? (rp.team === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım') : (rp.missionTitle || 'Gizli Görev'),
            completedMission: Boolean(rp.completedMission),
            score: rp.chaosScore || 0,
            sortVal: (rp.chaosScore || 0) + (rp.completedMission ? 10000 : 0),
            stats: {
                throws: rp.stats?.throws || 0, sabotages: rp.stats?.sabotages || 0,
                drinks: rp.stats?.drinks || 0, knockouts: rp.stats?.knockouts || 0,
                terraceThrows: rp.stats?.terraceThrows || 0, furnitureThrows: rp.stats?.furnitureThrows || 0,
                timesThrownOut: rp.stats?.timesThrownOut || 0, slips: rp.stats?.slips || 0
            }
        });
    });

    if (typeof npcBots !== 'undefined') {
        npcBots.forEach((b, idx) => {
            participants.push({
                id: `BOT_${idx}`,
                displayName: `🤖 ${b.name}`,
                isPlayer: false,
                team: b.team,
                missionLabel: currentMode === 'team' ? (b.team === 'BLUE' ? '🔵 Mavi Takım' : '🔴 Kırmızı Takım') : (b.missionTitle || 'Bot Kaos'),
                completedMission: false,
                score: b.chaosScore || 0,
                sortVal: b.chaosScore || 0,
                stats: {
                    throws: b.stats?.throws || 0, sabotages: b.stats?.sabotages || 0,
                    drinks: b.stats?.drinks || 0, knockouts: b.stats?.knockouts || 0,
                    terraceThrows: b.stats?.terraceThrows || 0, furnitureThrows: b.stats?.furnitureThrows || 0,
                    timesThrownOut: b.stats?.timesThrownOut || b.timesThrownOut || 0, slips: b.stats?.slips || 0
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