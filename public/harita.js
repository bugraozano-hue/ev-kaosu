// ============================================================================
// MODÜL 1: HARİTA, ODALAR, ZENGİN 3D EV EŞYALARI, TABLOLAR & DAĞILMA EFEKTLERİ
// ============================================================================

const FIXED_CHAR_HEIGHT = 2.05;
const FIXED_STRIDE = 0.72;
const FIXED_CAM_DIST = 11.2;

// İleride public/models/ klasörüne özel .glb koymak istersen buraya ekleyebilirsin
const CUSTOM_GLB_MODELS = {};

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
if (typeof THREE.sRGBEncoding !== 'undefined') renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
document.body.appendChild(renderer.domElement);

const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0x2a2d3d, 0.54);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfff1dc, 0.68);
dirLight.position.set(16, 30, 18);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.left = -26;
dirLight.shadow.camera.right = 26;
dirLight.shadow.camera.top = 24;
dirLight.shadow.camera.bottom = -24;
dirLight.shadow.camera.near = 2;
dirLight.shadow.camera.far = 75;
dirLight.shadow.bias = -0.0004;
scene.add(dirLight);

const mySpotLight = new THREE.PointLight(0xffe8c8, 0.58, 24);
mySpotLight.position.set(2, 8.5, 5);
scene.add(mySpotLight);

const flashlight = new THREE.SpotLight(0xffffff, 0.0, 15, Math.PI / 4, 0.45, 1.4);
flashlight.position.set(0, 1.4, 0);
const flashTarget = new THREE.Object3D();
scene.add(flashTarget);
flashlight.target = flashTarget;
scene.add(flashlight);

// ============================================================================
// ORGANİK GEOMETRİ & PROSEDÜREL DOKU YARDIMCILARI
// ============================================================================

function markSRGB(tex) {
    if (tex && typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    return tex;
}

function createRoundedBox(w, h, d, radius = 0.08, material) {
    const b = Math.min(radius, w * 0.38, h * 0.38, d * 0.38);
    const iw = Math.max(0.01, w - b * 2);
    const ih = Math.max(0.01, h - b * 2);
    const id = Math.max(0.01, d - b * 2);
    const c = Math.min(b * 0.5, iw * 0.45, ih * 0.45);
    const hw = iw / 2, hh = ih / 2;

    const shape = new THREE.Shape();
    shape.moveTo(-hw + c, -hh);
    shape.lineTo(hw - c, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + c);
    shape.lineTo(hw, hh - c);
    shape.quadraticCurveTo(hw, hh, hw - c, hh);
    shape.lineTo(-hw + c, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - c);
    shape.lineTo(-hw, -hh + c);
    shape.quadraticCurveTo(-hw, -hh, -hw + c, -hh);

    const geom = new THREE.ExtrudeGeometry(shape, {
        depth: id, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: b, bevelThickness: b
    });
    geom.center();
    return new THREE.Mesh(geom, material);
}

const FABRIC_MAT_CACHE = {};
function getFabricMaterial(hexColor) {
    const key = String(hexColor);
    if (FABRIC_MAT_CACHE[key]) return FABRIC_MAT_CACHE[key];
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const col = new THREE.Color(hexColor);
    ctx.fillStyle = `#${col.getHexString()}`;
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 4) {
        ctx.fillStyle = (y % 8 === 0) ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(0, y, 64, 2);
    }
    for (let x = 0; x < 64; x += 4) {
        ctx.fillStyle = (x % 8 === 0) ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
        ctx.fillRect(x, 0, 2, 64);
    }
    const tex = markSRGB(new THREE.CanvasTexture(c));
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0.02 });
    FABRIC_MAT_CACHE[key] = mat;
    return mat;
}

function createWoodGrainTexture(baseHex, grainHex) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = grainHex; ctx.globalAlpha = 0.35;
    for (let i = 0; i < 16; i++) {
        ctx.lineWidth = 1 + (i % 3);
        ctx.beginPath();
        const y = i * 8;
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(85, y + Math.sin(i) * 4, 170, y - Math.cos(i) * 4, 256, y);
        ctx.stroke();
    }
    const tex = markSRGB(new THREE.CanvasTexture(c));
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    return tex;
}

function createWatermelonTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2d8a4e'; ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#144526';
    for (let i = 0; i < 10; i++) {
        const bx = i * 26;
        ctx.beginPath(); ctx.moveTo(bx, 0);
        for (let y = 0; y <= 128; y += 16) ctx.lineTo(bx + ((y / 16) % 2 === 0 ? 11 : 5), y);
        ctx.lineTo(bx - 3, 128); ctx.closePath(); ctx.fill();
    }
    return markSRGB(new THREE.CanvasTexture(c));
}

function createScreenTexture(mode) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 160;
    const ctx = c.getContext('2d');
    if (mode === 'plasma') {
        const grad = ctx.createLinearGradient(0, 0, 256, 160);
        grad.addColorStop(0, '#0ea5e9'); grad.addColorStop(0.55, '#6366f1'); grad.addColorStop(1, '#ec4899');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 256, 160);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath(); ctx.arc(190, 50, 42, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(15,23,42,0.78)';
        ctx.fillRect(14, 118, 228, 28);
        ctx.fillStyle = '#80ed99'; ctx.font = 'bold 13px Segoe UI';
        ctx.fillText('▶ DERBİ ÖZETİ  |  4K SMART TV', 24, 137);
    } else {
        ctx.fillStyle = '#0b1120'; ctx.fillRect(0, 0, 256, 160);
        ctx.strokeStyle = '#a855f7'; ctx.lineWidth = 3; ctx.strokeRect(8, 8, 240, 144);
        ctx.fillStyle = '#22d3ee'; ctx.fillRect(18, 22, 130, 14);
        ctx.fillStyle = '#f472b6'; ctx.fillRect(18, 46, 95, 10);
        ctx.fillStyle = '#4ade80'; ctx.fillRect(18, 66, 165, 10);
        ctx.fillStyle = '#ffb703'; ctx.fillRect(18, 92, 220, 48);
        ctx.fillStyle = '#0f172a'; ctx.font = 'bold 16px monospace';
        ctx.fillText('LIVE STREAM ● 60FPS', 32, 122);
    }
    return markSRGB(new THREE.CanvasTexture(c));
}

function createHazardStripeTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 32;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#facc15'; ctx.fillRect(0, 0, 128, 32);
    ctx.fillStyle = '#111827';
    for (let x = -32; x < 160; x += 24) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 12, 0); ctx.lineTo(x + 28, 32); ctx.lineTo(x + 16, 32); ctx.closePath(); ctx.fill();
    }
    return markSRGB(new THREE.CanvasTexture(c));
}

function createKeyboardTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#111827'; ctx.fillRect(0, 0, 256, 96);
    const colors = ['#f43f5e', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6'];
    for (let r = 0; r < 4; r++) {
        for (let col = 0; col < 13; col++) {
            const x = 8 + col * 18.5, y = 10 + r * 20;
            const w = (r === 3 && col === 4) ? 68 : 14;
            if (r === 3 && col > 4 && col < 8) continue;
            ctx.fillStyle = colors[(col + r) % colors.length]; ctx.fillRect(x, y, w, 14);
            ctx.fillStyle = '#1e293b'; ctx.fillRect(x + 1.5, y + 1.5, w - 3, 10);
        }
    }
    return markSRGB(new THREE.CanvasTexture(c));
}

function createWickerTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c89b66'; ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
        for (let x = 0; x < 128; x += 16) {
            ctx.fillStyle = ((x / 16 + y / 8) % 2 === 0) ? '#b0804c' : '#dbb27e';
            ctx.fillRect(x, y, 14, 6);
        }
    }
    const tex = markSRGB(new THREE.CanvasTexture(c));
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    return tex;
}

function createRugMesh(w, d, primaryHex, borderHex, patternHex) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = borderHex; ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = primaryHex; ctx.fillRect(16, 16, 224, 224);
    ctx.strokeStyle = patternHex; ctx.lineWidth = 6; ctx.strokeRect(26, 26, 204, 204);
    ctx.fillStyle = patternHex;
    ctx.beginPath(); ctx.moveTo(128, 56); ctx.lineTo(188, 128); ctx.lineTo(128, 200); ctx.lineTo(68, 128); ctx.closePath(); ctx.fill();
    ctx.fillStyle = primaryHex;
    ctx.beginPath(); ctx.moveTo(128, 84); ctx.lineTo(162, 128); ctx.lineTo(128, 172); ctx.lineTo(94, 128); ctx.closePath(); ctx.fill();
    const tex = markSRGB(new THREE.CanvasTexture(c));
    const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0.0 })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    return mesh;
}

function createPaintingTexture(theme) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 170;
    const ctx = c.getContext('2d');

    if (theme === 'sunset') {
        const g = ctx.createLinearGradient(0, 0, 0, 170);
        g.addColorStop(0, '#1e1b4b'); g.addColorStop(0.5, '#f97316'); g.addColorStop(1, '#fde047');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 170);
        ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(128, 92, 34, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.moveTo(0, 170); ctx.lineTo(0, 125); ctx.lineTo(75, 95); ctx.lineTo(145, 130); ctx.lineTo(215, 88); ctx.lineTo(256, 122); ctx.lineTo(256, 170); ctx.closePath(); ctx.fill();
    } else if (theme === 'abstract') {
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, 256, 170);
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(82, 85, 52, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0ea5e9'; ctx.fillRect(115, 25, 110, 82);
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.moveTo(90, 150); ctx.lineTo(175, 65); ctx.lineTo(235, 150); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 5; ctx.strokeRect(20, 20, 216, 130);
    } else if (theme === 'still_life') {
        ctx.fillStyle = '#292524'; ctx.fillRect(0, 0, 256, 170);
        ctx.fillStyle = '#78350f'; ctx.fillRect(0, 122, 256, 48);
        ctx.fillStyle = '#0284c7'; ctx.beginPath(); ctx.ellipse(115, 102, 30, 36, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(166, 116, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(192, 122, 15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(110, 52, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(128, 48, 16, 0, Math.PI * 2); ctx.fill();
    } else if (theme === 'neon_game') {
        const g = ctx.createLinearGradient(0, 0, 256, 170);
        g.addColorStop(0, '#090d1e'); g.addColorStop(1, '#3b0764');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 170);
        ctx.strokeStyle = '#00f5d4'; ctx.lineWidth = 4; ctx.strokeRect(12, 12, 232, 146);
        ctx.fillStyle = '#ff006e'; ctx.font = 'bold 28px monospace'; ctx.textAlign = 'center';
        ctx.fillText('EV KAOSU', 128, 82);
        ctx.fillStyle = '#00f5d4'; ctx.font = 'bold 16px monospace';
        ctx.fillText('GAME ON ● 2026', 128, 120);
    } else if (theme === 'botanical') {
        ctx.fillStyle = '#ecfdf5'; ctx.fillRect(0, 0, 256, 170);
        ctx.strokeStyle = '#15803d'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(128, 155); ctx.quadraticCurveTo(120, 85, 134, 25); ctx.stroke();
        ctx.fillStyle = '#16a34a';
        [[92, 115, -0.6], [164, 105, 0.6], [96, 68, -0.5], [162, 62, 0.5]].forEach(([lx, ly, rot]) => {
            ctx.save(); ctx.translate(lx, ly); ctx.rotate(rot);
            ctx.beginPath(); ctx.ellipse(0, 0, 30, 14, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        });
    } else {
        const g = ctx.createLinearGradient(0, 0, 0, 115);
        g.addColorStop(0, '#38bdf8'); g.addColorStop(1, '#bae6fd');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 115);
        ctx.fillStyle = '#0369a1'; ctx.fillRect(0, 115, 256, 55);
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(114, 62, 28, 55);
        ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.moveTo(110, 62); ctx.lineTo(128, 36); ctx.lineTo(146, 62); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(48, 38, 18, 0, Math.PI * 2); ctx.fill();
    }
    return markSRGB(new THREE.CanvasTexture(c));
}

function addWallPainting(x, z, rotY, w, h, theme, frameColor = 0x4b2e19) {
    const g = new THREE.Group();
    g.position.set(x, 1.58, z);
    g.rotation.y = rotY;
    const frame = createRoundedBox(w + 0.16, h + 0.16, 0.08, 0.02, new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.5, metalness: 0.25 }));
    g.add(frame);
    const canvas = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({
            map: createPaintingTexture(theme),
            roughness: 0.4,
            emissive: theme === 'neon_game' ? 0x3b0764 : 0x000000,
            emissiveIntensity: theme === 'neon_game' ? 0.5 : 0
        })
    );
    canvas.position.z = 0.045;
    g.add(canvas);
    scene.add(g);
}

function attachCustomGLBIfConfigured(parentGroup, typeKey, targetHeight = 1.2) {
    const file = CUSTOM_GLB_MODELS[typeKey];
    if (!file || typeof THREE.GLTFLoader === 'undefined') return;
    const loader = new THREE.GLTFLoader();
    loader.load(`/models/${file}`, (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = targetHeight / Math.max(size.y, 0.01);
        model.scale.setScalar(scale);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);
        model.position.set(-center.x, -scaledBox.min.y, -center.z);
        model.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
        while (parentGroup.children.length > 0) parentGroup.remove(parentGroup.children[0]);
        parentGroup.add(model);
    }, undefined, () => { });
}

// Paylaşılan dokular ve materyaller
const SHARED_WOOD_TEX = createWoodGrainTexture('#7d4f28', '#4f2c12');
const SHARED_DARK_WOOD_TEX = createWoodGrainTexture('#4b2e19', '#2b180b');
const SHARED_LIGHT_WOOD_TEX = createWoodGrainTexture('#c99d6b', '#9e7242');
const SHARED_MELON_TEX = createWatermelonTexture();
const SHARED_PLASMA_SCREEN = createScreenTexture('plasma');
const SHARED_PC_SCREEN = createScreenTexture('pc');
const SHARED_HAZARD_TEX = createHazardStripeTexture();
const SHARED_KB_TEX = createKeyboardTexture();
const SHARED_WICKER_TEX = createWickerTexture();

const MAT_WOOD = new THREE.MeshStandardMaterial({ map: SHARED_WOOD_TEX, roughness: 0.62 });
const MAT_DARK_WOOD = new THREE.MeshStandardMaterial({ map: SHARED_DARK_WOOD_TEX, roughness: 0.68 });
const MAT_LIGHT_WOOD = new THREE.MeshStandardMaterial({ map: SHARED_LIGHT_WOOD_TEX, roughness: 0.6 });
const MAT_DARK = new THREE.MeshStandardMaterial({ color: 0x1e2230, roughness: 0.45, metalness: 0.25 });
const MAT_PORCELAIN = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.14, metalness: 0.08 });
const MAT_CHROME = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.16 });
const MAT_COPPER = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.78, roughness: 0.25 });
const MAT_WICKER = new THREE.MeshStandardMaterial({ map: SHARED_WICKER_TEX, roughness: 0.85 });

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
        ctx.strokeStyle = 'rgba(20, 15, 10, 0.32)';
        ctx.lineWidth = 3;
        ctx.strokeRect(offset - 64, r * rowH, 128, rowH);
        ctx.strokeRect(offset + 64, r * rowH, 128, rowH);
    }
    const tex = markSRGB(new THREE.CanvasTexture(canvas));
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatW / 3.2, repeatD / 3.2);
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
    const tex = markSRGB(new THREE.CanvasTexture(canvas));
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatW / 2.2, repeatD / 2.2);
    return tex;
}

const ROOMS = [
    { name: "YATAK ODASI", minX: -22, maxX: -6, minZ: -18, maxZ: -6, floorType: 'parquet', c1: '#7a5c43', c2: '#6e5038', isSlippery: false },
    { name: "BANYO", minX: -6, maxX: 4, minZ: -18, maxZ: -6, floorType: 'tile', c1: '#5c95b5', c2: '#4f86a6', grout: '#2b4555', isSlippery: true, slipLabel: 'KÖPÜKLÜ ZEMİN 🫧' },
    { name: "ÇAMAŞIR ODASI", minX: 4, maxX: 12, minZ: -18, maxZ: -6, floorType: 'tile', c1: '#6892a8', c2: '#588196', grout: '#2d4452', isSlippery: false },
    { name: "MUTFAK", minX: 12, maxX: 22, minZ: -18, maxZ: 10, floorType: 'tile', c1: '#b09e80', c2: '#9e8c6e', grout: '#4a4133', isSlippery: true, slipLabel: 'YAĞLI ZEMİN 🛢️' },
    { name: "KORİDOR / ANTRE", minX: -22, maxX: 12, minZ: -6, maxZ: -2, floorType: 'parquet', c1: '#856548', c2: '#75573c', isSlippery: false },
    { name: "OYUN ODASI", minX: -22, maxX: -8, minZ: -2, maxZ: 10, floorType: 'parquet', c1: '#6e4f3a', c2: '#614330', isSlippery: false },
    { name: "KIŞ BAHÇESİ", minX: -22, maxX: -8, minZ: 10, maxZ: 16, floorType: 'parquet', c1: '#6f6b52', c2: '#615d46', isSlippery: false },
    { name: "SALON", minX: -8, maxX: 12, minZ: -2, maxZ: 12, floorType: 'parquet', c1: '#946b45', c2: '#855e3a', isSlippery: false },
    { name: "TERAS (DAR ELEME BALKONU)", minX: -1, maxX: 6, minZ: 12, maxZ: 17, floorType: 'tile', c1: '#9e2a2b', c2: '#852021', grout: '#3b0d0e', isSlippery: false, isTerrace: true }
];

const wallBoxes = [];
const doors = [];

function createTextPlane(text, isTerrace, slipLabel) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = isTerrace ? 'rgba(255,235,235,0.92)' : (slipLabel ? 'rgba(255,245,190,0.85)' : 'rgba(255,248,235,0.55)');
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
        new THREE.MeshStandardMaterial({ map: floorTex, roughness: r.floorType === 'tile' ? 0.32 : 0.80, metalness: r.floorType === 'tile' ? 0.14 : 0.04 })
    );
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, cz); floor.receiveShadow = true;
    scene.add(floor);
    const label = createTextPlane(r.name, r.isTerrace, r.slipLabel);
    label.position.set(cx, 0.035, cz); scene.add(label);
});

// Dekoratif Halılar
const salonRug = createRugMesh(7.6, 5.8, '#8d2d2d', '#4a1515', '#d9a441');
salonRug.position.set(-2.6, 0.015, 5.6); scene.add(salonRug);

const diningRug = createRugMesh(5.2, 3.8, '#2b4c59', '#162c36', '#c8a96e');
diningRug.position.set(7.2, 0.015, 6.8); scene.add(diningRug);

const bedroomRug = createRugMesh(5.8, 3.8, '#365678', '#1d3247', '#b8d0e8');
bedroomRug.position.set(-14.2, 0.015, -10.2); scene.add(bedroomRug);

const hallRunner = createRugMesh(14.0, 1.9, '#7c2d12', '#431407', '#fbbf24');
hallRunner.position.set(-4.0, 0.015, -4.0); scene.add(hallRunner);

const slipperyPuddles = [];
function addWaterPuddle(x, z, radius, label, isPermanent = false, style = 'water') {
    const group = new THREE.Group();
    group.position.set(x, 0.025, z);
    const colorHex = style === 'oil' ? 0xd4a338 : (style === 'foam' ? 0xe0fbfc : 0x00b4d8);
    const mainPuddle = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 24),
        new THREE.MeshStandardMaterial({
            color: colorHex, roughness: style === 'oil' ? 0.05 : 0.12, metalness: style === 'oil' ? 0.45 : 0.25,
            transparent: true, opacity: style === 'foam' ? 0.78 : 0.68
        })
    );
    mainPuddle.rotation.x = -Math.PI / 2;
    group.add(mainPuddle);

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

function clearAllWaterPuddles() {
    for (let i = slipperyPuddles.length - 1; i >= 0; i--) {
        if (!slipperyPuddles[i].isPermanent) {
            scene.remove(slipperyPuddles[i].group);
            slipperyPuddles.splice(i, 1);
        }
    }
}

addWaterPuddle(-1.5, -10.0, 1.45, "Banyo Sabun Köpüğü", true, 'foam');
addWaterPuddle(0.8, -13.5, 1.20, "Banyo Köpüğü", true, 'foam');
addWaterPuddle(15.5, -4.5, 1.45, "Mutfak Kızartma Yağı", true, 'oil');
addWaterPuddle(16.2, 2.0, 1.35, "Mutfak Dökülmüş Yağ", true, 'oil');

function addWall(x1, z1, x2, z2, h = 2.65, color = 0x3d4452, isRail = false) {
    const w = Math.abs(x2 - x1) || 0.38, d = Math.abs(z2 - z1) || 0.38;
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.84, metalness: 0.05 }));
    wall.position.set(cx, h / 2, cz); wall.castShadow = true; wall.receiveShadow = true; scene.add(wall);

    const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.05, 0.12, d + 0.05),
        new THREE.MeshStandardMaterial({ color: isRail ? 0xffb703 : 0x232730, roughness: 0.55, metalness: isRail ? 0.4 : 0.1 })
    );
    cap.position.set(cx, h + 0.04, cz); scene.add(cap);

    if (!isRail) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.18, d + 0.05), new THREE.MeshStandardMaterial({ color: 0x262b36, roughness: 0.75 }));
        trim.position.set(cx, 0.09, cz); scene.add(trim);
    }
    wallBoxes.push({ minX: cx - w / 2 - 0.34, maxX: cx + w / 2 + 0.34, minZ: cz - d / 2 - 0.34, maxZ: cz + d / 2 + 0.34, isRail });
}

function createDoor(hingeX, hingeZ, width, isVertical) {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0, hingeZ);
    const doorMesh = createRoundedBox(isVertical ? 0.18 : width, 2.25, isVertical ? width : 0.18, 0.03, MAT_WOOD);
    doorMesh.position.set(isVertical ? 0 : width / 2, 1.12, isVertical ? width / 2 : 0);
    doorMesh.castShadow = true;
    pivot.add(doorMesh);

    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.8, roughness: 0.25 }));
    handle.position.set(isVertical ? 0.12 : width - 0.35, 1.05, isVertical ? width - 0.35 : 0.12);
    pivot.add(handle);

    scene.add(pivot);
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

addWall(-22, -18, 22, -18); addWall(-22, -18, -22, 16);
addWall(22, -18, 22, 10); addWall(12, 10, 22, 10);
addWall(12, 10, 12, 12); addWall(-22, 16, -8, 16);
addWall(-8, 12, -8, 16); addWall(-8, 12, -1, 12);
addWall(6, 12, 12, 12); addHWallWithDoor(-1, 6, 12, 2.5, 2.3);
addWall(-1, 12, -1, 17, 1.15, 0x4a5264, true);
addWall(6, 12, 6, 17, 1.15, 0x4a5264, true);
addWall(-1, 17, 6, 17, 0.85, 0xb5171e, true);

addWall(-6, -18, -6, -6); addWall(4, -18, 4, -6);
addVWallWithDoor(12, -18, -6, -12, 2.5);
addHWallWithDoor(-22, -6, -6, -14);
addHWallWithDoor(-6, 4, -6, -1);
addHWallWithDoor(4, 12, -6, 8);
addHWallWithDoor(-22, -8, -2, -15);
addHWallWithDoor(-8, 12, -2, 2, 3.0);
addVWallWithDoor(-8, -2, 10, 4);
addVWallWithDoor(12, -6, 10, 2, 2.8);
addHWallWithDoor(-22, -8, 10, -15);
addVWallWithDoor(-8, 10, 12, 11, 2.0);

// DUVAR TABLOLARI & POSTERLER
addWallPainting(-3.5, -1.78, 0, 2.6, 1.4, 'sunset', 0x78350f);
addWallPainting(5.4, -1.78, 0, 1.8, 1.3, 'abstract', 0x1e293b);
addWallPainting(8.8, 11.78, Math.PI, 2.3, 1.35, 'still_life', 0x92400e);
addWallPainting(-7.78, 7.6, Math.PI / 2, 1.9, 1.25, 'istanbul', 0x78350f);
addWallPainting(-16.0, -17.78, 0, 2.8, 1.35, 'istanbul', 0x4b2e19);
addWallPainting(-9.2, -5.78, 0, 1.8, 1.15, 'botanical', 0x3f6212);
addWallPainting(4.5, -5.78, 0, 1.7, 1.15, 'abstract', 0x334155);
addWallPainting(-21.78, 0.2, Math.PI / 2, 2.1, 1.3, 'neon_game', 0x06b6d4);
addWallPainting(-21.78, 7.6, Math.PI / 2, 1.9, 1.25, 'neon_game', 0xc026d3);
addWallPainting(21.78, 5.5, -Math.PI / 2, 2.0, 1.25, 'still_life', 0x78350f);
addWallPainting(-18.5, 15.78, Math.PI, 2.0, 1.2, 'botanical', 0x3f6212);

// 3. DETAYLI ŞİFA İSTASYONLARI
const healStations = [];
function createStationBanner(title, subText) {
    const canvas = document.createElement('canvas');
    canvas.width = 380; canvas.height = 105;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
    sprite.scale.set(3.1, 0.85, 1); sprite.position.y = 2.55;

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

function createTurkishTeaGlass() {
    const g = new THREE.Group();
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.025, 16), MAT_PORCELAIN);
    saucer.position.y = 0.015; g.add(saucer);
    const pts = [
        new THREE.Vector2(0.0, 0.025), new THREE.Vector2(0.065, 0.025), new THREE.Vector2(0.085, 0.085),
        new THREE.Vector2(0.058, 0.16), new THREE.Vector2(0.078, 0.24), new THREE.Vector2(0.072, 0.245)
    ];
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 16), new THREE.MeshStandardMaterial({ color: 0xffe5ec, transparent: true, opacity: 0.55, roughness: 0.08 })));
    const teaPts = [
        new THREE.Vector2(0.0, 0.03), new THREE.Vector2(0.058, 0.03), new THREE.Vector2(0.076, 0.085),
        new THREE.Vector2(0.052, 0.16), new THREE.Vector2(0.062, 0.20), new THREE.Vector2(0.0, 0.20)
    ];
    g.add(new THREE.Mesh(new THREE.LatheGeometry(teaPts, 14), new THREE.MeshStandardMaterial({ color: 0x9b111e, roughness: 0.15, emissive: 0x3b0408, emissiveIntensity: 0.35 })));
    return g;
}

function buildHealStation(def) {
    const group = new THREE.Group();
    group.position.set(def.x, 0, def.z);
    const auraRing = new THREE.Mesh(
        new THREE.RingGeometry(1.2, 1.55, 32),
        new THREE.MeshBasicMaterial({ color: 0x80ed99, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    auraRing.rotation.x = -Math.PI / 2; auraRing.position.y = 0.03; group.add(auraRing);

    if (def.type === 'tea') {
        const top = createRoundedBox(1.9, 0.14, 1.15, 0.04, MAT_WOOD); top.position.y = 0.92; group.add(top);
        const shelf = createRoundedBox(1.7, 0.08, 0.95, 0.03, MAT_DARK_WOOD); shelf.position.y = 0.35; group.add(shelf);
        [[-0.8, -0.45], [0.8, -0.45], [-0.8, 0.45], [0.8, 0.45]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.9, 10), MAT_DARK_WOOD);
            leg.position.set(lx, 0.45, lz); group.add(leg);
        });
        const potBottomPts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.26, 0), new THREE.Vector2(0.34, 0.16), new THREE.Vector2(0.30, 0.34), new THREE.Vector2(0.20, 0.40)];
        const potBottom = new THREE.Mesh(new THREE.LatheGeometry(potBottomPts, 18), new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.45, roughness: 0.25 }));
        potBottom.position.set(-0.35, 0.99, 0); group.add(potBottom);
        const potTopPts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0.25, 0.14), new THREE.Vector2(0.21, 0.28), new THREE.Vector2(0.14, 0.33), new THREE.Vector2(0, 0.36)];
        const potTop = new THREE.Mesh(new THREE.LatheGeometry(potTopPts, 18), MAT_CHROME);
        potTop.position.set(-0.35, 1.38, 0); group.add(potTop);
        const handleLoop = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 8, 14, Math.PI), MAT_DARK_WOOD);
        handleLoop.rotation.z = -Math.PI / 2; handleLoop.position.set(-0.62, 1.52, 0); group.add(handleLoop);
        const g1 = createTurkishTeaGlass(); g1.position.set(0.35, 0.99, 0.18); group.add(g1);
        const g2 = createTurkishTeaGlass(); g2.position.set(0.62, 0.99, -0.15); group.add(g2);
    } else if (def.type === 'energy') {
        const body = createRoundedBox(1.32, 1.62, 1.05, 0.08, MAT_DARK); body.position.y = 0.82; group.add(body);
        const innerGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.24), new THREE.MeshBasicMaterial({ color: 0x0ea5e9 }));
        innerGlow.position.set(0, 0.82, 0.51); group.add(innerGlow);
        const canColors = [0x00f5d4, 0xff006e, 0xfacc15, 0x80ed99];
        for (let row = 0; row < 2; row++) {
            for (let col = 0; col < 4; col++) {
                const can = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.075, 0.075, 0.24, 10),
                    new THREE.MeshStandardMaterial({ color: canColors[(col + row) % 4], metalness: 0.7, roughness: 0.2, emissive: canColors[(col + row) % 4], emissiveIntensity: 0.25 })
                );
                can.position.set(-0.33 + col * 0.22, 0.56 + row * 0.46, 0.53); group.add(can);
            }
        }
        const glassDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1.28), new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.28, roughness: 0.05 }));
        glassDoor.position.set(0, 0.82, 0.57); group.add(glassDoor);
    } else if (def.type === 'coffee') {
        const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.90, 0.12, 24), MAT_WOOD); tableTop.position.y = 0.76; group.add(tableTop);
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 0.72, 16), MAT_DARK_WOOD); ped.position.y = 0.36; group.add(ped);
        const emberBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.38, 0.16, 18), MAT_COPPER); emberBowl.position.set(-0.22, 0.88, 0); group.add(emberBowl);
        const sand = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.04, 18), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.45, roughness: 0.9 }));
        sand.position.set(-0.22, 0.95, 0); group.add(sand);
        const cezve = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.28, 14), MAT_COPPER); cezve.position.set(-0.22, 1.08, 0); group.add(cezve);
        const cezveSap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.42, 8), MAT_DARK_WOOD);
        cezveSap.rotation.z = -1.25; cezveSap.position.set(-0.46, 1.18, 0); group.add(cezveSap);
        [0.18, -0.22].forEach(fz => {
            const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.07, 0.14, 12), MAT_PORCELAIN);
            cup.position.set(0.42, 0.89, fz); group.add(cup);
        });
    } else if (def.type === 'med') {
        const cab = createRoundedBox(1.42, 1.44, 0.88, 0.08, MAT_PORCELAIN); cab.position.y = 0.72; group.add(cab);
        const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 20), MAT_PORCELAIN);
        badge.rotation.x = Math.PI / 2; badge.position.set(0, 0.88, 0.44); group.add(badge);
        const crossMat = new THREE.MeshStandardMaterial({ color: 0xef233c, emissive: 0x800f2f, emissiveIntensity: 0.25 });
        const c1 = createRoundedBox(0.46, 0.14, 0.06, 0.02, crossMat); c1.position.set(0, 0.88, 0.46); group.add(c1);
        const c2 = createRoundedBox(0.14, 0.46, 0.06, 0.02, crossMat); c2.position.set(0, 0.88, 0.46); group.add(c2);
    }

    const steamParticles = [];
    for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.42 }));
        p.position.set((i - 1) * 0.24, 1.45 + i * 0.28, 0); group.add(p); steamParticles.push(p);
    }

    const banner = createStationBanner(def.title, def.subText);
    group.add(banner.sprite);
    group.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    scene.add(group);
    healStations.push({ ...def, group, auraRing, steamParticles, banner, cooldownTimer: 0, isSabotaged: false });
}

const STATION_DEFS = [
    { type: 'tea', room: "MUTFAK", x: 16.0, z: -6.5, heal: 35, speedBoost: 0, maxCooldown: 15 * 60, title: "🍵 KAÇAK ÇAY OCAĞI", subText: "Yaklaş: +35 HP Demli Kaçak Çay!" },
    { type: 'energy', room: "OYUN ODASI", x: -13.5, z: 1.5, heal: 30, speedBoost: 240, maxCooldown: 14 * 60, title: "⚡ RGB ENERJİ DOLABI", subText: "Yaklaş: +30 HP & Süper Hız!" },
    { type: 'coffee', room: "KIŞ BAHÇESİ", x: -14.5, z: 13.5, heal: 35, speedBoost: 60, maxCooldown: 15 * 60, title: "☕ KÖZDE TÜRK KAHVESİ", subText: "Yaklaş: +35 HP Köpüklü Türk Kahvesi!" },
    { type: 'med', room: "BANYO", x: -1.0, z: -15.5, heal: 40, speedBoost: 0, maxCooldown: 17 * 60, title: "➕ BANYO ECZA KÖŞESİ", subText: "Yaklaş: +40 HP Tam Pansuman!" }
];
STATION_DEFS.forEach(buildHealStation);

// 4. DETAYLI 3D SABOTAJ NOKTALARI
const sabotageNodes = [];
const SABOTAGE_DEFS = [
    { id: 'breaker', name: '⚡ Elektrik Şalter Panosu', room: 'OYUN ODASI', x: -21.1, z: 4.5, color: 0xffb703 },
    { id: 'valve', name: '🚰 Ana Su Vanası', room: 'BANYO', x: -5.1, z: -16.8, color: 0x00d2ff },
    { id: 'socket', name: '🔥 Doğalgaz Kombisi & Priz', room: 'MUTFAK', x: 21.1, z: -8.5, color: 0xff006e }
];

SABOTAGE_DEFS.forEach(def => {
    const g = new THREE.Group();
    g.position.set(def.x, 0, def.z);
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.3, 28),
        new THREE.MeshBasicMaterial({ color: def.color, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.35 });

    if (def.id === 'breaker') {
        const cabinet = createRoundedBox(0.48, 1.35, 1.02, 0.06, steelMat); cabinet.position.y = 1.38; g.add(cabinet);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.20, 0.92), new THREE.MeshStandardMaterial({ map: SHARED_HAZARD_TEX }));
        stripe.position.set(0.24, 1.85, 0); g.add(stripe);
        const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.45, 10), steelMat);
        leverArm.rotation.z = -0.5; leverArm.position.set(0.32, 1.35, 0.2); g.add(leverArm);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.32, 12), new THREE.MeshStandardMaterial({ color: 0xef233c, roughness: 0.3 }));
        handle.rotation.x = Math.PI / 2; handle.position.set(0.45, 1.52, 0.2); g.add(handle);
        const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 10), steelMat); conduit.position.set(0, 0.45, -0.2); g.add(conduit);
    } else if (def.id === 'valve') {
        const pipeV = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 14), steelMat); pipeV.position.y = 0.9; g.add(pipeV);
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 14), MAT_COPPER); flange.position.y = 1.15; g.add(flange);
        const wheelGroup = new THREE.Group(); wheelGroup.position.set(0, 1.15, 0.28);
        const redCast = new THREE.MeshStandardMaterial({ color: 0xd90429, metalness: 0.4, roughness: 0.4 });
        wheelGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 10, 20), redCast));
        for (let i = 0; i < 2; i++) {
            const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.70, 8), redCast);
            spoke.rotation.z = i * (Math.PI / 2); wheelGroup.add(spoke);
        }
        g.add(wheelGroup);
    } else {
        const boiler = createRoundedBox(0.56, 1.42, 0.96, 0.09, MAT_PORCELAIN); boiler.position.y = 1.42; g.add(boiler);
        const panel = createRoundedBox(0.06, 0.36, 0.68, 0.02, MAT_DARK); panel.position.set(-0.27, 1.15, 0); g.add(panel);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.20, 0.34), new THREE.MeshBasicMaterial({ color: 0x00f5d4 })); screen.position.set(-0.30, 1.18, -0.10); g.add(screen);
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0xff006e }));
        knob.rotation.z = Math.PI / 2; knob.position.set(-0.30, 1.15, 0.20); g.add(knob);
        [-0.24, 0, 0.24].forEach(pz => {
            const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.8, 8), MAT_COPPER); p.position.set(0, 0.4, pz); g.add(p);
        });
    }

    const banner = createStationBanner(def.name, "Yaklaş & Kurcala [Q] (3 sn)");
    g.add(banner.sprite);
    g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    scene.add(g);

    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.52, 8), new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.9 }));
    arrow.rotation.x = Math.PI / 2; arrow.visible = false; scene.add(arrow);

    sabotageNodes.push({ ...def, group: g, ring, banner, arrow, isBroken: false, nodeCooldown: 0 });
});

const healPopEffects = [];
function spawnHealVisualEffect(x, z, colorHex = 0x80ed99, maxScale = 1.03, startRadius = 0.85) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(startRadius * 0.6, startRadius, 24), new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.35, z); scene.add(ring);
    healPopEffects.push({ mesh: ring, life: 36, scaleMult: maxScale });
}

// ============================================================================
// 5. GERÇEKÇİ & ORGANİK 3D EV EŞYALARI (56 EŞYA)
// ============================================================================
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
    const fabricMat = getFabricMaterial(color);

    if (type === 'toilet') {
        const bowlPts = [
            new THREE.Vector2(0, 0), new THREE.Vector2(0.28, 0), new THREE.Vector2(0.24, 0.22),
            new THREE.Vector2(0.34, 0.36), new THREE.Vector2(0.46, 0.52), new THREE.Vector2(0.44, 0.56),
            new THREE.Vector2(0.32, 0.56), new THREE.Vector2(0.26, 0.38), new THREE.Vector2(0, 0.34)
        ];
        const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 20), MAT_PORCELAIN);
        bowl.position.set(0, 0, 0.14); bowl.scale.set(0.92, 1, 1.15); g.add(bowl);
        const water = new THREE.Mesh(new THREE.CircleGeometry(0.24, 16), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.08, transparent: true, opacity: 0.78 }));
        water.rotation.x = -Math.PI / 2; water.position.set(0, 0.37, 0.14); g.add(water);
        const seat = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 8, 20), MAT_PORCELAIN);
        seat.rotation.x = Math.PI / 2; seat.scale.set(0.92, 1.15, 1); seat.position.set(0, 0.58, 0.14); g.add(seat);
        const tank = createRoundedBox(0.76, 0.78, 0.34, 0.08, MAT_PORCELAIN); tank.position.set(0, 0.90, -0.28); g.add(tank);
        const tankCap = createRoundedBox(0.82, 0.09, 0.39, 0.03, MAT_PORCELAIN); tankCap.position.set(0, 1.30, -0.28); g.add(tankCap);
        const flushBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12), MAT_CHROME); flushBtn.position.set(0, 1.35, -0.28); g.add(flushBtn);
        const lid = createRoundedBox(0.66, 0.68, 0.07, 0.03, MAT_PORCELAIN); lid.position.set(0, 0.92, -0.07); lid.rotation.x = -0.14; g.add(lid);

    } else if (type === 'sink') {
        const pedPts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.28, 0), new THREE.Vector2(0.20, 0.16), new THREE.Vector2(0.16, 0.74), new THREE.Vector2(0.26, 0.86)];
        g.add(new THREE.Mesh(new THREE.LatheGeometry(pedPts, 18), MAT_PORCELAIN));
        const basin = createRoundedBox(1.02, 0.28, 0.72, 0.11, MAT_PORCELAIN); basin.position.set(0, 0.95, 0.06); g.add(basin);
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.08, -0.20), new THREE.Vector3(0, 1.32, -0.18), new THREE.Vector3(0, 1.34, 0.02), new THREE.Vector3(0, 1.24, 0.06)]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.032, 8, false), MAT_CHROME));
        const mirrorFrame = createRoundedBox(0.88, 0.96, 0.07, 0.04, MAT_DARK_WOOD); mirrorFrame.position.set(0, 1.72, -0.28); g.add(mirrorFrame);
        const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.84), new THREE.MeshStandardMaterial({ color: 0xa5f3fc, metalness: 0.85, roughness: 0.08 }));
        mirrorGlass.position.set(0, 1.72, -0.24); g.add(mirrorGlass);

    } else if (type === 'bathtub') {
        const outer = createRoundedBox(2.6, 0.84, 1.36, 0.26, MAT_PORCELAIN); outer.position.y = 0.44; g.add(outer);
        const water = createRoundedBox(2.2, 0.08, 1.0, 0.16, new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.08, transparent: true, opacity: 0.82 }));
        water.position.y = 0.82; g.add(water);
        [[-0.6, 0.1], [0.35, -0.18], [0.75, 0.12]].forEach(([fx, fz]) => {
            const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), MAT_PORCELAIN); f.position.set(fx, 0.88, fz); g.add(f);
        });
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 10), MAT_CHROME); pipe.position.set(-1.18, 0.95, 0); g.add(pipe);
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.16, 12), MAT_CHROME); head.rotation.z = -0.8; head.position.set(-1.02, 1.44, 0); g.add(head);

    } else if (type === 'laundry_basket') {
        const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, 0.68, 18, 1, false), MAT_WICKER);
        basket.position.y = 0.34; g.add(basket);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 8, 20), MAT_DARK_WOOD);
        rim.rotation.x = Math.PI / 2; rim.position.y = 0.68; g.add(rim);
        [-0.46, 0.46].forEach(hx => {
            const h = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12, Math.PI), MAT_DARK_WOOD);
            h.position.set(hx, 0.66, 0); h.rotation.y = Math.PI / 2; g.add(h);
        });
        const clothesPile = new THREE.Group();
        const clothCols = [0xef4444, 0x3b82f6, 0xfacc15, 0xec4899, 0x22c55e, 0xf8fafc];
        clothCols.forEach((cc, i) => {
            const ang = (i / clothCols.length) * Math.PI * 2;
            const r = i === 0 ? 0.02 : 0.21;
            const lump = new THREE.Mesh(new THREE.SphereGeometry(0.18 + (i % 2) * 0.05, 10, 8), getFabricMaterial(cc));
            lump.scale.set(1.2, 0.72, 1.0);
            lump.position.set(Math.cos(ang) * r, 0.70 + (i === 0 ? 0.14 : (i % 2) * 0.06), Math.sin(ang) * r);
            clothesPile.add(lump);
        });
        g.add(clothesPile);
        g.userData.clothesPile = clothesPile;

    } else if (type === 'ironing_board') {
        const board = createRoundedBox(1.65, 0.07, 0.56, 0.16, fabricMat); board.position.y = 0.92; g.add(board);
        [-0.45, 0.45].forEach(lx => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.12, 8), MAT_CHROME);
            leg.position.set(lx, 0.46, 0); leg.rotation.z = lx < 0 ? -0.42 : 0.42; g.add(leg);
        });
        const iron = createRoundedBox(0.32, 0.16, 0.18, 0.05, new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25 }));
        iron.position.set(0.55, 1.03, 0); g.add(iron);

    } else if (type === 'detergent') {
        const box = createRoundedBox(0.56, 0.68, 0.36, 0.05, new THREE.MeshStandardMaterial({ color, roughness: 0.35 })); box.position.y = 0.34; g.add(box);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.10, 12), new THREE.MeshStandardMaterial({ color: 0xef4444 })); cap.position.set(0.12, 0.72, 0); g.add(cap);

    } else if (type === 'water_jug') {
        const jugPts = [
            new THREE.Vector2(0, 0), new THREE.Vector2(0.28, 0), new THREE.Vector2(0.30, 0.12),
            new THREE.Vector2(0.29, 0.52), new THREE.Vector2(0.22, 0.70), new THREE.Vector2(0.11, 0.80), new THREE.Vector2(0.11, 0.90)
        ];
        const bottleMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, roughness: 0.1, metalness: 0.12 });
        g.add(new THREE.Mesh(new THREE.LatheGeometry(jugPts, 20), bottleMat));
        const waterFill = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.52, 16), new THREE.MeshStandardMaterial({ color: 0x0284c7, transparent: true, opacity: 0.65, roughness: 0.08 }));
        waterFill.position.y = 0.28; g.add(waterFill);
        const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.22, 14), MAT_PORCELAIN); pumpBody.position.y = 0.98; g.add(pumpBody);
        const pumpBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.08, 14), new THREE.MeshStandardMaterial({ color: 0x2563eb })); pumpBtn.position.y = 1.12; g.add(pumpBtn);
        const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 8), MAT_PORCELAIN); spout.rotation.z = 1.3; spout.position.set(0.18, 0.98, 0); g.add(spout);

    } else if (type === 'dining_table' || type === 'kitchen_table') {
        const w = type === 'dining_table' ? 2.95 : 2.25;
        const d = type === 'dining_table' ? 1.75 : 1.42;
        const top = createRoundedBox(w, 0.13, d, 0.05, type === 'dining_table' ? MAT_WOOD : MAT_LIGHT_WOOD); top.position.y = 0.92; g.add(top);
        const runner = createRoundedBox(w * 0.82, 0.03, d * 0.36, 0.01, getFabricMaterial(color)); runner.position.y = 0.99; g.add(runner);
        const hx = w / 2 - 0.18, hz = d / 2 - 0.16;
        [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.90, 10), MAT_DARK_WOOD);
            leg.position.set(lx, 0.45, lz); g.add(leg);
        });
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.14, 16), MAT_PORCELAIN); bowl.position.y = 1.06; g.add(bowl);
        [[0.07, 0xef4444], [-0.08, 0xfacc15], [0, 0x22c55e]].forEach(([ox, fc], i) => {
            const fr = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.4 }));
            fr.position.set(ox, 1.14, i === 2 ? 0.08 : -0.04); g.add(fr);
        });

    } else if (type === 'chair') {
        const seat = createRoundedBox(0.76, 0.11, 0.74, 0.04, fabricMat); seat.position.y = 0.56; g.add(seat);
        const back = createRoundedBox(0.74, 0.68, 0.11, 0.04, MAT_WOOD); back.position.set(0, 0.94, -0.32); g.add(back);
        const cushion = createRoundedBox(0.62, 0.44, 0.08, 0.03, fabricMat); cushion.position.set(0, 0.96, -0.26); g.add(cushion);
        [[-0.31, -0.30], [0.31, -0.30], [-0.31, 0.30], [0.31, 0.30]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.54, 8), MAT_DARK_WOOD);
            leg.position.set(lx, 0.27, lz); g.add(leg);
        });

    } else if (type === 'bookshelf') {
        const body = createRoundedBox(2.05, 2.15, 0.62, 0.05, MAT_DARK_WOOD); body.position.y = 1.08; g.add(body);
        const booksGroup = new THREE.Group();
        const bookColors = [0xef4444, 0x3b82f6, 0xfacc15, 0x10b981, 0xa855f7, 0xf97316, 0xec4899, 0x06b6d4];
        [0.45, 0.96, 1.48, 1.92].forEach((sy, rowIdx) => {
            const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.06, 0.54), MAT_WOOD);
            shelf.position.set(0, sy - 0.16, 0.04); g.add(shelf);
            for (let b = 0; b < 7; b++) {
                const bh = 0.26 + ((b + rowIdx) % 3) * 0.05;
                const bk = createRoundedBox(0.14, bh, 0.36, 0.02, new THREE.MeshStandardMaterial({ color: bookColors[(b + rowIdx * 3) % bookColors.length], roughness: 0.65 }));
                bk.position.set(-0.75 + b * 0.24, sy + bh / 2 - 0.13, 0.14);
                booksGroup.add(bk);
            }
        });
        g.add(booksGroup);
        g.userData.booksGroup = booksGroup;

    } else if (type === 'coffee_table') {
        const top = createRoundedBox(1.85, 0.11, 1.08, 0.06, MAT_WOOD); top.position.y = 0.52; g.add(top);
        const lower = createRoundedBox(1.55, 0.06, 0.82, 0.03, MAT_DARK_WOOD); lower.position.y = 0.22; g.add(lower);
        [[-0.78, -0.42], [0.78, -0.42], [-0.78, 0.42], [0.78, 0.42]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.50, 8), MAT_DARK_WOOD);
            leg.position.set(lx, 0.25, lz); g.add(leg);
        });
        const mag = createRoundedBox(0.45, 0.03, 0.34, 0.01, new THREE.MeshStandardMaterial({ color: 0xf43f5e })); mag.position.set(-0.35, 0.59, 0.12); mag.rotation.y = 0.2; g.add(mag);
        const rem = createRoundedBox(0.12, 0.04, 0.34, 0.01, MAT_DARK); rem.position.set(0.35, 0.59, -0.05); rem.rotation.y = -0.3; g.add(rem);

    } else if (type === 'wardrobe') {
        const body = createRoundedBox(2.15, 2.35, 0.96, 0.07, MAT_WOOD); body.position.y = 1.18; g.add(body);
        [-0.52, 0.52].forEach(dx => {
            const door = createRoundedBox(0.96, 2.12, 0.05, 0.02, MAT_LIGHT_WOOD); door.position.set(dx, 1.18, 0.48); g.add(door);
            const h = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), MAT_CHROME); h.position.set(dx < 0 ? -0.10 : 0.10, 1.15, 0.53); g.add(h);
        });

    } else if (type === 'nightstand') {
        const body = createRoundedBox(0.86, 0.72, 0.74, 0.05, MAT_WOOD); body.position.y = 0.38; g.add(body);
        [0.24, 0.52].forEach(dy => {
            const drawer = createRoundedBox(0.74, 0.22, 0.05, 0.02, MAT_LIGHT_WOOD); drawer.position.set(0, dy, 0.36); g.add(drawer);
            const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), MAT_CHROME); knob.position.set(0, dy, 0.41); g.add(knob);
        });
        const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.22, 12), MAT_CHROME); lampBase.position.y = 0.84; g.add(lampBase);
        const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.28, 14), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.45, roughness: 0.6 }));
        shade.position.y = 1.06; g.add(shade);

    } else if (type === 'floor_lamp') {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 16), MAT_DARK_WOOD); base.position.y = 0.04; g.add(base);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.75, 10), MAT_CHROME); pole.position.y = 0.92; g.add(pole);
        const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 0.46, 16), new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xf59e0b, emissiveIntensity: 0.5, roughness: 0.6 }));
        shade.position.y = 1.88; g.add(shade);

    } else if (type === 'potted_plant') {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.24, 0.52, 16), new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 })); pot.position.y = 0.26; g.add(pot);
        const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 14), new THREE.MeshStandardMaterial({ color: 0x3b2314 })); soil.position.y = 0.51; g.add(soil);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.65, 8), MAT_DARK_WOOD); trunk.position.y = 0.78; g.add(trunk);
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 });
        const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65 });
        for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), i % 2 === 0 ? leafMat : leafMat2);
            leaf.scale.set(1.4, 0.45, 0.85);
            leaf.position.set(Math.cos(ang) * 0.28, 1.08 + (i % 2) * 0.16, Math.sin(ang) * 0.28);
            leaf.rotation.y = -ang; leaf.rotation.z = 0.35; g.add(leaf);
        }

    } else if (type === 'stove') {
        const body = createRoundedBox(1.42, 1.24, 1.12, 0.06, MAT_PORCELAIN); body.position.y = 0.62; g.add(body);
        const ovenWindow = createRoundedBox(1.02, 0.62, 0.06, 0.03, MAT_DARK); ovenWindow.position.set(0, 0.52, 0.55); g.add(ovenWindow);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.92, 8), MAT_CHROME); handle.rotation.z = Math.PI / 2; handle.position.set(0, 0.88, 0.62); g.add(handle);
        [[-0.36, -0.24], [0.36, -0.24], [-0.36, 0.24], [0.36, 0.24]].forEach(([bx, bz]) => {
            const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.04, 14), MAT_DARK); burner.position.set(bx, 1.26, bz); g.add(burner);
        });

    } else if (type === 'pan') {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.30, 0.11, 18), MAT_DARK); body.position.y = 0.06; g.add(body);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.52, 8), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }));
        handle.rotation.z = Math.PI / 2; handle.position.set(0.56, 0.09, 0); g.add(handle);

    } else if (type === 'stool') {
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.32, 0.09, 16), fabricMat); top.position.y = 0.58; g.add(top);
        for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.58, 8), MAT_WOOD);
            leg.position.set(Math.cos(a) * 0.20, 0.28, Math.sin(a) * 0.20); g.add(leg);
        }

    } else if (type === 'mop_bucket') {
        const bkt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.52, 16), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 })); bkt.position.y = 0.26; g.add(bkt);
        const water = new THREE.Mesh(new THREE.CircleGeometry(0.28, 14), new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.1 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.46; g.add(water);
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.38, 8), MAT_WOOD); stick.position.set(0.14, 0.85, 0); stick.rotation.z = -0.22; g.add(stick);

    } else if (type === 'shoe_rack') {
        const body = createRoundedBox(1.65, 0.86, 0.62, 0.05, MAT_WOOD); body.position.y = 0.44; g.add(body);
        const cushion = createRoundedBox(1.58, 0.12, 0.56, 0.05, fabricMat); cushion.position.y = 0.92; g.add(cushion);

    } else if (type === 'gaming_chair') {
        const star = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.08, 5), MAT_DARK); star.position.y = 0.08; g.add(star);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 10), MAT_CHROME); stem.position.y = 0.30; g.add(stem);
        const seat = createRoundedBox(0.82, 0.16, 0.78, 0.06, MAT_DARK); seat.position.y = 0.54; g.add(seat);
        const back = createRoundedBox(0.76, 1.15, 0.18, 0.07, MAT_DARK); back.position.set(0, 1.12, -0.32); back.rotation.x = -0.1; g.add(back);
        const accent = createRoundedBox(0.36, 0.92, 0.06, 0.03, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25 })); accent.position.set(0, 1.14, -0.22); g.add(accent);

    } else if (type === 'beanbag') {
        const bag = new THREE.Mesh(new THREE.SphereGeometry(0.74, 16, 14), fabricMat); bag.scale.set(1.1, 0.78, 1.1); bag.position.y = 0.48; g.add(bag);

    } else if (type === 'speaker') {
        const cab = createRoundedBox(0.62, 1.48, 0.58, 0.06, MAT_DARK); cab.position.y = 0.74; g.add(cab);
        [0.44, 0.86, 1.22].forEach((wy, idx) => {
            const r = idx === 2 ? 0.11 : 0.19;
            const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 8, 16), new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? 0x00f5d4 : 0xff006e }));
            ring.position.set(0, wy, 0.30); g.add(ring);
        });

    } else if (type === 'sofa') {
        const base = createRoundedBox(3.75, 0.34, 1.48, 0.09, MAT_DARK_WOOD); base.position.y = 0.32; g.add(base);
        [[-1.68, -0.58], [1.68, -0.58], [-1.68, 0.58], [1.68, 0.58]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.24, 8), MAT_DARK_WOOD); leg.position.set(lx, 0.12, lz); g.add(leg);
        });
        for (let i = -1; i <= 1; i++) {
            const seat = createRoundedBox(1.12, 0.28, 1.24, 0.11, fabricMat); seat.position.set(i * 1.14, 0.58, 0.06); g.add(seat);
            const back = createRoundedBox(1.12, 0.78, 0.34, 0.12, fabricMat); back.position.set(i * 1.14, 1.02, -0.52); back.rotation.x = -0.14; g.add(back);
        }
        [-1.78, 1.78].forEach(ax => {
            const arm = createRoundedBox(0.32, 0.62, 1.48, 0.11, fabricMat); arm.position.set(ax, 0.68, 0); g.add(arm);
        });
        const cushion = createRoundedBox(0.52, 0.44, 0.22, 0.09, getFabricMaterial(0xfef3c7));
        cushion.position.set(-1.25, 0.88, -0.22); cushion.rotation.set(-0.2, 0.35, 0.15); g.add(cushion);

    } else if (type === 'armchair') {
        const base = createRoundedBox(1.62, 0.32, 1.44, 0.09, MAT_DARK_WOOD); base.position.y = 0.32; g.add(base);
        [[-0.65, -0.55], [0.65, -0.55], [-0.65, 0.55], [0.65, 0.55]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.038, 0.24, 8), MAT_DARK_WOOD); leg.position.set(lx, 0.12, lz); g.add(leg);
        });
        const seat = createRoundedBox(1.22, 0.30, 1.22, 0.12, fabricMat); seat.position.set(0, 0.58, 0.06); g.add(seat);
        const back = createRoundedBox(1.36, 0.88, 0.34, 0.13, fabricMat); back.position.set(0, 1.05, -0.50); back.rotation.x = -0.15; g.add(back);
        [-0.72, 0.72].forEach(ax => {
            const arm = createRoundedBox(0.28, 0.58, 1.40, 0.10, fabricMat); arm.position.set(ax, 0.68, 0); g.add(arm);
        });

    } else if (type === 'plasma_tv') {
        const consoleBase = createRoundedBox(2.25, 0.46, 0.78, 0.05, MAT_DARK_WOOD); consoleBase.position.y = 0.25; g.add(consoleBase);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.32, 10), MAT_CHROME); neck.position.set(0, 0.62, -0.05); g.add(neck);
        const bezel = createRoundedBox(2.15, 1.24, 0.12, 0.04, MAT_DARK); bezel.position.set(0, 1.32, -0.05); g.add(bezel);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.00, 1.10), new THREE.MeshStandardMaterial({ map: SHARED_PLASMA_SCREEN, emissive: 0xffffff, emissiveMap: SHARED_PLASMA_SCREEN, emissiveIntensity: 0.5, roughness: 0.08 }));
        screen.position.set(0, 1.32, 0.02); g.add(screen);
        const soundbar = createRoundedBox(1.35, 0.12, 0.18, 0.04, MAT_DARK); soundbar.position.set(0, 0.54, 0.22); g.add(soundbar);

    } else if (type === 'microwave') {
        const body = createRoundedBox(1.18, 0.68, 0.82, 0.08, MAT_PORCELAIN); body.position.y = 0.35; g.add(body);
        const glass = createRoundedBox(0.74, 0.46, 0.05, 0.02, MAT_DARK); glass.position.set(-0.14, 0.36, 0.40); g.add(glass);
        const clockDisp = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.10), new THREE.MeshBasicMaterial({ color: 0x4ade80 })); clockDisp.position.set(0.39, 0.52, 0.42); g.add(clockDisp);
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 12), MAT_CHROME); dial.rotation.x = Math.PI / 2; dial.position.set(0.39, 0.28, 0.42); g.add(dial);

    } else if (type === 'washer') {
        const body = createRoundedBox(1.48, 1.62, 1.38, 0.09, MAT_PORCELAIN); body.position.y = 0.82; g.add(body);
        const topPanel = createRoundedBox(1.42, 0.24, 0.06, 0.02, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 })); topPanel.position.set(0, 1.44, 0.68); g.add(topPanel);
        const progDial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 14), MAT_CHROME); progDial.rotation.x = Math.PI / 2; progDial.position.set(0, 1.44, 0.72); g.add(progDial);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.065, 10, 24), MAT_CHROME); rim.position.set(0, 0.74, 0.70); g.add(rim);
        const drum = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.1, metalness: 0.5 })); drum.position.set(0, 0.74, 0.705); g.add(drum);

    } else if (type === 'fridge') {
        const lowerDoor = createRoundedBox(1.74, 1.62, 1.48, 0.10, MAT_PORCELAIN); lowerDoor.position.y = 0.84; g.add(lowerDoor);
        const upperDoor = createRoundedBox(1.74, 0.86, 1.48, 0.10, MAT_PORCELAIN); upperDoor.position.y = 2.12; g.add(upperDoor);
        const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 8), MAT_CHROME); h1.position.set(-0.68, 1.25, 0.78); g.add(h1);
        const h2 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), MAT_CHROME); h2.position.set(-0.68, 2.05, 0.78); g.add(h2);
        [[0.25, 2.18, 0xef4444], [0.46, 2.02, 0xfacc15], [0.12, 1.95, 0x3b82f6]].forEach(([mx, my, mc]) => {
            const mag = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 10), new THREE.MeshStandardMaterial({ color: mc }));
            mag.rotation.x = Math.PI / 2; mag.position.set(mx, my, 0.75); g.add(mag);
        });

    } else if (type === 'bed') {
        const frame = createRoundedBox(3.75, 0.42, 4.15, 0.08, MAT_WOOD); frame.position.y = 0.24; g.add(frame);
        const headboard = createRoundedBox(3.78, 1.38, 0.28, 0.10, MAT_DARK_WOOD); headboard.position.set(0, 0.82, -1.96); g.add(headboard);
        const mattress = createRoundedBox(3.48, 0.38, 3.85, 0.14, MAT_PORCELAIN); mattress.position.set(0, 0.56, 0.05); g.add(mattress);
        const blanket = createRoundedBox(3.56, 0.36, 2.48, 0.15, fabricMat); blanket.position.set(0, 0.66, 0.78); g.add(blanket);
        const pillowMat = getFabricMaterial(0xfef9c3);
        [-0.86, 0.86].forEach(px => {
            const p = createRoundedBox(1.22, 0.26, 0.72, 0.11, pillowMat); p.position.set(px, 0.86, -1.32); p.rotation.x = 0.15; g.add(p);
        });

    } else if (type === 'pc_desk') {
        const top = createRoundedBox(2.92, 0.14, 1.44, 0.04, MAT_DARK_WOOD); top.position.y = 0.96; g.add(top);
        [[-1.32, -0.58], [1.32, -0.58], [-1.32, 0.58], [1.32, 0.58]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.94, 8), MAT_DARK); leg.position.set(lx, 0.47, lz); g.add(leg);
        });
        const monStand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.35, 8), MAT_DARK); monStand.position.set(-0.25, 1.18, -0.36); g.add(monStand);
        const monFrame = createRoundedBox(1.42, 0.84, 0.10, 0.04, MAT_DARK); monFrame.position.set(-0.25, 1.54, -0.36); g.add(monFrame);
        const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.30, 0.72), new THREE.MeshStandardMaterial({ map: SHARED_PC_SCREEN, emissive: 0xffffff, emissiveMap: SHARED_PC_SCREEN, emissiveIntensity: 0.55 }));
        monScreen.position.set(-0.25, 1.54, -0.30); g.add(monScreen);
        const tower = createRoundedBox(0.52, 0.92, 0.92, 0.05, MAT_DARK); tower.position.set(1.05, 1.48, -0.05); g.add(tower);
        const rgbStrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.12), new THREE.MeshBasicMaterial({ color: 0xc026d3 })); rgbStrip.position.set(0.78, 1.48, 0.25); g.add(rgbStrip);

    } else if (type === 'watermelon') {
        const melon = new THREE.Mesh(new THREE.SphereGeometry(0.50, 20, 16), new THREE.MeshStandardMaterial({ map: SHARED_MELON_TEX, roughness: 0.38 }));
        melon.scale.set(1.22, 0.92, 0.96); melon.position.y = 0.46; g.add(melon);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.18, 6), new THREE.MeshStandardMaterial({ color: 0x4d7c0f }));
        stem.position.set(0.54, 0.56, 0); stem.rotation.z = -0.9; g.add(stem);

    } else if (type === 'slipper') {
        const strapMat = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
        [-0.22, 0.22].forEach((ox, idx) => {
            const sg = new THREE.Group();
            const sole = createRoundedBox(0.30, 0.09, 0.74, 0.04, MAT_DARK); sole.position.y = 0.05; sg.add(sole);
            const strap = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.055, 8, 14, Math.PI), strapMat);
            strap.position.set(0, 0.08, 0.06); strap.scale.set(1.05, 0.85, 1.5); sg.add(strap);
            sg.position.set(ox, 0, idx === 0 ? -0.05 : 0.05); sg.rotation.y = idx === 0 ? 0.18 : -0.22; g.add(sg);
        });

    } else if (type === 'keyboard') {
        const chassis = createRoundedBox(1.06, 0.11, 0.44, 0.03, MAT_DARK); chassis.position.y = 0.07; chassis.rotation.x = 0.08; g.add(chassis);
        const keysPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.36), new THREE.MeshStandardMaterial({ map: SHARED_KB_TEX, emissive: 0xffffff, emissiveMap: SHARED_KB_TEX, emissiveIntensity: 0.42 }));
        keysPlane.rotation.x = -Math.PI / 2 + 0.08; keysPlane.position.y = 0.135; g.add(keysPlane);
        const glow = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.03, 0.46), new THREE.MeshBasicMaterial({ color: 0x06b6d4 })); glow.position.y = 0.02; g.add(glow);

    } else {
        const cushion = createRoundedBox(0.96, 0.36, 0.96, 0.15, fabricMat); cushion.position.y = 0.18; g.add(cushion);
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
        btn.position.set(0, 0.36, 0); btn.scale.set(1, 0.5, 1); g.add(btn);
    }

    g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    attachCustomGLBIfConfigured(g, type, type === 'fridge' || type === 'wardrobe' ? 2.3 : 1.2);
    return g;
}

const ALL_ITEMS = [
    // SALON
    { name: '3\'lü Salon Kanepesi', type: 'sofa', origX: -3.2, origZ: 2.8, color: 0xd48c46, weight: 'heavy' },
    { name: 'Salon Orta Sehpası', type: 'coffee_table', origX: -3.2, origZ: 5.8, color: 0x7d4f28, weight: 'medium' },
    { name: 'Büyük Plazma TV', type: 'plasma_tv', origX: -3.2, origZ: 10.2, color: 0x111111, weight: 'medium', isTech: true },
    { name: 'Tekli Berjer Koltuk', type: 'armchair', origX: -6.0, origZ: 5.8, color: 0xc85a32, weight: 'medium' },
    { name: 'Ahşap Kitaplık', type: 'bookshelf', origX: 8.2, origZ: -0.8, color: 0x6f4518, weight: 'heavy' },
    { name: 'Salon Yemek Masası', type: 'dining_table', origX: 7.2, origZ: 6.8, color: 0x9b2226, weight: 'heavy' },
    { name: 'Yemek Sandalyesi 1', type: 'chair', origX: 5.1, origZ: 6.1, color: 0xbc6c25, weight: 'light' },
    { name: 'Yemek Sandalyesi 2', type: 'chair', origX: 5.1, origZ: 7.5, color: 0xbc6c25, weight: 'light' },
    { name: 'Yemek Sandalyesi 3', type: 'chair', origX: 9.3, origZ: 6.1, color: 0xbc6c25, weight: 'light' },
    { name: 'Yemek Sandalyesi 4', type: 'chair', origX: 9.3, origZ: 7.5, color: 0xbc6c25, weight: 'light' },
    { name: 'Salon Lambaderi', type: 'floor_lamp', origX: -6.6, origZ: 9.6, color: 0xfef3c7, weight: 'light' },
    { name: 'Salon Saksı Bitkisi', type: 'potted_plant', origX: 10.6, origZ: 10.5, color: 0x16a34a, weight: 'medium' },
    { name: 'Pembe Yer Minderi', type: 'pillow', origX: 0.4, origZ: 4.8, color: 0xd6457a, weight: 'light' },
    { name: 'Anne Terliği', type: 'slipper', origX: 2.2, origZ: 8.2, color: 0xbc2c2c, weight: 'light' },

    // MUTFAK
    { name: 'Çift Kapılı Buzdolabı', type: 'fridge', origX: 19.8, origZ: -15.6, color: 0xd8dee9, weight: 'heavy' },
    { name: 'Mikrodalga Fırın', type: 'microwave', origX: 19.8, origZ: -12.0, color: 0xcdd6e0, weight: 'medium', isTech: true },
    { name: '19L Su Damacanası', type: 'water_jug', origX: 13.8, origZ: -16.2, color: 0x38bdf8, weight: 'medium' },
    { name: 'Yedek Damacana', type: 'water_jug', origX: 20.2, origZ: -4.5, color: 0x38bdf8, weight: 'medium' },
    { name: 'Fırınlı Ocak', type: 'stove', origX: 20.2, origZ: -1.2, color: 0xf8fafc, weight: 'heavy' },
    { name: 'Döküm Tava', type: 'pan', origX: 19.6, origZ: 1.8, color: 0x1e293b, weight: 'light' },
    { name: 'Diyarbakır Karpuzu', type: 'watermelon', origX: 16.6, origZ: 3.2, color: 0x2b9348, weight: 'medium' },
    { name: 'Mutfak Yemek Masası', type: 'kitchen_table', origX: 16.8, origZ: 6.8, color: 0x2a9d8f, weight: 'heavy' },
    { name: 'Mutfak Sandalyesi 1', type: 'chair', origX: 14.8, origZ: 6.8, color: 0xe76f51, weight: 'light' },
    { name: 'Mutfak Sandalyesi 2', type: 'chair', origX: 18.8, origZ: 6.8, color: 0xe76f51, weight: 'light' },
    { name: 'Mutfak Taburesi', type: 'stool', origX: 13.8, origZ: -7.8, color: 0xf4a261, weight: 'light' },

    // ÇAMAŞIR ODASI
    { name: 'Çamaşır Makinesi 1', type: 'washer', origX: 6.2, origZ: -16.2, color: 0xd8dee9, weight: 'heavy' },
    { name: 'Çamaşır Makinesi 2', type: 'washer', origX: 9.4, origZ: -16.2, color: 0xd8dee9, weight: 'heavy' },
    { name: 'Dolu Çamaşır Sepeti 1', type: 'laundry_basket', origX: 5.6, origZ: -10.5, color: 0xc89b66, weight: 'light' },
    { name: 'Dolu Çamaşır Sepeti 2', type: 'laundry_basket', origX: 10.2, origZ: -8.2, color: 0xc89b66, weight: 'light' },
    { name: 'Ütü Masası', type: 'ironing_board', origX: 5.8, origZ: -13.2, color: 0x60a5fa, weight: 'medium' },
    { name: 'Deterjan Bidonu', type: 'detergent', origX: 8.2, origZ: -13.2, color: 0x3b82f6, weight: 'light' },

    // BANYO
    { name: 'Porselen Klozet', type: 'toilet', origX: 2.3, origZ: -15.6, color: 0xffffff, weight: 'heavy' },
    { name: 'Ayaklı Banyo Lavabosu', type: 'sink', origX: 2.3, origZ: -11.0, color: 0xffffff, weight: 'medium' },
    { name: 'Banyo Küveti', type: 'bathtub', origX: -3.8, origZ: -11.8, color: 0xd8dee9, weight: 'heavy' },
    { name: 'Temizlik Kovası', type: 'mop_bucket', origX: -4.4, origZ: -7.8, color: 0x0284c7, weight: 'light' },
    { name: 'Banyo Taburesi', type: 'stool', origX: 2.4, origZ: -7.8, color: 0x38bdf8, weight: 'light' },

    // YATAK ODASI
    { name: 'Çift Kişilik Dev Yatak', type: 'bed', origX: -16.0, origZ: -14.2, color: 0x4895ef, weight: 'heavy' },
    { name: 'Sol Abajurlu Komodin', type: 'nightstand', origX: -19.2, origZ: -15.6, color: 0x7d4f28, weight: 'medium' },
    { name: 'Sağ Abajurlu Komodin', type: 'nightstand', origX: -12.6, origZ: -15.6, color: 0x7d4f28, weight: 'medium' },
    { name: 'Büyük Gardırop', type: 'wardrobe', origX: -8.0, origZ: -16.6, color: 0x6f4518, weight: 'heavy' },
    { name: 'Yatak Odası Pufu', type: 'pillow', origX: -19.8, origZ: -8.5, color: 0x8b5cf6, weight: 'light' },
    { name: 'Yatak Odası Lambaderi', type: 'floor_lamp', origX: -7.6, origZ: -8.0, color: 0xfef3c7, weight: 'light' },

    // OYUN ODASI
    { name: 'RGB Yayıncı Masası', type: 'pc_desk', origX: -18.8, origZ: 1.2, color: 0x7209b7, weight: 'heavy', isTech: true },
    { name: 'Oyuncu Koltuğu', type: 'gaming_chair', origX: -16.2, origZ: 1.5, color: 0xff006e, weight: 'medium' },
    { name: 'Mekanik Klavye', type: 'keyboard', origX: -12.5, origZ: 6.2, color: 0x2a9d8f, weight: 'light', isTech: true },
    { name: 'Oyun Sehpası', type: 'coffee_table', origX: -11.2, origZ: 7.6, color: 0x4b2e19, weight: 'medium' },
    { name: 'Armut Koltuk', type: 'beanbag', origX: -19.5, origZ: 8.0, color: 0xe63946, weight: 'light' },
    { name: 'RGB Kule Hoparlör', type: 'speaker', origX: -9.6, origZ: -0.4, color: 0x1e2230, weight: 'medium', isTech: true },

    // KIŞ BAHÇESİ & KORİDOR
    { name: 'Rattan Hasır Koltuk', type: 'armchair', origX: -19.6, origZ: 12.6, color: 0xc9a24d, weight: 'medium' },
    { name: 'Kış Bahçesi Bitkisi 1', type: 'potted_plant', origX: -20.5, origZ: 14.8, color: 0x16a34a, weight: 'medium' },
    { name: 'Kış Bahçesi Bitkisi 2', type: 'potted_plant', origX: -9.5, origZ: 14.6, color: 0x22c55e, weight: 'medium' },
    { name: 'Bahçe Taburesi', type: 'stool', origX: -11.2, origZ: 13.6, color: 0x84a98c, weight: 'light' },
    { name: 'Kış Bahçesi Minderi', type: 'pillow', origX: -17.4, origZ: 14.6, color: 0xf4a261, weight: 'light' },
    { name: 'Antre Ayakkabılık', type: 'shoe_rack', origX: -20.4, origZ: -4.0, color: 0x457b9d, weight: 'medium' },
    { name: 'Antre Saksısı', type: 'potted_plant', origX: -9.5, origZ: -4.2, color: 0x16a34a, weight: 'medium' },
    { name: 'Koridor Taburesi', type: 'stool', origX: 5.2, origZ: -4.2, color: 0xe9c46a, weight: 'light' }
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

// ============================================================================
// 6. FIRLATMA DAĞILMA EFEKTLERİ (ÇAMAŞIR SAÇILMASI, KİTAP UÇUŞMASI, SU SIÇRAMASI)
// ============================================================================
const scatterDebris = [];
const CLOTH_COLORS = [0xef4444, 0x3b82f6, 0xfacc15, 0xec4899, 0x22c55e, 0xf8fafc, 0xa855f7, 0xf97316];

function addScatterPiece(mesh, x, y, z, vx, vy, vz, life = 900) {
    if (scatterDebris.length >= 75) {
        const oldest = scatterDebris.shift();
        if (oldest && oldest.mesh) scene.remove(oldest.mesh);
    }
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    scene.add(mesh);
    scatterDebris.push({
        mesh, vx, vy, vz,
        rx: (Math.random() - 0.5) * 0.25,
        ry: (Math.random() - 0.5) * 0.25,
        rz: (Math.random() - 0.5) * 0.25,
        life, landed: false
    });
}

function spawnLaundryScatter(x, y, z) {
    for (let i = 0; i < 12; i++) {
        const col = CLOTH_COLORS[i % CLOTH_COLORS.length];
        const mesh = (i % 3 === 0)
            ? createRoundedBox(0.24, 0.06, 0.14, 0.02, getFabricMaterial(col))
            : createRoundedBox(0.38, 0.07, 0.34, 0.03, getFabricMaterial(col));
        const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 0.06 + Math.random() * 0.14;
        addScatterPiece(mesh, x, Math.max(0.55, y + 0.4), z, Math.cos(ang) * spd, 0.14 + Math.random() * 0.16, Math.sin(ang) * spd, 950);
    }
}

function spawnBookScatter(x, y, z) {
    for (let i = 0; i < 8; i++) {
        const col = CLOTH_COLORS[(i + 2) % CLOTH_COLORS.length];
        const book = createRoundedBox(0.30, 0.08, 0.22, 0.015, new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }));
        const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.5;
        const spd = 0.07 + Math.random() * 0.13;
        addScatterPiece(book, x, Math.max(0.7, y + 0.6), z, Math.cos(ang) * spd, 0.15 + Math.random() * 0.14, Math.sin(ang) * spd, 850);
    }
}

function spawnWaterSplash(x, y, z) {
    const dropMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.08, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 10; i++) {
        const drop = new THREE.Mesh(new THREE.SphereGeometry(0.09 + Math.random() * 0.05, 8, 8), dropMat);
        const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 0.08 + Math.random() * 0.12;
        addScatterPiece(drop, x, Math.max(0.4, y + 0.3), z, Math.cos(ang) * spd, 0.16 + Math.random() * 0.12, Math.sin(ang) * spd, 140);
    }
}

(function updateInteractivePropsLoop() {
    requestAnimationFrame(updateInteractivePropsLoop);

    for (let i = 0; i < worldItems.length; i++) {
        const it = worldItems[i];
        if (it.type === 'laundry_basket' || it.type === 'bookshelf' || it.type === 'water_jug') {
            if (it.isThrown && !it._scattered) {
                it._scattered = true;
                const p = it.group.position;
                if (it.type === 'laundry_basket') {
                    spawnLaundryScatter(p.x, p.y, p.z);
                    if (it.group.userData.clothesPile) it.group.userData.clothesPile.visible = false;
                    it._refillTimer = 300;
                } else if (it.type === 'bookshelf') {
                    spawnBookScatter(p.x, p.y, p.z);
                    if (it.group.userData.booksGroup) it.group.userData.booksGroup.visible = false;
                    it._refillTimer = 360;
                } else if (it.type === 'water_jug') {
                    spawnWaterSplash(p.x, p.y, p.z);
                    it._refillTimer = 120;
                }
            } else if (!it.isThrown && it._scattered) {
                it._refillTimer = (it._refillTimer || 0) - 1;
                if (it._refillTimer <= 0) {
                    it._scattered = false;
                    if (it.group.userData.clothesPile) it.group.userData.clothesPile.visible = true;
                    if (it.group.userData.booksGroup) it.group.userData.booksGroup.visible = true;
                }
            }
        }
    }

    for (let i = scatterDebris.length - 1; i >= 0; i--) {
        const d = scatterDebris[i];
        d.life--;
        if (!d.landed) {
            const nx = d.mesh.position.x + d.vx, nz = d.mesh.position.z + d.vz;
            if (canMoveTo(nx, nz, false, true)) {
                d.mesh.position.x = nx; d.mesh.position.z = nz;
            } else {
                d.vx *= -0.4; d.vz *= -0.4;
            }
            d.mesh.position.y += d.vy;
            d.vy -= 0.014;
            d.mesh.rotation.x += d.rx;
            d.mesh.rotation.y += d.ry;
            d.mesh.rotation.z += d.rz;

            if (d.mesh.position.y <= 0.04) {
                d.mesh.position.y = 0.04;
                d.vy *= -0.28; d.vx *= 0.55; d.vz *= 0.55;
                if (Math.abs(d.vy) < 0.02 && Math.hypot(d.vx, d.vz) < 0.015) {
                    d.landed = true;
                    d.mesh.rotation.x = 0; d.mesh.rotation.z = 0;
                }
            }
        }
        if (d.life < 60) d.mesh.scale.setScalar(Math.max(0.01, d.life / 60));
        if (d.life <= 0) {
            scene.remove(d.mesh);
            scatterDebris.splice(i, 1);
        }
    }
})();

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
// ============================================================================
// 3D PASTEL OYUNCAK EV (DOLLHOUSE) GÖRSEL YÜKSELTME KATMANI
// ============================================================================
(function applyPastelToyHouseTheme() {
    if (typeof THREE === 'undefined' || typeof scene === 'undefined' || typeof renderer === 'undefined') return;
    if (window.__pastelToyThemeApplied) return;
    window.__pastelToyThemeApplied = true;

    const DAY_SKY_COLOR = new THREE.Color(0x9bd7ff);
    const DAY_FOG_COLOR = new THREE.Color(0xc4e8ff);
    const NIGHT_SKY_COLOR = new THREE.Color(0x0b1224);
    const NIGHT_FOG_COLOR = new THREE.Color(0x0f172a);

    // 1. RENDERER & STÜDYO TON AYARI
    try {
        if (THREE.ACESFilmicToneMapping !== undefined) {
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.08;
        }
        if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
            renderer.outputColorSpace = THREE.SRGBColorSpace;
        } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
            renderer.outputEncoding = THREE.sRGBEncoding;
        }
    } catch (e) { }

    scene.background = DAY_SKY_COLOR.clone();
    scene.fog = new THREE.Fog(DAY_FOG_COLOR.getHex(), 38, 86);

    // 2. SICAK PASTEL AYDINLATMA (Mobilde ekstra gölge maliyeti oluşturmaz)
    if (typeof hemiLight !== 'undefined' && hemiLight) {
        hemiLight.color.setHex(0xfff7eb);
        hemiLight.groundColor.setHex(0xcbdcf5);
    }
    if (typeof dirLight !== 'undefined' && dirLight) {
        dirLight.color.setHex(0xfff0d8);
    }

    const pastelRimLight = new THREE.DirectionalLight(0xd8ecff, 0.34);
    pastelRimLight.position.set(-18, 20, -14);
    pastelRimLight.castShadow = false;
    scene.add(pastelRimLight);

    const pastelWarmBounce = new THREE.DirectionalLight(0xffe1c6, 0.22);
    pastelWarmBounce.position.set(16, 12, 18);
    pastelWarmBounce.castShadow = false;
    scene.add(pastelWarmBounce);

    // 3. KORUNMASI GEREKEN ETKİLEŞİMLİ ÖĞELERİ İŞARETLE
    const protectedRoots = new Set();
    function collectRoot(obj) {
        if (!obj) return;
        protectedRoots.add(obj);
    }
    if (typeof sabotageNodes !== 'undefined') {
        sabotageNodes.forEach(n => { collectRoot(n.mesh); collectRoot(n.group); collectRoot(n.arrow); collectRoot(n.banner); });
    }
    if (typeof healStations !== 'undefined') {
        healStations.forEach(s => { collectRoot(s.mesh); collectRoot(s.group); collectRoot(s.auraRing); collectRoot(s.banner); });
    }
    if (typeof slipperyPuddles !== 'undefined') {
        slipperyPuddles.forEach(p => { collectRoot(p.mesh); collectRoot(p.group); });
    }

    const doorRoots = new Set();
    if (typeof doors !== 'undefined') {
        doors.forEach(d => { if (d.pivot) doorRoots.add(d.pivot); if (d.mesh) doorRoots.add(d.mesh); });
    }
    const itemRoots = new Set();
    if (typeof worldItems !== 'undefined') {
        worldItems.forEach(it => { if (it.group) itemRoots.add(it.group); });
    }

    function hasAncestorIn(obj, rootSet) {
        let cur = obj;
        while (cur) {
            if (rootSet.has(cur)) return true;
            cur = cur.parent;
        }
        return false;
    }

    // 4. MAT VİNİL OYUNCAK MATERYAL DÖNÜŞÜMÜ VE MAKET DUVAR ÜST ŞERİDİ
    const wallCapMat = new THREE.MeshStandardMaterial({
        color: 0xfff4e6,
        roughness: 0.78,
        metalness: 0.02
    });
    const wallCapsToAdd = [];
    const tmpBox = new THREE.Box3();
    const tmpSize = new THREE.Vector3();
    const tmpCenter = new THREE.Vector3();
    const hsl = { h: 0, s: 0, l: 0 };

    scene.traverse(obj => {
        if (!obj.isMesh || !obj.material) return;
        if (hasAncestorIn(obj, protectedRoots)) return;

        const isItemMesh = hasAncestorIn(obj, itemRoots);
        const isDoorMesh = hasAncestorIn(obj, doorRoots);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];

        mats.forEach(mat => {
            if (!mat || mat.transparent && mat.opacity < 0.65) return;
            if ('roughness' in mat) mat.roughness = Math.max(0.62, Math.min(0.84, mat.roughness || 0.72));
            if ('metalness' in mat) mat.metalness = Math.min(0.08, mat.metalness || 0.04);

            // Dokusuz renkli yüzeyleri yumuşak pastel oyuncak paletine yaklaştır
            if (mat.color && !mat.map) {
                mat.color.getHSL(hsl);
                if (hsl.l < 0.22 && !isItemMesh) {
                    // Çok koyu duvar/zeminleri sıcak pastel gri-kreme aç
                    hsl.l = Math.min(0.76, hsl.l + 0.34);
                    hsl.s = Math.min(0.32, hsl.s);
                    mat.color.setHSL(hsl.h, hsl.s, hsl.l);
                } else {
                    // Aşırı sert doygunluğu yumuşatıp parlaklığı oyuncak estetiğine çek
                    hsl.s = Math.min(0.62, hsl.s * 0.85);
                    hsl.l = Math.max(0.46, Math.min(0.84, hsl.l * 0.92 + 0.09));
                    mat.color.setHSL(hsl.h, hsl.s, hsl.l);
                }
            }
            mat.needsUpdate = true;
        });

        // Kesit duvarları algıla ve üst kenarlarına temiz krem maket şeridi ekle
        if (!isItemMesh && !isDoorMesh && obj.geometry) {
            obj.updateWorldMatrix(true, false);
            tmpBox.setFromObject(obj);
            tmpBox.getSize(tmpSize);
            tmpBox.getCenter(tmpCenter);

            const isVerticalWall = tmpSize.y >= 1.7 && tmpSize.y <= 5.5 &&
                tmpBox.min.y <= 0.35 &&
                (tmpSize.x <= 0.85 || tmpSize.z <= 0.85) &&
                Math.max(tmpSize.x, tmpSize.z) >= 1.1;

            if (isVerticalWall) {
                const capGeo = new THREE.BoxGeometry(tmpSize.x + 0.05, 0.11, tmpSize.z + 0.05);
                const capMesh = new THREE.Mesh(capGeo, wallCapMat);
                capMesh.position.set(tmpCenter.x, tmpBox.max.y + 0.045, tmpCenter.z);
                capMesh.receiveShadow = false;
                capMesh.castShadow = false;
                wallCapsToAdd.push(capMesh);
            }
        }
    });
    wallCapsToAdd.forEach(m => scene.add(m));

    // 5. KODLA ÜRETİLEN PASTEL DOKUMA HALILAR (Z-fighting olmadan zemin üstünde)
    function createPastelRugTexture(baseHex, stripeA, stripeB) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, 256, 256);

        ctx.fillStyle = stripeA;
        ctx.fillRect(14, 14, 228, 228);
        ctx.fillStyle = baseHex;
        ctx.fillRect(28, 28, 200, 200);

        ctx.fillStyle = stripeB;
        for (let y = 44; y < 212; y += 28) {
            ctx.fillRect(36, y, 184, 10);
        }
        const tex = new THREE.CanvasTexture(c);
        if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    function addPastelRug(x, z, w, d, baseHex, stripeA, stripeB) {
        const geo = new THREE.PlaneGeometry(w, d);
        const mat = new THREE.MeshStandardMaterial({
            map: createPastelRugTexture(baseHex, stripeA, stripeB),
            roughness: 0.92,
            metalness: 0.0,
            polygonOffset: true,
            polygonOffsetFactor: -1
        });
        const rug = new THREE.Mesh(geo, mat);
        rug.rotation.x = -Math.PI / 2;
        rug.position.set(x, 0.018, z);
        scene.add(rug);
    }

    function findRoomCenter(keyword, fallbackX, fallbackZ) {
        if (typeof ROOMS !== 'undefined' && Array.isArray(ROOMS)) {
            const r = ROOMS.find(rm => String(rm.name || '').toUpperCase().includes(keyword));
            if (r) {
                if (typeof r.minX === 'number' && typeof r.maxX === 'number') {
                    return { x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 };
                }
                if (typeof r.x1 === 'number' && typeof r.x2 === 'number') {
                    return { x: (r.x1 + r.x2) / 2, z: (r.z1 + r.z2) / 2 };
                }
                if (typeof r.x === 'number' && typeof r.z === 'number') {
                    return { x: r.x, z: r.z };
                }
            }
        }
        return { x: fallbackX, z: fallbackZ };
    }

    const salonC = findRoomCenter('SALON', 0.0, 3.2);
    const yatakC = findRoomCenter('YATAK', -14.0, -11.0);
    const oyunC = findRoomCenter('OYUN', -14.5, 5.0);
    addPastelRug(salonC.x, salonC.z, 5.4, 3.8, '#ffe3cf', '#a8e6cf', '#ffd3b6');
    addPastelRug(yatakC.x, yatakC.z, 3.8, 2.8, '#ffd6e8', '#fff1f7', '#cdb4db');
    addPastelRug(oyunC.x, oyunC.z, 3.6, 2.6, '#d9d4ff', '#a0c4ff', '#bdb2ff');

    // 6. EŞYALARIN ALTINA SIFIR MALİYETLİ YUMUŞAK TEMAS GÖLGESİ (Mobilde 3D derinlik hissi)
    function createSoftShadowTexture() {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
        g.addColorStop(0, 'rgba(36, 26, 58, 0.30)');
        g.addColorStop(0.65, 'rgba(36, 26, 58, 0.12)');
        g.addColorStop(1, 'rgba(36, 26, 58, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        return new THREE.CanvasTexture(c);
    }

    if (typeof worldItems !== 'undefined' && Array.isArray(worldItems)) {
        const shadowMat = new THREE.MeshBasicMaterial({
            map: createSoftShadowTexture(),
            transparent: true,
            depthWrite: false
        });
        const unitCircle = new THREE.CircleGeometry(1, 18);

        worldItems.forEach(it => {
            if (!it || !it.group || it._contactShadow) return;
            tmpBox.setFromObject(it.group);
            tmpBox.getSize(tmpSize);
            const r = Math.max(0.45, Math.min(1.85, Math.max(tmpSize.x, tmpSize.z) * 0.62));
            const sh = new THREE.Mesh(unitCircle, shadowMat);
            sh.rotation.x = -Math.PI / 2;
            sh.scale.set(r, r, 1);
            sh.position.set(0, 0.015, 0);
            it.group.add(sh);
            it._contactShadow = sh;
        });
    }

    // 7. EVİN ETRAFINDA SÜZÜLEN POFUDUK 3D PASTEL BULUTLAR
    const clouds = [];
    const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.88,
        metalness: 0.0
    });
    const puffGeo = new THREE.SphereGeometry(1, 12, 10);

    function createFluffyCloud(x, y, z, scale) {
        const g = new THREE.Group();
        const puffs = [
            [0, 0, 0, 1.45],
            [-1.25, -0.18, 0.15, 1.05],
            [1.3, -0.15, -0.1, 1.1],
            [0.45, 0.45, 0.2, 0.95],
            [-0.55, 0.35, -0.15, 0.88]
        ];
        puffs.forEach(([px, py, pz, pr]) => {
            const m = new THREE.Mesh(puffGeo, cloudMat);
            m.position.set(px, py, pz);
            m.scale.set(pr, pr * 0.82, pr);
            g.add(m);
        });
        g.position.set(x, y, z);
        g.scale.setScalar(scale);
        scene.add(g);
        clouds.push({ group: g, baseX: x, baseY: y, phase: Math.random() * Math.PI * 2, speed: 0.004 + Math.random() * 0.004 });
    }

    const cloudSpots = [
        [-28, 3.5, -22, 1.6], [26, 4.2, -20, 1.8], [-32, 1.5, 4, 1.5],
        [30, 2.2, 6, 1.7], [-22, -1.0, 24, 1.4], [24, 0.5, 25, 1.5],
        [0, 5.5, -29, 2.0], [-14, 4.0, -28, 1.3], [15, 3.0, -27, 1.35]
    ];
    cloudSpots.forEach(([x, y, z, s]) => createFluffyCloud(x, y, z, s));

    // 8. HAFİF BULUT HAREKETİ, TEMAS GÖLGESİ VE ŞALTER KARARTMA UYUMU
    let themeTick = 0;
    function updatePastelAtmosphere() {
        requestAnimationFrame(updatePastelAtmosphere);
        themeTick++;
        if (themeTick % 2 !== 0) return;

        const t = themeTick * 0.012;
        clouds.forEach(c => {
            c.group.position.x = c.baseX + Math.sin(t * 0.35 + c.phase) * 2.4;
            c.group.position.y = c.baseY + Math.cos(t * 0.5 + c.phase) * 0.45;
        });

        // Elektrik sabotajında (blackoutTimer > 0) gökyüzünü ve dolgu ışıklarını karart
        const isBlackout = (typeof blackoutTimer !== 'undefined' && blackoutTimer > 0);
        const targetSky = isBlackout ? NIGHT_SKY_COLOR : DAY_SKY_COLOR;
        const targetFog = isBlackout ? NIGHT_FOG_COLOR : DAY_FOG_COLOR;
        scene.background.lerp(targetSky, 0.12);
        if (scene.fog) scene.fog.color.lerp(targetFog, 0.12);
        pastelRimLight.intensity = isBlackout ? 0.03 : 0.34;
        pastelWarmBounce.intensity = isBlackout ? 0.02 : 0.22;

        // Havadaki/fırlatılan eşyaların taban gölgesini gizle
        if (typeof worldItems !== 'undefined') {
            for (let i = 0; i < worldItems.length; i++) {
                const it = worldItems[i];
                if (it && it._contactShadow) {
                    it._contactShadow.visible = it.group.position.y < 0.15;
                }
            }
        }
    }
    updatePastelAtmosphere();
})();