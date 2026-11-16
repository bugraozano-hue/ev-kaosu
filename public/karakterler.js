// ============================================================================
// MODÜL 2: KARAKTERLER, 3D MODEL ANİMASYONU, 8 SÜPER GÜÇ (ULTİ) VE DÖVÜŞ
// ============================================================================

const CHARACTER_ROSTER = [
    {
        key: 'mertoli', name: 'Mertoli', icon: '📿', title: 'Meclis Fedaisi',
        item: 'Mavi Tesbih & Gündem Klasörü',
        ultName: 'Meclis Dokunulmazlığı', ultDesc: '5 sn Altın Kalkan (Hasar Almaz) + Yakındakileri İter!', ultCd: 15,
        perk: 'Ağır Eşya Taşırken +%15 Hız', color: 0x1d3557
    },
    {
        key: 'siber_sukru', name: 'Siber Şükrü', icon: '⌨️', title: 'Kablo Bükücü',
        item: 'RGB Klavye & Gamepad',
        ultName: 'RGB Siber Şok', ultDesc: 'Elektrik Dalgasıyla Rakipleri Çarpar (-20 HP) & TV\'leri Havaya Fırlatır!', ultCd: 14,
        perk: 'Elektronik Eşya Fırlatma +%20 Güç', color: 0x6a4c93
    },
    {
        key: 'zaffline', name: 'Zaffline', icon: '📸', title: 'Grup Hayaleti (404)',
        item: 'Dev Lens & 404 Yastığı',
        ultName: '404 Flaş & Hayalet', ultDesc: 'Kamera Flaşıyla Rakipleri 3.5 sn Kör Eder + 4 sn Görünmez Hız!', ultCd: 13,
        perk: 'Fayans Zeminde Kaymama Dengesi', color: 0x2a9d8f
    },
    {
        key: 'zabitator_ugur', name: 'Zabıtator Uğur', icon: '📢', title: 'Karpuzcuların Kabusu',
        item: 'Zabıta Megafonu & Karpuz',
        ultName: 'Megafon Şok Dalgası', ultDesc: '"Dağılın Ulan!" Sesiyle 4.5m Çaptaki Herkesi Uçurur (-25 HP)!', ultCd: 14,
        perk: 'Yumruk İtme Gücü +%25', color: 0x457b9d
    },
    {
        key: 'madik_osman', name: 'Madik Osman', icon: '💉', title: 'Madik Baytar',
        item: 'Dev Aşı Şırıngası & Köpek',
        ultName: 'Baytar Aşısı & Köpük', ultDesc: 'Anında +35 HP Aşı Şifası + Yere Kaygan Köpük Tuzağı Bırakır!', ultCd: 15,
        perk: 'Şifa İstasyonlarından +10 Ekstra HP', color: 0x00b4d8
    },
    {
        key: 'berlinyo', name: 'Berlinyo', icon: '🎸', title: 'Solo Forvet',
        item: '8 Numara Forma & Akustik Gitar',
        ultName: 'Forvet Roket Deparı', ultDesc: 'İleri Roket Gibi Atılır, Çarptığı Rakipleri Devirir (-30 HP)!', ultCd: 11,
        perk: 'Koşu Hızı +%10 Avantaj', color: 0xe63946
    },
    {
        key: 'svedoguz', name: 'Svedoğuz', icon: '☕', title: 'Kuzey Kodcusu',
        item: 'FIKA Kahve Kupası & Kod Yastığı',
        ultName: 'Kuzey Buz Fırtınası', ultDesc: 'Kendine +25 HP Verir, Etrafındaki Rakipleri 2.5 sn Dondurur!', ultCd: 14,
        perk: 'Baygınlıktan 1.5 sn Erken Ayılma', color: 0xf4a261
    },
    {
        key: 'yaban_ozan', name: 'Yaban Ozan', icon: '🎤', title: 'Çalıların Efendisi',
        item: 'Tüylü Boom Mikrofon & Maymun',
        ultName: 'Boom Mikrofon Kasırgası', ultDesc: '360° Mikrofon Savurarak Rakipleri (-25 HP) ve Eşyaları Fırlatır!', ultCd: 12,
        perk: 'Eşyaları Uzaktan Kavrama Mesafesi', color: 0xe9c46a
    }
];

const FALLBACK_FILENAMES = {
    'berlinyo': 'gorkem',
    'yaban_ozan': 'ozan',
    'zabitator_ugur': 'ugur'
};

let selectedCharKey = 'zabitator_ugur';

// Lobi Karakter Kartlarını Oluştur
const charGridEl = document.getElementById('char-grid');
if (charGridEl) {
    charGridEl.innerHTML = '';
    CHARACTER_ROSTER.forEach(c => {
        const card = document.createElement('div');
        card.className = 'char-card' + (c.key === selectedCharKey ? ' selected' : '');
        card.innerHTML = `
            <div class="char-card-top">
                <span class="char-name">${c.name}</span>
                <span class="char-icon">${c.icon}</span>
            </div>
            <div class="char-title">${c.title}</div>
            <div class="char-item">🎒 ${c.item}</div>
            <div class="char-ult">🔥 <b>SÜPER [R]:</b> ${c.ultDesc}</div>
            <div class="char-perk">⚡ ${c.perk}</div>
        `;
        card.addEventListener('click', () => {
            document.querySelectorAll('.char-card').forEach(el => el.classList.remove('selected'));
            card.classList.add('selected');
            selectedCharKey = c.key;
        });
        charGridEl.appendChild(card);
    });
}

// Ses Motoru
let audioCtx = null;
function playSoundEffect(type) {
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (type === 'beep') {
            const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
            osc.type = 'sine'; osc.frequency.setValueAtTime(520, audioCtx.currentTime);
            gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.18);
            osc.connect(gain); gain.connect(audioCtx.destination);
            osc.start(); osc.stop(audioCtx.currentTime + 0.2);
        } else if (type === 'go') {
            const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
            osc.type = 'triangle'; osc.frequency.setValueAtTime(880, audioCtx.currentTime);
            gain.gain.setValueAtTime(0.22, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
            osc.connect(gain); gain.connect(audioCtx.destination);
            osc.start(); osc.stop(audioCtx.currentTime + 0.55);
        } else if (type === 'hit') {
            const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
            osc.type = 'square'; osc.frequency.setValueAtTime(160, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(55, audioCtx.currentTime + 0.14);
            gain.gain.setValueAtTime(0.16, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
            osc.connect(gain); gain.connect(audioCtx.destination);
            osc.start(); osc.stop(audioCtx.currentTime + 0.16);
        } else if (type === 'ult') {
            const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
            osc.type = 'sawtooth'; osc.frequency.setValueAtTime(220, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.35);
            gain.gain.setValueAtTime(0.22, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.38);
            osc.connect(gain); gain.connect(audioCtx.destination);
            osc.start(); osc.stop(audioCtx.currentTime + 0.4);
        } else if (type === 'alarm') {
            for (let i = 0; i < 3; i++) {
                const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
                osc.type = 'sawtooth';
                const startT = audioCtx.currentTime + i * 0.28;
                osc.frequency.setValueAtTime(740, startT);
                osc.frequency.linearRampToValueAtTime(440, startT + 0.22);
                gain.gain.setValueAtTime(0.18, startT);
                gain.gain.exponentialRampToValueAtTime(0.001, startT + 0.25);
                osc.connect(gain); gain.connect(audioCtx.destination);
                osc.start(startT); osc.stop(startT + 0.26);
            }
        }
    } catch (e) {}
}

// 3D Karakter Fabrikası
const gltfLoader = new THREE.GLTFLoader();
try {
    const dracoLoader = new THREE.DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.4.3/');
    gltfLoader.setDRACOLoader(dracoLoader);
    if (typeof MeshoptDecoder !== 'undefined') gltfLoader.setMeshoptDecoder(MeshoptDecoder);
} catch (err) {}

function createDynamicHUD(displayName) {
    const canvas = document.createElement('canvas');
    canvas.width = 360; canvas.height = 105;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
    sprite.scale.set(2.65, 0.78, 1); sprite.position.y = FIXED_CHAR_HEIGHT + 0.55;

    function redraw(hp, statusText = "", team = null) {
        ctx.clearRect(0, 0, 360, 105);
        ctx.fillStyle = team === 'BLUE' ? 'rgba(12, 42, 78, 0.92)' : (team === 'RED' ? 'rgba(78, 14, 24, 0.92)' : 'rgba(18, 22, 34, 0.88)');
        ctx.fillRect(10, 6, 340, 42);
        ctx.strokeStyle = hp <= 0 ? '#e63946' : (team === 'BLUE' ? '#48cae4' : (team === 'RED' ? '#ff5a5f' : '#ffb800'));
        ctx.lineWidth = 3; ctx.strokeRect(10, 6, 340, 42);

        const teamPrefix = team === 'BLUE' ? '🔵 ' : (team === 'RED' ? '🔴 ' : '');
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 19px Segoe UI'; ctx.textAlign = 'center';
        ctx.fillText(statusText ? `${teamPrefix}${displayName} (${statusText})` : `${teamPrefix}${displayName}`, 180, 34);

        ctx.fillStyle = '#222'; ctx.fillRect(55, 56, 250, 22);
        const pct = Math.max(0, Math.min(100, hp));
        ctx.fillStyle = pct > 50 ? '#52b788' : (pct > 25 ? '#ffb703' : '#e63946');
        ctx.fillRect(58, 59, (244 * pct) / 100, 16);
        ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.strokeRect(55, 56, 250, 22);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Segoe UI';
        ctx.fillText(`${Math.ceil(pct)} HP`, 180, 72);
        tex.needsUpdate = true;
    }
    redraw(100);
    return { sprite, redraw };
}

function createDizzyStarsGroup() {
    const g = new THREE.Group();
    const starMat = new THREE.MeshStandardMaterial({ color: 0xffb703, emissive: 0xffb703, emissiveIntensity: 0.4 });
    for (let i = 0; i < 4; i++) {
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), starMat);
        const angle = (i / 4) * Math.PI * 2;
        s.position.set(Math.cos(angle) * 0.62, 0, Math.sin(angle) * 0.62);
        g.add(s);
    }
    g.position.y = FIXED_CHAR_HEIGHT + 0.15; g.visible = false;
    return g;
}

function createRiggedActor(fileKey, displayName, fallbackColor = 0x3a86ff) {
    const rootGroup = new THREE.Group();
    const bodyPostureGroup = new THREE.Group(); rootGroup.add(bodyPostureGroup);
    const modelHolder = new THREE.Group(); bodyPostureGroup.add(modelHolder);
    const hud = createDynamicHUD(displayName); rootGroup.add(hud.sprite);
    const dizzyStars = createDizzyStarsGroup(); rootGroup.add(dizzyStars);

    const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.44, 0.58, 24),
        new THREE.MeshBasicMaterial({ color: 0xffb800, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    ringMesh.rotation.x = -Math.PI / 2; ringMesh.position.y = 0.025;
    rootGroup.add(ringMesh);

    const shieldMesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.15, 20, 20),
        new THREE.MeshBasicMaterial({ color: 0xffb703, wireframe: true, transparent: true, opacity: 0.55 })
    );
    shieldMesh.position.y = 1.05; shieldMesh.visible = false;
    rootGroup.add(shieldMesh);

    const fallbackGroup = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 1.05, 16), new THREE.MeshStandardMaterial({ color: fallbackColor, roughness: 0.7 }));
    body.position.y = 0.52; body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 16), new THREE.MeshStandardMaterial({ color: 0xe0ac69, roughness: 0.7 }));
    head.position.y = 1.42; head.castShadow = true;
    fallbackGroup.add(body); fallbackGroup.add(head); modelHolder.add(fallbackGroup);

    const actor = {
        fileKey, displayName, rootGroup, bodyPostureGroup, modelHolder, hud, dizzyStars, ringMesh, shieldMesh,
        deformables: [], baseHeight: FIXED_CHAR_HEIGHT, walkPhase: Math.random() * 10,
        walkIntensity: 0, armRaiseRatio: 0, pickupBendTimer: 0, punchTimer: 0, spinTimer: 0, isLimp: false
    };

    function processGLTF(gltf) {
        try {
            const rawModel = gltf.scene;
            rawModel.position.set(0, 0, 0); rawModel.rotation.set(0, 0, 0); rawModel.scale.set(1, 1, 1);
            rawModel.updateMatrixWorld(true);
            let gMinX = Infinity, gMaxX = -Infinity, gMinY = Infinity, gMaxY = -Infinity, gMinZ = Infinity, gMaxZ = -Infinity;
            const meshes = [];
            rawModel.traverse(c => { if (c.isMesh && c.geometry && c.geometry.attributes.position) meshes.push(c); });
            if (meshes.length === 0) return;

            meshes.forEach(mesh => {
                mesh.geometry = mesh.geometry.clone(); mesh.geometry.applyMatrix4(mesh.matrixWorld);
                mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); mesh.scale.set(1, 1, 1);
                const pos = mesh.geometry.attributes.position;
                for (let i = 0; i < pos.count; i++) {
                    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
                    if (x < gMinX) gMinX = x; if (x > gMaxX) gMaxX = x;
                    if (y < gMinY) gMinY = y; if (y > gMaxY) gMaxY = y;
                    if (z < gMinZ) gMinZ = z; if (z > gMaxZ) gMaxZ = z;
                }
            });

            const centerX = (gMinX + gMaxX) / 2, centerZ = (gMinZ + gMaxZ) / 2, bottomY = gMinY;
            const totalW = (gMaxX - gMinX) || 1, totalH = (gMaxY - gMinY) || 1;
            actor.baseHeight = totalH;
            modelHolder.remove(fallbackGroup);

            meshes.forEach(mesh => {
                mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
                const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                mats.forEach(m => {
                    if (!m) return;
                    if (m.metalness !== undefined) m.metalness = 0.0;
                    if (m.roughness !== undefined) m.roughness = 0.65;
                    if (m.map) m.map.encoding = THREE.sRGBEncoding;
                    m.needsUpdate = true;
                });
                const posAttr = mesh.geometry.attributes.position;
                for (let i = 0; i < posAttr.count; i++) {
                    posAttr.setXYZ(i, posAttr.getX(i) - centerX, posAttr.getY(i) - bottomY, posAttr.getZ(i) - centerZ);
                }
                posAttr.needsUpdate = true;
                mesh.geometry.computeBoundingBox(); mesh.geometry.computeBoundingSphere();
                const orig = new Float32Array(posAttr.array.length); orig.set(posAttr.array);
                modelHolder.add(mesh);
                actor.deformables.push({ posAttr, orig, height: totalH, width: totalW });
            });

            const s = FIXED_CHAR_HEIGHT / actor.baseHeight;
            modelHolder.scale.set(s, s, s);
        } catch (err) {}
    }

    gltfLoader.load(`/models/${fileKey}.glb`, processGLTF, undefined, () => {
        const altKey = FALLBACK_FILENAMES[fileKey];
        if (altKey) gltfLoader.load(`/models/${altKey}.glb`, processGLTF, undefined, () => {});
    });

    return actor;
}

function animateActorVertices(actor, breathTime) {
    if (actor.deformables.length === 0) return;
    const sinW = Math.sin(actor.walkPhase), cosW = Math.cos(actor.walkPhase);
    const wInt = actor.walkIntensity, carryRaise = actor.armRaiseRatio;
    const punchAmt = actor.punchTimer > 0 ? Math.sin((actor.punchTimer / 14) * Math.PI) : 0;

    actor.deformables.forEach(item => {
        const { posAttr, orig, height, width } = item;
        const arr = posAttr.array, count = posAttr.count;
        const hipY = height * 0.28, neckY = height * 0.58, shoulderOutX = width * 0.14;

        for (let i = 0; i < count; i++) {
            const idx = i * 3;
            let x = orig[idx], y = orig[idx + 1], z = orig[idx + 2];
            const absX = Math.abs(x), side = x >= 0 ? 1 : -1;

            if (actor.isLimp) {
                const distFromBelly = Math.abs(y - height * 0.42) / (height * 0.58);
                const droopAmount = distFromBelly * distFromBelly * height * 0.26;
                z -= droopAmount + Math.sin(breathTime * 8 + y * 2) * height * 0.035 * distFromBelly;
                x += Math.cos(breathTime * 6) * height * 0.025 * distFromBelly;
                arr[idx] = x; arr[idx + 1] = y; arr[idx + 2] = z;
                continue;
            }

            if (y > hipY && y < neckY && absX > shoulderOutX) {
                const armFactor = Math.min(1, (absX - shoulderOutX) / (width * 0.34));
                if (carryRaise > 0.01) {
                    y += carryRaise * armFactor * height * 0.28;
                    z += carryRaise * armFactor * height * 0.20;
                    x -= side * carryRaise * armFactor * width * 0.08;
                } else {
                    z += sinW * side * wInt * FIXED_STRIDE * height * 0.16 * armFactor;
                }
                if (punchAmt > 0) {
                    z += punchAmt * armFactor * height * 0.32;
                    y += punchAmt * armFactor * height * 0.1;
                }
            } else if (y < hipY) {
                const legFactor = Math.min(1, (hipY - y) / (height * 0.28));
                const legSide = Math.max(-1, Math.min(1, x / (width * 0.08)));
                z += -sinW * legSide * wInt * FIXED_STRIDE * height * 0.25 * legFactor;
                y += Math.max(0, cosW * legSide) * wInt * FIXED_STRIDE * height * 0.13 * legFactor;
            } else if (y >= neckY) {
                const headFactor = (y - neckY) / (height * 0.42);
                y += Math.sin(breathTime * 3.0) * height * 0.007 * headFactor;
            }
            arr[idx] = x; arr[idx + 1] = y; arr[idx + 2] = z;
        }
        posAttr.needsUpdate = true;
    });
}

// Oyuncu ve Botların Başlangıç Değişkenleri
let myActor = createRiggedActor('zabitator_ugur', 'Zabıtator Uğur', 0x457b9d);
myActor.rootGroup.position.set(2, 0, 3);
scene.add(myActor.rootGroup);

let myHp = 100, mySpeedBoostTimer = 0, mySlipTimer = 0, myPuddleCooldown = 0, myHitCooldown = 0;
let myUltCooldown = 0, myShieldTimer = 0, myDashTimer = 0;
let lastMoveDir = { x: 0, z: 1 };
let carriedBot = null;
let isRunning = false;
let velX = 0, velZ = 0;

const npcBots = [];
const SPAWN_POINTS = [
    { x: 7,   z: -12 },
    { x: -15, z: 11  },
    { x: 2.5, z: 6.5 },
    { x: 16,  z: -2  },
    { x: -3,  z: 2.5 },
    { x: -15, z: 4   },
    { x: -2,  z: -4  }
];

function rebuildActorsForSelectedCharacter() {
    const myInfo = CHARACTER_ROSTER.find(c => c.key === selectedCharKey) || CHARACTER_ROSTER[0];
    scene.remove(myActor.rootGroup);
    myActor = createRiggedActor(myInfo.key, myInfo.name, myInfo.color);
    myActor.rootGroup.position.set(2, 0, 3);
    scene.add(myActor.rootGroup);

    npcBots.forEach(b => scene.remove(b.actor.rootGroup));
    npcBots.length = 0;

    const remainingChars = CHARACTER_ROSTER.filter(c => c.key !== selectedCharKey);
    remainingChars.forEach((c, idx) => {
        const sp = SPAWN_POINTS[idx % SPAWN_POINTS.length];
        const botActor = createRiggedActor(c.key, c.name, c.color);
        botActor.rootGroup.position.set(sp.x, 0, sp.z);
        scene.add(botActor.rootGroup);
        npcBots.push({
            key: c.key, name: c.name, color: c.color,
            origX: sp.x, origZ: sp.z,
            actor: botActor, hp: 100, team: null,
            vx: (Math.random() - 0.5) * 0.06, vz: (Math.random() - 0.5) * 0.06,
            knockbackVx: 0, knockbackVz: 0, staggerTimer: 0, knockedTimer: 0,
            hitCooldown: 0, puddleCooldown: 0, attackCooldown: 90 + idx * 25,
            ultCooldown: 240 + idx * 50, shieldTimer: 0,
            heldItem: null, isThrownBot: false,
            throwVx: 0, throwVy: 0, throwVz: 0, timer: 50 + idx * 20,
            missionTitle: '', missionProgress: 0, alerted80: false, eliminations: 0
        });
    });
}
rebuildActorsForSelectedCharacter();

function areTeammates(teamA, teamB) {
    return currentMode === 'team' && teamA && teamB && teamA === teamB;
}

function damagePlayer(dmgAmount, pushDirX, pushDirZ, attackerName) {
    if (myHitCooldown > 0 || myShieldTimer > 0 || gameState !== 'PLAYING') return;
    myHitCooldown = 35;
    myHp = Math.max(10, myHp - dmgAmount);
    velX = pushDirX * 0.28;
    velZ = pushDirZ * 0.28;
    playSoundEffect('hit');

    const flash = document.getElementById('damage-flash');
    flash.style.boxShadow = 'inset 0 0 90px rgba(230, 57, 70, 0.85)';
    setTimeout(() => { flash.style.boxShadow = 'inset 0 0 80px rgba(230, 57, 70, 0)'; }, 220);

    myActor.hud.redraw(myHp, myHp <= 40 ? "🍵 ÇAYA KOŞ!" : `-${dmgAmount} HP!`, myTeam);
    document.getElementById('heldItemText').innerText = `💥 ${attackerName} sana saldırdı (-${dmgAmount} HP)! Canın: ${myHp} HP`;
}

function damageBot(bot, dmgAmount, pushDirX, pushDirZ, hitSourceLabel, attackerTeam = null) {
    if (bot.knockedTimer > 0 || bot.hitCooldown > 0 || bot.shieldTimer > 0) return;
    if (areTeammates(attackerTeam, bot.team)) return;

    if (bot.heldItem) {
        bot.heldItem.group.position.set(bot.actor.rootGroup.position.x, 0, bot.actor.rootGroup.position.z);
        bot.heldItem = null;
    }

    bot.hp = Math.max(0, bot.hp - dmgAmount);
    bot.hitCooldown = 24;
    playSoundEffect('hit');

    const pushForce = dmgAmount >= 35 ? 0.38 : 0.24;
    bot.knockbackVx = pushDirX * pushForce;
    bot.knockbackVz = pushDirZ * pushForce;

    if (bot.hp <= 0) {
        bot.knockedTimer = 480;
        bot.staggerTimer = 0;
        bot.actor.dizzyStars.visible = true;
        bot.actor.hud.redraw(0, "BAYGIN 8.0s", bot.team);
        document.getElementById('heldItemText').innerText = `💥 ${bot.name} BAYILDI! (Hemen Omuzla ve Teras'tan At!)`;
    } else {
        bot.staggerTimer = dmgAmount >= 25 ? 32 : 16;
        bot.actor.hud.redraw(bot.hp, bot.hp <= 65 ? "🍵 ÇAYA KOŞUYOR!" : "SARSILDI!", bot.team);
        document.getElementById('heldItemText').innerText = `👊 ${hitSourceLabel} -> ${bot.name} -${dmgAmount} HP! (Kalan: ${bot.hp} HP)`;
    }
}

// 8 Karakterin Aktif Süper Güç (Ulti) Motoru
function executeCharacterUltimate(isPlayer, botRef = null) {
    const charKey = isPlayer ? selectedCharKey : botRef.key;
    const actor = isPlayer ? myActor : botRef.actor;
    const pos = actor.rootGroup.position;
    const team = isPlayer ? myTeam : botRef.team;
    const charInfo = CHARACTER_ROSTER.find(c => c.key === charKey) || CHARACTER_ROSTER[0];

    playSoundEffect('ult');
    actor.punchTimer = 18;

    function affectNearbyEnemies(radius, dmg, pushMult, staggerFrames, statusLabel) {
        if (!isPlayer && !areTeammates(team, myTeam)) {
            const dx = myActor.rootGroup.position.x - pos.x;
            const dz = myActor.rootGroup.position.z - pos.z;
            const d = Math.hypot(dx, dz);
            if (d < radius && d > 0.01) {
                damagePlayer(Math.round(dmg * 0.7), (dx / d) * pushMult, (dz / d) * pushMult, `${charInfo.name} (${charInfo.ultName})`);
            }
        }
        npcBots.forEach(other => {
            if (other === botRef || other === carriedBot || areTeammates(team, other.team)) return;
            const dx = other.actor.rootGroup.position.x - pos.x;
            const dz = other.actor.rootGroup.position.z - pos.z;
            const d = Math.hypot(dx, dz);
            if (d < radius && d > 0.01) {
                damageBot(other, dmg, (dx / d) * pushMult, (dz / d) * pushMult, charInfo.ultName, team);
                if (staggerFrames > other.staggerTimer) {
                    other.staggerTimer = staggerFrames;
                    other.actor.hud.redraw(other.hp, statusLabel, other.team);
                }
            }
        });
    }

    if (charKey === 'zabitator_ugur') {
        spawnHealVisualEffect(pos.x, pos.z, 0xffb703, 1.12, 1.4);
        spawnHealVisualEffect(pos.x, pos.z, 0xe63946, 1.09, 1.0);
        affectNearbyEnemies(4.8, 26, 1.75, 55, "MEGAFON ŞOKU! 📢");
        if (isPlayer) document.getElementById('heldItemText').innerText = `📢 MEGAFON ŞOK DALGASI: "DAĞILIN ULAN!" Etrafındaki herkes uçtu!`;
    } else if (charKey === 'mertoli') {
        if (isPlayer) myShieldTimer = 300;
        else botRef.shieldTimer = 300;
        actor.shieldMesh.material.color.setHex(0xffb703);
        actor.shieldMesh.visible = true;
        spawnHealVisualEffect(pos.x, pos.z, 0xffb703, 1.08, 1.1);
        affectNearbyEnemies(3.6, 15, 1.5, 40, "GÜNDEM DIŞI! 📿");
        if (isPlayer) document.getElementById('heldItemText').innerText = `📿 MECLİS DOKUNULMAZLIĞI: 5 Saniye Altın Kalkan Aktif!`;
    } else if (charKey === 'siber_sukru') {
        spawnHealVisualEffect(pos.x, pos.z, 0x00f5d4, 1.11, 1.3);
        affectNearbyEnemies(4.4, 22, 1.2, 80, "SİBER ŞOK! ⚡");
        worldItems.forEach(it => {
            if (it.isTech && it !== heldItem && Math.hypot(it.group.position.x - pos.x, it.group.position.z - pos.z) < 7.5) {
                it.vx = (Math.random() - 0.5) * 0.5; it.vz = (Math.random() - 0.5) * 0.5; it.vy = 0.26;
                it.isThrown = true; it.thrownBy = isPlayer ? 'PLAYER' : botRef;
            }
        });
        if (isPlayer) document.getElementById('heldItemText').innerText = `⌨️ RGB SİBER ŞOK: Rakipler çarpıldı ve elektronik eşyalar havaya fırladı!`;
    } else if (charKey === 'zaffline') {
        spawnHealVisualEffect(pos.x, pos.z, 0xffffff, 1.14, 1.5);
        affectNearbyEnemies(4.5, 12, 0.8, 120, "FLAŞ KÖRÜ! 📸");
        if (isPlayer) {
            mySpeedBoostTimer = 240; myShieldTimer = 180;
            actor.shieldMesh.material.color.setHex(0x90e0ef); actor.shieldMesh.visible = true;
            document.getElementById('heldItemText').innerText = `📸 404 HAYALET FLAŞI: Rakipler kör oldu, 4 sn Hayalet Hızı kazandın!`;
        }
    } else if (charKey === 'madik_osman') {
        if (isPlayer) {
            myHp = Math.min(100, myHp + 35); myActor.hud.redraw(myHp, "+35 HP AŞI! 💉", myTeam);
        } else {
            botRef.hp = Math.min(100, botRef.hp + 35); botRef.actor.hud.redraw(botRef.hp, "+35 HP AŞI! 💉", botRef.team);
        }
        addWaterPuddle(pos.x, pos.z, 1.45, "Madik Osman'ın Köpük Tuzağı");
        spawnHealVisualEffect(pos.x, pos.z, 0x00d2ff, 1.07, 1.1);
        if (isPlayer) document.getElementById('heldItemText').innerText = `💉 BAYTAR AŞISI: +35 HP Şifa Aldın ve Yere Kaygan Köpük Tuzağı Bıraktın!`;
    } else if (charKey === 'berlinyo') {
        spawnHealVisualEffect(pos.x, pos.z, 0xe63946, 1.09, 1.1);
        if (isPlayer) {
            myDashTimer = 22; mySpeedBoostTimer = 120;
            velX = lastMoveDir.x * 0.42; velZ = lastMoveDir.z * 0.42;
            document.getElementById('heldItemText').innerText = `🎸 FORVET DEPARI: Berlinyo roket gibi ileri atıldı!`;
        } else {
            botRef.vx *= 2.8; botRef.vz *= 2.8;
        }
        affectNearbyEnemies(3.4, 30, 1.6, 50, "OMUZ DARBESİ! 🎸");
    } else if (charKey === 'svedoguz') {
        if (isPlayer) {
            myHp = Math.min(100, myHp + 25); mySpeedBoostTimer = 150;
            myActor.hud.redraw(myHp, "FIKA GÜCÜ! ☕", myTeam);
        } else {
            botRef.hp = Math.min(100, botRef.hp + 25);
        }
        spawnHealVisualEffect(pos.x, pos.z, 0x48cae4, 1.11, 1.3);
        affectNearbyEnemies(4.3, 18, 0.5, 140, "DONDU! ❄️");
        if (isPlayer) document.getElementById('heldItemText').innerText = `☕ KUZEY FIRTINASI: +25 HP Kahve Keyfi & Rakipler Soğuktan Dondu!`;
    } else if (charKey === 'yaban_ozan') {
        actor.spinTimer = 26;
        spawnHealVisualEffect(pos.x, pos.z, 0xe9c46a, 1.12, 1.4);
        affectNearbyEnemies(4.4, 26, 1.65, 55, "MİKROFON DARBESİ! 🎤");
        worldItems.forEach(it => {
            if (it !== heldItem && Math.hypot(it.group.position.x - pos.x, it.group.position.z - pos.z) < 4.5) {
                const dx = it.group.position.x - pos.x, dz = it.group.position.z - pos.z;
                const d = Math.hypot(dx, dz) || 1;
                it.vx = (dx / d) * 0.45; it.vz = (dz / d) * 0.45; it.vy = 0.22;
                it.isThrown = true; it.thrownBy = isPlayer ? 'PLAYER' : botRef;
            }
        });
        if (isPlayer) document.getElementById('heldItemText').innerText = `🎤 BOOM MİKROFON KASIRGASI: Etrafındaki tüm rakipler ve eşyalar savruldu!`;
    }
}

function handleMySuperPower() {
    if (gameState !== 'PLAYING' || mySlipTimer > 0) return;
    if (myUltCooldown > 0) {
        document.getElementById('heldItemText').innerText = `⏳ Süper Gücün Doluyor: ${Math.ceil(myUltCooldown / 60)} saniye kaldı!`;
        return;
    }
    const myInfo = CHARACTER_ROSTER.find(c => c.key === selectedCharKey) || CHARACTER_ROSTER[0];
    myUltCooldown = myInfo.ultCd * 60;
    executeCharacterUltimate(true, null);
    updateSuperButtonUI();
}

function updateSuperButtonUI() {
    const btn = document.getElementById('btn-super');
    const sub = document.getElementById('super-btn-sub');
    if (!btn || !sub) return;
    if (myUltCooldown > 0) {
        btn.style.filter = 'grayscale(0.75)';
        sub.innerText = `⏳ ${Math.ceil(myUltCooldown / 60)}s`;
    } else {
        btn.style.filter = 'none';
        sub.innerText = `Hazır [R]`;
    }
}

function syncActionButtonsUI() {
    const btnTut = document.getElementById('btn-tut');
    const btnBirak = document.getElementById('btn-birak');
    if (!btnTut || !btnBirak) return;
    if (heldItem || carriedBot) {
        btnTut.style.background = 'radial-gradient(circle at 35% 30%, #ff5a5f, #d90429)';
        btnTut.innerHTML = `🚀 FIRLAT<br><span style="font-size:11px;">Uzağa [E]</span>`;
        btnBirak.style.display = 'flex';
        placementPreview.visible = true;
    } else {
        btnTut.style.background = 'radial-gradient(circle at 35% 30%, #80ed99, #2b9348)';
        btnTut.innerHTML = `TUT<br><span style="font-size:11px;">Al [E]</span>`;
        btnBirak.style.display = 'none';
        placementPreview.visible = false;
    }
}

function getPlacementTarget() {
    const mePos = myActor.rootGroup.position;
    const meRot = myActor.rootGroup.rotation.y;
    let targetX = mePos.x + Math.sin(meRot) * 1.45;
    let targetZ = mePos.z + Math.cos(meRot) * 1.45;
    let targetRotY = meRot;
    let snappedToDoor = false;

    for (const d of doors) {
        if (Math.hypot(targetX - d.centerX, targetZ - d.centerZ) < 1.65) {
            targetX = d.centerX; targetZ = d.centerZ;
            targetRotY = d.isVertical ? Math.PI / 2 : 0;
            snappedToDoor = true;
            break;
        }
    }
    return { x: targetX, z: targetZ, rotY: targetRotY, snappedToDoor };
}

function handleYereDizBirak() {
    if (gameState !== 'PLAYING' || mySlipTimer > 0) return;
    const target = getPlacementTarget();

    if (carriedBot) {
        carriedBot.actor.isLimp = false;
        carriedBot.actor.rootGroup.position.set(target.x, 0, target.z);
        carriedBot.actor.bodyPostureGroup.rotation.set(0, 0, 0);
        carriedBot.actor.modelHolder.position.set(0, 0, 0);
        document.getElementById('heldItemText').innerText = `📦 ${carriedBot.name} yavaşça yere bırakıldı.`;
        carriedBot = null;
        syncActionButtonsUI();
        return;
    }

    if (heldItem) {
        myActor.pickupBendTimer = 14;
        heldItem.group.position.set(target.x, 0, target.z);
        heldItem.group.rotation.set(0, target.rotY, 0);
        heldItem.vx = 0; heldItem.vy = 0; heldItem.vz = 0;
        heldItem.isThrown = false;
        heldItem.isBarricade = (heldItem.weight === 'heavy' || heldItem.weight === 'medium');

        spawnHealVisualEffect(target.x, target.z, target.snappedToDoor ? 0xffb800 : 0x80ed99);
        document.getElementById('heldItemText').innerText = target.snappedToDoor
            ? `🚧 KAPI BARİKATI KURULDU: ${heldItem.name} kapı girişine kilitlendi!`
            : `📦 ${heldItem.name} düzgünce yere dizildi!`;

        heldItem = null;
        syncActionButtonsUI();
        updateMissionUI();
    }
}

function handleTutFirlat() {
    if (gameState !== 'PLAYING' || mySlipTimer > 0) return;
    const mePos = myActor.rootGroup.position;

    if (carriedBot) {
        myActor.punchTimer = 16;
        carriedBot.actor.isLimp = false;
        carriedBot.isThrownBot = true;
        carriedBot.throwVx = lastMoveDir.x * 0.46;
        carriedBot.throwVz = lastMoveDir.z * 0.46;
        carriedBot.throwVy = 0.24;
        carriedBot.actor.rootGroup.position.set(
            mePos.x + lastMoveDir.x * 0.9,
            mePos.y + FIXED_CHAR_HEIGHT * 0.65,
            mePos.z + lastMoveDir.z * 0.9
        );
        document.getElementById('heldItemText').innerText = `🚀 ${carriedBot.name} HAVAYA FIRLATILDI!`;
        carriedBot = null;
        syncActionButtonsUI();
        return;
    }

    if (heldItem) {
        myActor.punchTimer = 14;
        const power = heldItem.weight === 'heavy' ? 0.38 : (heldItem.weight === 'medium' ? 0.52 : 0.65);
        heldItem.vx = lastMoveDir.x * power;
        heldItem.vz = lastMoveDir.z * power;
        heldItem.vy = 0.18;
        heldItem.isThrown = true;
        heldItem.thrownBy = 'PLAYER';
        heldItem.isBarricade = false;
        heldItem.group.rotation.set(0, 0, 0);
        heldItem = null;
        document.getElementById('heldItemText').innerText = "Elin Boş";
        syncActionButtonsUI();
        return;
    }

    for (const bot of npcBots) {
        if (bot.knockedTimer > 0 && !bot.isThrownBot) {
            const d = Math.hypot(mePos.x - bot.actor.rootGroup.position.x, mePos.z - bot.actor.rootGroup.position.z);
            if (d < 2.6) {
                carriedBot = bot;
                carriedBot.actor.isLimp = true;
                myActor.pickupBendTimer = 18;
                document.getElementById('heldItemText').innerText = `🔥 Omuzunda: ${bot.name} ([🚀 FIRLAT] ile Uçur veya [📦 DİZ] ile Bırak)`;
                syncActionButtonsUI();
                return;
            }
        }
    }

    const grabRange = selectedCharKey === 'yaban_ozan' ? 3.5 : 2.8;
    let closest = null, minDist = grabRange;
    worldItems.forEach(item => {
        if (item.isThrown) return;
        if (npcBots.some(b => b.heldItem === item)) return;
        const d = Math.hypot(mePos.x - item.group.position.x, mePos.z - item.group.position.z);
        if (d < minDist) { minDist = d; closest = item; }
    });

    if (closest) {
        const dx = closest.group.position.x - mePos.x;
        const dz = closest.group.position.z - mePos.z;
        if (Math.hypot(dx, dz) > 0.05) {
            myActor.rootGroup.rotation.y = Math.atan2(dx, dz);
            lastMoveDir = { x: dx / Math.hypot(dx, dz), z: dz / Math.hypot(dx, dz) };
        }
        heldItem = closest;
        heldItem.isBarricade = false;
        heldItem.liftProgress = 0;
        myActor.pickupBendTimer = 18;
        document.getElementById('heldItemText').innerText = `Ellerinde: ${closest.name} ([🚀 FIRLAT] veya [📦 DİZ / BIRAK])`;
        syncActionButtonsUI();
    }
}

function handleVur() {
    if (gameState !== 'PLAYING' || mySlipTimer > 0) return;
    myActor.punchTimer = 14;
    const mePos = myActor.rootGroup.position;

    npcBots.forEach(bot => {
        const dx = bot.actor.rootGroup.position.x - mePos.x;
        const dz = bot.actor.rootGroup.position.z - mePos.z;
        const d = Math.hypot(dx, dz);
        if (d < 2.6 && d > 0.001) {
            damageBot(bot, 22, dx / d, dz / d, "Yumruk", myTeam);
        }
    });
}

function getSmartNextPoint(bx, bz, targetX, targetZ, targetRoomName) {
    const botRoom = getRoomInfoAt(bx, bz).name;
    if (botRoom === targetRoomName) return { x: targetX, z: targetZ };

    if (bz < -6.2) {
        if (bx < -6) return { x: -14.0, z: -4.2 };
        if (bx < 4)  return { x: -1.0,  z: -4.2 };
        return { x: 8.0, z: -4.2 };
    }
    if (bz > 10.2 && bx < -8.2) return { x: -7.0, z: 11.0 };
    if (bx < -8.2 && bz >= -2.0) return { x: -7.0, z: 4.0 };
    if (bx > 12.2 && targetRoomName !== "MUTFAK") return { x: 10.5, z: 2.0 };

    if (targetRoomName === "BANYO") {
        if (bz > -1.8) return { x: 2.0, z: -3.5 };
        return { x: -1.0, z: -7.5 };
    }
    if (targetRoomName === "YATAK ODASI") {
        if (bz > -1.8) return { x: 2.0, z: -3.5 };
        return { x: -14.0, z: -7.5 };
    }
    if (targetRoomName === "ÇAMAŞIR ODASI") {
        if (bz > -1.8) return { x: 2.0, z: -3.5 };
        return { x: 8.0, z: -7.5 };
    }
    if (targetRoomName === "MUTFAK") {
        if (bz < -2.2) return { x: 2.0, z: -1.0 };
        return { x: 13.5, z: 2.0 };
    }
    if (targetRoomName === "OYUN ODASI") {
        if (bz < -2.2) return { x: -15.0, z: -1.0 };
        return { x: -9.5, z: 4.0 };
    }
    if (targetRoomName === "KIŞ BAHÇESİ") {
        if (bz < -2.2) return { x: 2.0, z: 2.0 };
        return { x: -9.5, z: 11.0 };
    }
    return { x: targetX, z: targetZ };
}