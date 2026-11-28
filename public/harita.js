// ============================================================================
// MODÜL 1: HARİTA, ODALAR, EŞYALAR, ŞİFA İSTASYONLARI VE 3D SABOTAJ NOKTALARI
// ============================================================================

const FIXED_CHAR_HEIGHT = 2.05;
const FIXED_STRIDE = 0.72;
const FIXED_CAM_DIST = 11.2;

// 1. SAHNE VE IŞIKLANDIRMA
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x12151e);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(2, 18, 22);
camera.lookAt(2, 1, 3);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.88;
document.body.appendChild(renderer.domElement);

const hemiLight = new THREE.HemisphereLight(0xdde6f0, 0x252836, 0.45);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffeedd, 0.58);
dirLight.position.set(14, 28, 18);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);

const mySpotLight = new THREE.PointLight(0xffe8c8, 0.55, 22);
mySpotLight.position.set(2, 8.5, 5);
scene.add(mySpotLight);

// Karanlıkta (Şalter İndiğinde) Masumların Önünü Görmesini Sağlayan El Feneri!
const flashlight = new THREE.SpotLight(0xffffff, 0.0, 15, Math.PI / 4, 0.45, 1.4);
flashlight.position.set(0, 1.4, 0);
const flashTarget = new THREE.Object3D();
scene.add(flashTarget);
flashlight.target = flashTarget;
scene.add(flashlight);

// 2. ZEMİN DOKULARI VE ODALAR
function createParquetTexture(baseHex, plankHex, repeatW, repeatD) {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 256);
    const rows = 4, rowH = 256 / rows;
    for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * 64;
        ctx.fillStyle = (r % 2 === 0) ? baseHex : plankHex;
        ctx.fillRect(0, r * rowH, 256, rowH - 3);
        ctx.strokeStyle = 'rgba(20, 15, 10, 0.35)';
        ctx.lineWidth = 3;
        ctx.strokeRect(offset - 64, r * rowH, 128, rowH);
        ctx.strokeRect(offset + 64, r * rowH, 128, rowH);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatW / 3.2, repeatD / 3.2);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}

function createTileTexture(tileHex1, tileHex2, groutHex, repeatW, repeatD) {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = groutHex; ctx.fillRect(0, 0, 256, 256);
    const grid = 2, size = 128, pad = 4;
    for (let gx = 0; gx < grid; gx++) {
        for (let gy = 0; gy < grid; gy++) {
            ctx.fillStyle = ((gx + gy) % 2 === 0) ? tileHex1 : tileHex2;
            ctx.fillRect(gx * size + pad, gy * size + pad, size - pad * 2, size - pad * 2);
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatW / 2.2, repeatD / 2.2);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}

const ROOMS = [
    { name: "YATAK ODASI",    minX: -22, maxX: -6, minZ: -18, maxZ: -6, floorType: 'parquet', c1: '#7a5c43', c2: '#6e5038', isSlippery: false },
    { name: "BANYO",          minX: -6,  maxX: 4,  minZ: -18, maxZ: -6, floorType: 'tile',    c1: '#5c95b5', c2: '#4f86a6', grout: '#2b4555', isSlippery: true,  slipLabel: 'KÖPÜKLÜ ZEMİN 🫧' },
    { name: "ÇAMAŞIR ODASI",  minX: 4,   maxX: 12, minZ: -18, maxZ: -6, floorType: 'tile',    c1: '#6892a8', c2: '#588196', grout: '#2d4452', isSlippery: false },
    { name: "MUTFAK",         minX: 12,  maxX: 22, minZ: -18, maxZ: 10, floorType: 'tile',    c1: '#b09e80', c2: '#9e8c6e', grout: '#4a4133', isSlippery: true,  slipLabel: 'YAĞLI ZEMİN 🛢️' },
    { name: "KORİDOR / ANTRE",minX: -22, maxX: 12, minZ: -6,  maxZ: -2, floorType: 'parquet', c1: '#856548', c2: '#75573c', isSlippery: false },
    { name: "OYUN ODASI",     minX: -22, maxX: -8, minZ: -2,  maxZ: 10, floorType: 'parquet', c1: '#6e4f3a', c2: '#614330', isSlippery: false },
    { name: "KIŞ BAHÇESİ",    minX: -22, maxX: -8, minZ: 10,  maxZ: 16, floorType: 'parquet', c1: '#6f6b52', c2: '#615d46', isSlippery: false },
    { name: "SALON",          minX: -8,  maxX: 12, minZ: -2,  maxZ: 12, floorType: 'parquet', c1: '#946b45', c2: '#855e3a', isSlippery: false },
    { name: "TERAS (DAR ELEME BALKONU)", minX: -1, maxX: 6, minZ: 12, maxZ: 17, floorType: 'tile', c1: '#9e2a2b', c2: '#852021', grout: '#3b0d0e', isSlippery: false, isTerrace: true }
];

const wallBoxes = [];
const doors = [];

function createTextPlane(text, isTerrace, slipLabel) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = isTerrace ? 'rgba(255,235,235,0.92)' : (slipLabel ? 'rgba(255,245,190,0.85)' : 'rgba(255,248,235,0.65)');
    ctx.font = isTerrace ? 'bold 28px Segoe UI' : 'bold 30px Segoe UI';
    ctx.textAlign = 'center';
    ctx.fillText(slipLabel ? `${text} (${slipLabel})` : text, 256, 78);
    const tex = new THREE.CanvasTexture(canvas);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(isTerrace ? 5.5 : 8.5, 1.7), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
}

ROOMS.forEach(r => {
    const w = r.maxX - r.minX, d = r.maxZ - r.minZ;
    const cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2;
    const floorTex = r.floorType === 'tile' ? createTileTexture(r.c1, r.c2, r.grout, w, d) : createParquetTexture(r.c1, r.c2, w, d);
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.16, d - 0.16),
        new THREE.MeshStandardMaterial({ map: floorTex, roughness: r.floorType === 'tile' ? 0.35 : 0.82, metalness: r.floorType === 'tile' ? 0.12 : 0.04 })
    );
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, cz); floor.receiveShadow = true;
    scene.add(floor);
    const label = createTextPlane(r.name, r.isTerrace, r.slipLabel);
    label.position.set(cx, 0.03, cz); scene.add(label);
});

const slipperyPuddles = [];

// style: 'water' (Mavi Su) | 'foam' (Banyo Köpüğü) | 'oil' (Mutfak Yağı)
function addWaterPuddle(x, z, radius, label, isPermanent = false, style = 'water') {
    const group = new THREE.Group();
    group.position.set(x, 0.025, z);

    const colorHex = style === 'oil' ? 0xd4a338 : (style === 'foam' ? 0xe0fbfc : 0x00b4d8);
    const mainPuddle = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 24),
        new THREE.MeshStandardMaterial({
            color: colorHex,
            roughness: style === 'oil' ? 0.05 : 0.12,
            metalness: style === 'oil' ? 0.45 : 0.25,
            transparent: true,
            opacity: style === 'foam' ? 0.78 : 0.68
        })
    );
    mainPuddle.rotation.x = -Math.PI / 2;
    group.add(mainPuddle);

    // Eğer Banyo Köpüğüyse üstüne beyaz sabun balonları ekle
    if (style === 'foam') {
        const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
        for (let i = 0; i < 6; i++) {
            const b = new THREE.Mesh(new THREE.SphereGeometry(0.12 + (i % 2) * 0.07, 8, 8), bubbleMat);
            const ang = (i / 6) * Math.PI * 2;
            b.position.set(Math.cos(ang) * (radius * 0.55), 0.06, Math.sin(ang) * (radius * 0.55));
            group.add(b);
        }
    }

    scene.add(group);
    slipperyPuddles.push({ x, z, radius, label, group, isPermanent, style });
}

// Sadece sonradan oluşan (Sabotaj veya Ulti) sularını temizler; Banyo köpüğü ve Mutfak yağı kalır!
function clearAllWaterPuddles() {
    for (let i = slipperyPuddles.length - 1; i >= 0; i--) {
        if (!slipperyPuddles[i].isPermanent) {
            scene.remove(slipperyPuddles[i].group);
            slipperyPuddles.splice(i, 1);
        }
    }
}

// BAŞLANGIÇTAKİ KALICI ZEMİN BİRİKİNTİLERİ:
addWaterPuddle(-1.5, -10.0, 1.45, "Banyo Sabun Köpüğü", true, 'foam');
addWaterPuddle(0.8,  -13.5, 1.20, "Banyo Köpüğü",       true, 'foam');
addWaterPuddle(15.5, -4.5,  1.45, "Mutfak Kızartma Yağı", true, 'oil');
addWaterPuddle(16.2,  2.0,  1.35, "Mutfak Dökülmüş Yağ",  true, 'oil');

function addWall(x1, z1, x2, z2, h = 2.65, color = 0x3d4452, isRail = false) {
    const w = Math.abs(x2 - x1) || 0.38, d = Math.abs(z2 - z1) || 0.38;
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05 }));
    wall.position.set(cx, h / 2, cz); wall.castShadow = true; wall.receiveShadow = true; scene.add(wall);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.12, d + 0.04), new THREE.MeshStandardMaterial({ color: isRail ? 0xffb703 : 0x232730, roughness: 0.7 }));
    cap.position.set(cx, h + 0.04, cz); scene.add(cap);
    wallBoxes.push({ minX: cx - w / 2 - 0.34, maxX: cx + w / 2 + 0.34, minZ: cz - d / 2 - 0.34, maxZ: cz + d / 2 + 0.34, isRail });
}

function createDoor(hingeX, hingeZ, width, isVertical) {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0, hingeZ);
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(isVertical ? 0.18 : width, 2.25, isVertical ? width : 0.18), new THREE.MeshStandardMaterial({ color: 0x7f4f24, roughness: 0.75 }));
    doorMesh.position.set(isVertical ? 0 : width / 2, 1.12, isVertical ? width / 2 : 0);
    doorMesh.castShadow = true; pivot.add(doorMesh); scene.add(pivot);
    doors.push({
        pivot,
        centerX: isVertical ? hingeX : hingeX + width / 2,
        centerZ: isVertical ? hingeZ + width / 2 : hingeZ,
        isVertical, currentAngle: 0, targetAngle: 0
    });
}

function addHWallWithDoor(x1, x2, z, doorCenterX, doorWidth = 2.6) {
    const leftEnd = doorCenterX - doorWidth / 2, rightStart = doorCenterX + doorWidth / 2;
    if (leftEnd > x1) addWall(x1, z, leftEnd, z);
    if (x2 > rightStart) addWall(rightStart, z, x2, z);
    createDoor(leftEnd, z, doorWidth, false);
}

function addVWallWithDoor(x, z1, z2, doorCenterZ, doorWidth = 2.6) {
    const topEnd = doorCenterZ - doorWidth / 2, bottomStart = doorCenterZ + doorWidth / 2;
    if (topEnd > z1) addWall(x, z1, x, topEnd);
    if (z2 > bottomStart) addWall(x, bottomStart, x, z2);
    createDoor(x, topEnd, doorWidth, true);
}

// Dış Duvarlar ve İç Kapılar (Mutfak'ta 2 Kapı Var!)
addWall(-22, -18, 22, -18); addWall(-22, -18, -22, 16);
addWall(22, -18, 22, 10);   addWall(12, 10, 22, 10);
addWall(12, 10, 12, 12);    addWall(-22, 16, -8, 16);
addWall(-8, 12, -8, 16);    addWall(-8, 12, -1, 12);
addWall(6, 12, 12, 12);     addHWallWithDoor(-1, 6, 12, 2.5, 2.3);
addWall(-1, 12, -1, 17, 1.15, 0x4a5264, true);
addWall(6, 12, 6, 17, 1.15, 0x4a5264, true);
addWall(-1, 17, 6, 17, 0.85, 0xb5171e, true);

addWall(-6, -18, -6, -6);   addWall(4, -18, 4, -6);
addVWallWithDoor(12, -18, -6, -12, 2.5); // Mutfak Üst Kapısı (2. Kapı!)
addHWallWithDoor(-22, -6, -6, -14);
addHWallWithDoor(-6, 4, -6, -1);
addHWallWithDoor(4, 12, -6, 8);
addHWallWithDoor(-22, -8, -2, -15);
addHWallWithDoor(-8, 12, -2, 2, 3.0);
addVWallWithDoor(-8, -2, 10, 4);
addVWallWithDoor(12, -6, 10, 2, 2.8);    // Mutfak Alt Kapısı (1. Kapı!)
addHWallWithDoor(-22, -8, 10, -15);
addVWallWithDoor(-8, 10, 12, 11, 2.0);

// 3. ŞİFA İSTASYONLARI (KAÇAK ÇAY & TÜRK KAHVESİ)
const healStations = [];
function createStationBanner(title, subText) {
    const canvas = document.createElement('canvas');
    canvas.width = 380; canvas.height = 105;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
    sprite.scale.set(3.1, 0.85, 1); sprite.position.y = 2.45;

    function updateBanner(ready, secLeft = 0, isPoisoned = false, customSub = null) {
        ctx.clearRect(0, 0, 380, 105);
        ctx.fillStyle = ready ? 'rgba(20, 45, 30, 0.94)' : 'rgba(55, 20, 20, 0.92)';
        ctx.fillRect(10, 10, 360, 85);
        ctx.strokeStyle = isPoisoned ? '#ff006e' : (ready ? '#80ed99' : '#e63946');
        ctx.lineWidth = 4; ctx.strokeRect(10, 10, 360, 85);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 21px Segoe UI'; ctx.textAlign = 'center';
        ctx.fillText(title, 190, 44);
        ctx.fillStyle = ready ? '#80ed99' : '#ffb703'; ctx.font = 'bold 16.5px Segoe UI';
        ctx.fillText(customSub || (ready ? subText : `⏳ Hazırlanıyor: ${secLeft} sn`), 190, 76);
        tex.needsUpdate = true;
    }
    updateBanner(true, 0);
    return { sprite, updateBanner };
}

function buildHealStation(def) {
    const group = new THREE.Group();
    group.position.set(def.x, 0, def.z);
    const auraRing = new THREE.Mesh(
        new THREE.RingGeometry(1.2, 1.55, 32),
        new THREE.MeshBasicMaterial({ color: 0x80ed99, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    auraRing.rotation.x = -Math.PI / 2; auraRing.position.y = 0.03; group.add(auraRing);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4518, roughness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xd8dee9, roughness: 0.5 });

    if (def.type === 'tea') {
        const table = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.95, 1.1), woodMat); table.position.y = 0.48; group.add(table);
        const potBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.42, 16), new THREE.MeshStandardMaterial({ color: 0xc1121f })); potBottom.position.set(-0.25, 1.16, 0); group.add(potBottom);
        const potTop = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.35, 16), new THREE.MeshStandardMaterial({ color: 0xf4a261 })); potTop.position.set(-0.25, 1.52, 0); group.add(potTop);
    } else if (def.type === 'energy') {
        const fridge = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 1.1), new THREE.MeshStandardMaterial({ color: 0x1b1f2a })); fridge.position.y = 0.75; group.add(fridge);
        const neonDoor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 0.08), new THREE.MeshStandardMaterial({ color: 0x00b4d8, emissive: 0x0077b6, emissiveIntensity: 0.45 })); neonDoor.position.set(0, 0.75, 0.54); group.add(neonDoor);
    } else if (def.type === 'coffee') {
        const table = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.75, 20), woodMat); table.position.y = 0.38; group.add(table);
        const cezve = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 0.32, 14), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.4 })); cezve.position.set(-0.22, 0.92, 0); group.add(cezve);
    } else if (def.type === 'med') {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 0.9), whiteMat); cab.position.y = 0.7; group.add(cab);
        const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.08), new THREE.MeshStandardMaterial({ color: 0xd90429 })); cross1.position.set(0, 0.85, 0.45); group.add(cross1);
        const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.08), new THREE.MeshStandardMaterial({ color: 0xd90429 })); cross2.position.set(0, 0.85, 0.45); group.add(cross2);
    }

    const steamParticles = [];
    for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xd8dee9, transparent: true, opacity: 0.45 }));
        p.position.set((i - 1) * 0.25, 1.4 + i * 0.3, 0); group.add(p); steamParticles.push(p);
    }

    const banner = createStationBanner(def.title, def.subText);
    group.add(banner.sprite);
    group.traverse(c => { if (c.isMesh) c.castShadow = true; });
    scene.add(group);
    healStations.push({ ...def, group, auraRing, steamParticles, banner, cooldownTimer: 0, isSabotaged: false });
}

const STATION_DEFS = [
    { type: 'tea',    room: "MUTFAK",      x: 16.0,  z: -6.5,  heal: 35, speedBoost: 0,   maxCooldown: 15 * 60, title: "🍵 KAÇAK ÇAY OCAĞI",     subText: "Yaklaş: +35 HP Demli Kaçak Çay!" },
    { type: 'energy', room: "OYUN ODASI",  x: -13.5, z: 1.5,   heal: 30, speedBoost: 240, maxCooldown: 14 * 60, title: "⚡ RGB ENERJİ DOLABI",  subText: "Yaklaş: +30 HP & Süper Hız!" },
    { type: 'coffee', room: "KIŞ BAHÇESİ", x: -14.5, z: 13.5,  heal: 35, speedBoost: 60,  maxCooldown: 15 * 60, title: "☕ KÖZDE TÜRK KAHVESİ",  subText: "Yaklaş: +35 HP Köpüklü Türk Kahvesi!" },
    { type: 'med',    room: "BANYO",       x: -1.0,  z: -15.5, heal: 40, speedBoost: 0,   maxCooldown: 17 * 60, title: "➕ BANYO ECZA KÖŞESİ",  subText: "Yaklaş: +40 HP Tam Pansuman!" }
];
STATION_DEFS.forEach(buildHealStation);

// 4. 3D FİZİKSEL SABOTAJ NOKTALARI (UÇ KÖŞELER: OYUN ODASI, BANYO, MUTFAK)
const sabotageNodes = [];
const SABOTAGE_DEFS = [
    { id: 'breaker', name: '⚡ Elektrik Şalter Panosu', room: 'OYUN ODASI', x: -21.1, z: 4.5,   color: 0xffb703 },
    { id: 'valve',   name: '🚰 Ana Su Vanası',          room: 'BANYO',      x: -5.1,  z: -16.8, color: 0x00d2ff },
    { id: 'socket',  name: '🔥 Doğalgaz Kombisi & Priz', room: 'MUTFAK',     x: 21.1,  z: -8.5,  color: 0xff006e }
];

SABOTAGE_DEFS.forEach(def => {
    const g = new THREE.Group();
    g.position.set(def.x, 0, def.z);
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.3, 24),
        new THREE.MeshBasicMaterial({ color: def.color, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);

    if (def.id === 'breaker') {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.25, 0.95), new THREE.MeshStandardMaterial({ color: 0x4a5568, metalness: 0.5 }));
        box.position.y = 1.35; g.add(box);
        const lever = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.45, 0.2), new THREE.MeshStandardMaterial({ color: 0xe63946 }));
        lever.position.set(0.22, 1.35, 0); g.add(lever);
    } else if (def.id === 'valve') {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.65, 12), new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6 }));
        pipe.position.y = 0.82; g.add(pipe);
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.07, 10, 20), new THREE.MeshStandardMaterial({ color: 0xd90429 }));
        wheel.position.set(0, 1.15, 0.22); g.add(wheel);
    } else {
        // Mutfak Doğalgaz Kombisi & Yüksek Voltaj Paneli
        const boiler = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.9), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3 }));
        boiler.position.y = 1.35; g.add(boiler);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.25, 0.4), new THREE.MeshBasicMaterial({ color: 0x00f5d4 }));
        screen.position.set(-0.26, 1.45, 0); g.add(screen);
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff006e }));
        led.position.set(-0.26, 1.1, 0); g.add(led);
    }

    const banner = createStationBanner(def.name, "Yaklaş & Kurcala [Q] (3 sn)");
    g.add(banner.sprite);
    scene.add(g);

    const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.52, 8),
        new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.9 })
    );
    arrow.rotation.x = Math.PI / 2;
    arrow.visible = false;
    scene.add(arrow);

    sabotageNodes.push({ ...def, group: g, ring, banner, arrow, isBroken: false, nodeCooldown: 0 });
});

const healPopEffects = [];
function spawnHealVisualEffect(x, z, colorHex = 0x80ed99, maxScale = 1.03, startRadius = 0.85) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(startRadius * 0.6, startRadius, 28), new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.35, z); scene.add(ring);
    healPopEffects.push({ mesh: ring, life: 36, scaleMult: maxScale });
}

// 5. EV EŞYALARI (KLOZET, LAVABO, KANEPE, TV VB.)
const worldItems = [];
let heldItem = null;

const placementPreview = new THREE.Group();
const prevPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2), new THREE.MeshBasicMaterial({ color: 0x80ed99, transparent: true, opacity: 0.38, side: THREE.DoubleSide }));
prevPlane.rotation.x = -Math.PI / 2;
const prevRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.92, 4), new THREE.MeshBasicMaterial({ color: 0xffb800, side: THREE.DoubleSide }));
prevRing.rotation.x = -Math.PI / 2; prevRing.rotation.z = Math.PI / 4;
placementPreview.add(prevPlane); placementPreview.add(prevRing);
placementPreview.position.y = 0.04; placementPreview.visible = false;
scene.add(placementPreview);

function buildDetailedItemMesh(type, color) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.05 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x222634, roughness: 0.6 });
    const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.25, metalness: 0.1 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4518, roughness: 0.7 });

    if (type === 'toilet') {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.34, 0.48, 16), porcelainMat); base.position.set(0, 0.24, 0.1); g.add(base);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 0.25, 16), porcelainMat); bowl.position.set(0, 0.52, 0.15); g.add(bowl);
        const tank = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.75, 0.36), porcelainMat); tank.position.set(0, 0.88, -0.25); g.add(tank);
        const lid = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.65, 0.08), porcelainMat); lid.position.set(0, 0.85, -0.04); lid.rotation.x = -0.15; g.add(lid);
    } else if (type === 'sink') {
        const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.82, 16), porcelainMat); pedestal.position.set(0, 0.41, 0); g.add(pedestal);
        const basin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 0.68), porcelainMat); basin.position.set(0, 0.92, 0.05); g.add(basin);
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.85, 0.06), new THREE.MeshStandardMaterial({ color: 0x90e0ef, metalness: 0.6, roughness: 0.15 })); mirror.position.set(0, 1.58, -0.26); g.add(mirror);
    } else if (type === 'sofa') {
        const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.55, 1.55), mat); base.position.y = 0.32; g.add(base);
        const back = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.95, 0.45), mat); back.position.set(0, 0.95, -0.55); g.add(back);
    } else if (type === 'armchair') {
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.55, 1.5), mat); base.position.y = 0.32; g.add(base);
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.95, 0.42), mat); back.position.set(0, 0.95, -0.52); g.add(back);
    } else if (type === 'retro_tv') {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 1.0), woodMat); stand.position.y = 0.25; g.add(stand);
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.2, 0.95), darkMat); box.position.y = 1.1; g.add(box);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.92, 0.08), new THREE.MeshStandardMaterial({ color: 0x3a86ff })); screen.position.set(-0.12, 1.1, 0.46); g.add(screen);
    } else if (type === 'washer') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.65, 1.4), porcelainMat); body.position.y = 0.82; g.add(body);
        const door = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.14, 20), darkMat); door.rotation.x = Math.PI / 2; door.position.set(0, 0.8, 0.7); g.add(door);
    } else if (type === 'fridge') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.55, 1.55), porcelainMat); body.position.y = 1.28; g.add(body);
    } else if (type === 'bed') {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.5, 4.2), woodMat); frame.position.y = 0.25; g.add(frame);
        const blanket = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.42, 2.4), mat); blanket.position.set(0, 0.64, 0.72); g.add(blanket);
    } else if (type === 'pc_desk') {
        const top = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.14, 1.45), woodMat); top.position.y = 0.95; g.add(top);
        const mon = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.8, 0.1), new THREE.MeshStandardMaterial({ color: 0x9d4edd })); mon.position.set(0, 1.5, -0.35); g.add(mon);
    } else if (type === 'watermelon') {
        const wm = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 16), new THREE.MeshStandardMaterial({ color: 0x2b9348 })); wm.position.y = 0.52; g.add(wm);
    } else {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.32, 0.85), mat); p.position.y = 0.16; g.add(p);
    }
    g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    return g;
}

const ALL_ITEMS = [
    { name: 'Porselen Klozet', type: 'toilet', origX: 2.2, origZ: -15.5, color: 0xffffff, weight: 'heavy' },
    { name: 'Ayaklı Banyo Lavabosu', type: 'sink', origX: 2.2, origZ: -11.0, color: 0xffffff, weight: 'medium' },
    { name: 'Banyo Küveti', type: 'sofa', origX: -3.5, origZ: -11.5, color: 0xd8dee9, weight: 'heavy' },
    { name: '3\'lü Salon Kanepesi', type: 'sofa', origX: -3.5, origZ: 3.5, color: 0xd48c46, weight: 'heavy' },
    { name: 'Tekli Berjer Koltuk', type: 'armchair', origX: 6.5, origZ: 2.5, color: 0xc85a32, weight: 'medium' },
    { name: 'İkinci Berjer Koltuk', type: 'armchair', origX: -5.5, origZ: 0.0, color: 0xc9a24d, weight: 'medium' },
    { name: 'Antenli Tüplü TV', type: 'retro_tv', origX: 2.0, origZ: 8.5, color: 0x222222, weight: 'medium', isTech: true },
    { name: 'Büyük Plazma TV', type: 'retro_tv', origX: -3.5, origZ: 9.5, color: 0x111111, weight: 'medium', isTech: true },
    { name: 'Pembe Yer Minderi', type: 'pillow', origX: 0.0, origZ: 2.2, color: 0xd6457a, weight: 'light' },
    { name: 'Anne Terliği', type: 'pillow', origX: 4.5, origZ: 6.2, color: 0xbc2c2c, weight: 'light' },
    { name: 'Çift Kapılı Buzdolabı', type: 'fridge', origX: 19.5, origZ: -15.5, color: 0xd8dee9, weight: 'heavy' },
    { name: 'Mikrodalga Fırın', type: 'retro_tv', origX: 19.5, origZ: -11.5, color: 0xcdd6e0, weight: 'medium', isTech: true },
    { name: 'Diyarbakır Karpuzu', type: 'watermelon', origX: 16.5, origZ: 4.5, color: 0x2b9348, weight: 'medium' },
    { name: 'Çift Kişilik Dev Yatak', type: 'bed', origX: -16.0, origZ: -14.0, color: 0x4895ef, weight: 'heavy' },
    { name: 'RGB Yayıncı Masası 1', type: 'pc_desk', origX: -18.5, origZ: 2.0, color: 0x7209b7, weight: 'heavy', isTech: true },
    { name: 'Mekanik Klavye', type: 'pillow', origX: -12.5, origZ: 6.5, color: 0x2a9d8f, weight: 'light', isTech: true },
    { name: 'Çamaşır Makinesi 1', type: 'washer', origX: 6.5, origZ: -16.2, color: 0xd8dee9, weight: 'heavy' },
    { name: 'Çamaşır Makinesi 2', type: 'washer', origX: 9.5, origZ: -16.2, color: 0xd8dee9, weight: 'heavy' }
];

ALL_ITEMS.forEach((item, idx) => {
    const meshGroup = buildDetailedItemMesh(item.type, item.color);
    meshGroup.position.set(item.origX, 0, item.origZ);
    scene.add(meshGroup);
    worldItems.push({
        id: 'item_' + idx, ...item, group: meshGroup,
        vx: 0, vy: 0, vz: 0, isThrown: false, thrownBy: null, isBarricade: false, liftProgress: 0
    });
});

function getRoomInfoAt(x, z) {
    for (const r of ROOMS) {
        if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return r;
    }
    return { name: "EV İÇİ", floorType: 'parquet', isSlippery: false };
}

function canMoveTo(nx, nz, allowOverRail = false, ignoreBarricades = false) {
    for (const b of wallBoxes) {
        if (allowOverRail && b.isRail) continue;
        if (nx > b.minX && nx < b.maxX && nz > b.minZ && nz < b.maxZ) return false;
    }
    if (!ignoreBarricades) {
        for (const it of worldItems) {
            if (it.isBarricade && it !== heldItem) {
                const rad = it.weight === 'heavy' ? 1.05 : 0.75;
                if (Math.hypot(nx - it.group.position.x, nz - it.group.position.z) < rad) return false;
            }
        }
    }
    if (allowOverRail) return true;
    return nx > -21.5 && nx < 21.5 && nz > -17.5 && nz < 16.8;
}