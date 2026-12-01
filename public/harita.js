// ============================================================================
// MODÜL 1: 3D PASTEL OYUNCAK EV — HARİTA, ODALAR, ŞİFA & SABOTAJ (PARÇA 1/2)
// ============================================================================

const FIXED_CHAR_HEIGHT = 2.05;
const FIXED_STRIDE = 0.72;
const FIXED_CAM_DIST = 11.2;

// İleride public/models/ klasörüne özel .glb koymak istersen buraya ekleyebilirsin
const CUSTOM_GLB_MODELS = {};

// 1. SAHNE, GÖKYÜZÜ VE SICAK PASTEL IŞIKLANDIRMA
const DAY_SKY_COLOR = new THREE.Color(0x9bd7ff);
const DAY_FOG_COLOR = new THREE.Color(0xc4e8ff);
const NIGHT_SKY_COLOR = new THREE.Color(0x0b1224);
const NIGHT_FOG_COLOR = new THREE.Color(0x0f172a);

const scene = new THREE.Scene();
scene.background = DAY_SKY_COLOR.clone();
scene.fog = new THREE.Fog(DAY_FOG_COLOR.getHex(), 40, 88);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(2, 18, 22);
camera.lookAt(2, 1, 3);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
} else if (typeof THREE.sRGBEncoding !== 'undefined') {
    renderer.outputEncoding = THREE.sRGBEncoding;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
document.body.appendChild(renderer.domElement);

const hemiLight = new THREE.HemisphereLight(0xfff7eb, 0xcbdcf5, 0.62);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfff0d8, 0.72);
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

const pastelRimLight = new THREE.DirectionalLight(0xd8ecff, 0.34);
pastelRimLight.position.set(-18, 20, -14);
pastelRimLight.castShadow = false;
scene.add(pastelRimLight);

const pastelWarmBounce = new THREE.DirectionalLight(0xffe1c6, 0.22);
pastelWarmBounce.position.set(16, 12, 18);
pastelWarmBounce.castShadow = false;
scene.add(pastelWarmBounce);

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
    if (!tex) return tex;
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if (typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    return tex;
}

function createRoundedBox(w, h, d, radius = 0.10, material) {
    const b = Math.min(radius, w * 0.40, h * 0.40, d * 0.40);
    const iw = Math.max(0.01, w - b * 2);
    const ih = Math.max(0.01, h - b * 2);
    const id = Math.max(0.01, d - b * 2);
    const c = Math.min(b * 0.55, iw * 0.45, ih * 0.45);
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
        depth: id, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: b, bevelThickness: b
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
        ctx.fillStyle = (y % 8 === 0) ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
        ctx.fillRect(0, y, 64, 2);
    }
    for (let x = 0; x < 64; x += 4) {
        ctx.fillStyle = (x % 8 === 0) ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)';
        ctx.fillRect(x, 0, 2, 64);
    }
    const tex = markSRGB(new THREE.CanvasTexture(c));
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.84, metalness: 0.02 });
    FABRIC_MAT_CACHE[key] = mat;
    return mat;
}

function createWoodGrainTexture(baseHex, grainHex) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = grainHex; ctx.globalAlpha = 0.28;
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
    ctx.fillStyle = '#40b868'; ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#1f6e3a';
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
        grad.addColorStop(0, '#38bdf8'); grad.addColorStop(0.55, '#818cf8'); grad.addColorStop(1, '#f472b6');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 256, 160);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath(); ctx.arc(190, 50, 42, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(15,23,42,0.72)';
        ctx.fillRect(14, 118, 228, 28);
        ctx.fillStyle = '#80ed99'; ctx.font = 'bold 13px Segoe UI';
        ctx.fillText('▶ DERBİ ÖZETİ  |  4K SMART TV', 24, 137);
    } else {
        ctx.fillStyle = '#131b30'; ctx.fillRect(0, 0, 256, 160);
        ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 3; ctx.strokeRect(8, 8, 240, 144);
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
    ctx.fillStyle = '#1e293b';
    for (let x = -32; x < 160; x += 24) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 12, 0); ctx.lineTo(x + 28, 32); ctx.lineTo(x + 16, 32); ctx.closePath(); ctx.fill();
    }
    return markSRGB(new THREE.CanvasTexture(c));
}

function createKeyboardTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1e293b'; ctx.fillRect(0, 0, 256, 96);
    const colors = ['#fb7185', '#fbbf24', '#34d399', '#22d3ee', '#a78bfa'];
    for (let r = 0; r < 4; r++) {
        for (let col = 0; col < 13; col++) {
            const x = 8 + col * 18.5, y = 10 + r * 20;
            const w = (r === 3 && col === 4) ? 68 : 14;
            if (r === 3 && col > 4 && col < 8) continue;
            ctx.fillStyle = colors[(col + r) % colors.length]; ctx.fillRect(x, y, w, 14);
            ctx.fillStyle = '#334155'; ctx.fillRect(x + 1.5, y + 1.5, w - 3, 10);
        }
    }
    return markSRGB(new THREE.CanvasTexture(c));
}

function createWickerTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#deb484'; ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
        for (let x = 0; x < 128; x += 16) {
            ctx.fillStyle = ((x / 16 + y / 8) % 2 === 0) ? '#c89b66' : '#ecc99c';
            ctx.fillRect(x, y, 14, 6);
        }
    }
    const tex = markSRGB(new THREE.CanvasTexture(c));
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    return tex;
}

function createPizzaTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff3d6'; ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(64, 64, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ef4444';
    [[54, 52], [74, 56], [62, 74], [76, 74], [52, 68]].forEach(([px, py]) => {
        ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
    });
    return markSRGB(new THREE.CanvasTexture(c));
}

function createSoccerBallTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#1e293b';
    for (let y = 16; y < 128; y += 32) {
        for (let x = 16; x < 128; x += 32) {
            ctx.beginPath(); ctx.arc(x + ((y / 32) % 2) * 14, y, 9, 0, Math.PI * 2); ctx.fill();
        }
    }
    return markSRGB(new THREE.CanvasTexture(c));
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
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -1 })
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
        g.addColorStop(0, '#4f46e5'); g.addColorStop(0.5, '#fb923c'); g.addColorStop(1, '#fef08a');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 170);
        ctx.fillStyle = '#fffbeb'; ctx.beginPath(); ctx.arc(128, 92, 34, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.beginPath(); ctx.moveTo(0, 170); ctx.lineTo(0, 125); ctx.lineTo(75, 95); ctx.lineTo(145, 130); ctx.lineTo(215, 88); ctx.lineTo(256, 122); ctx.lineTo(256, 170); ctx.closePath(); ctx.fill();
    } else if (theme === 'abstract') {
        ctx.fillStyle = '#fff7ed'; ctx.fillRect(0, 0, 256, 170);
        ctx.fillStyle = '#fb7185'; ctx.beginPath(); ctx.arc(82, 85, 52, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(115, 25, 110, 82);
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.moveTo(90, 150); ctx.lineTo(175, 65); ctx.lineTo(235, 150); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 5; ctx.strokeRect(20, 20, 216, 130);
    } else if (theme === 'still_life') {
        ctx.fillStyle = '#fef3c7'; ctx.fillRect(0, 0, 256, 170);
        ctx.fillStyle = '#d97706'; ctx.fillRect(0, 122, 256, 48);
        ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.ellipse(115, 102, 30, 36, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(166, 116, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(192, 122, 15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#4ade80'; ctx.beginPath(); ctx.arc(110, 52, 22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fb7185'; ctx.beginPath(); ctx.arc(128, 48, 16, 0, Math.PI * 2); ctx.fill();
    } else if (theme === 'neon_game') {
        const g = ctx.createLinearGradient(0, 0, 256, 170);
        g.addColorStop(0, '#1e1b4b'); g.addColorStop(1, '#581c87');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 170);
        ctx.strokeStyle = '#00f5d4'; ctx.lineWidth = 4; ctx.strokeRect(12, 12, 232, 146);
        ctx.fillStyle = '#ff5a8a'; ctx.font = 'bold 28px monospace'; ctx.textAlign = 'center';
        ctx.fillText('EV KAOSU', 128, 82);
        ctx.fillStyle = '#00f5d4'; ctx.font = 'bold 16px monospace';
        ctx.fillText('GAME ON ● 2026', 128, 120);
    } else if (theme === 'botanical') {
        ctx.fillStyle = '#ecfdf5'; ctx.fillRect(0, 0, 256, 170);
        ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(128, 155); ctx.quadraticCurveTo(120, 85, 134, 25); ctx.stroke();
        ctx.fillStyle = '#4ade80';
        [[92, 115, -0.6], [164, 105, 0.6], [96, 68, -0.5], [162, 62, 0.5]].forEach(([lx, ly, rot]) => {
            ctx.save(); ctx.translate(lx, ly); ctx.rotate(rot);
            ctx.beginPath(); ctx.ellipse(0, 0, 30, 14, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        });
    } else {
        const g = ctx.createLinearGradient(0, 0, 0, 115);
        g.addColorStop(0, '#60a5fa'); g.addColorStop(1, '#dbeafe');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 115);
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(0, 115, 256, 55);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(114, 62, 28, 55);
        ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.moveTo(110, 62); ctx.lineTo(128, 36); ctx.lineTo(146, 62); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(48, 38, 18, 0, Math.PI * 2); ctx.fill();
    }
    return markSRGB(new THREE.CanvasTexture(c));
}

function addWallPainting(x, z, rotY, w, h, theme, frameColor = 0xd4a373) {
    const g = new THREE.Group();
    g.position.set(x, 1.58, z);
    g.rotation.y = rotY;
    const frame = createRoundedBox(w + 0.18, h + 0.18, 0.09, 0.04, new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.55, metalness: 0.1 }));
    g.add(frame);
    const canvas = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({
            map: createPaintingTexture(theme),
            roughness: 0.45,
            emissive: theme === 'neon_game' ? 0x3b0764 : 0x000000,
            emissiveIntensity: theme === 'neon_game' ? 0.45 : 0
        })
    );
    canvas.position.z = 0.05;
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

// Paylaşılan pastel dokular ve mat vinil materyaller
const SHARED_WOOD_TEX = createWoodGrainTexture('#d29a62', '#a86e3b');
const SHARED_DARK_WOOD_TEX = createWoodGrainTexture('#8c5a34', '#633c1e');
const SHARED_LIGHT_WOOD_TEX = createWoodGrainTexture('#ebc89e', '#c9a070');
const SHARED_MELON_TEX = createWatermelonTexture();
const SHARED_PLASMA_SCREEN = createScreenTexture('plasma');
const SHARED_PC_SCREEN = createScreenTexture('pc');
const SHARED_HAZARD_TEX = createHazardStripeTexture();
const SHARED_KB_TEX = createKeyboardTexture();
const SHARED_WICKER_TEX = createWickerTexture();
const SHARED_PIZZA_TEX = createPizzaTexture();
const SHARED_SOCCER_TEX = createSoccerBallTexture();

const MAT_WOOD = new THREE.MeshStandardMaterial({ map: SHARED_WOOD_TEX, roughness: 0.68, metalness: 0.03 });
const MAT_DARK_WOOD = new THREE.MeshStandardMaterial({ map: SHARED_DARK_WOOD_TEX, roughness: 0.72, metalness: 0.03 });
const MAT_LIGHT_WOOD = new THREE.MeshStandardMaterial({ map: SHARED_LIGHT_WOOD_TEX, roughness: 0.64, metalness: 0.02 });
const MAT_DARK = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.52, metalness: 0.14 });
const MAT_PORCELAIN = new THREE.MeshStandardMaterial({ color: 0xfffdf9, roughness: 0.28, metalness: 0.05 });
const MAT_CREAM = new THREE.MeshStandardMaterial({ color: 0xfff3e2, roughness: 0.50, metalness: 0.04 });
const MAT_CHROME = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.24 });
const MAT_COPPER = new THREE.MeshStandardMaterial({ color: 0xe09f3e, metalness: 0.55, roughness: 0.30 });
const MAT_WICKER = new THREE.MeshStandardMaterial({ map: SHARED_WICKER_TEX, roughness: 0.85 });

// 2. PASTEL ZEMİN DOKULARI VE 9 ODA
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
        ctx.strokeStyle = 'rgba(110, 74, 42, 0.22)';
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
    { name: "YATAK ODASI", minX: -22, maxX: -6, minZ: -18, maxZ: -6, floorType: 'parquet', c1: '#e9c8a6', c2: '#dfba95', isSlippery: false },
    { name: "BANYO", minX: -6, maxX: 4, minZ: -18, maxZ: -6, floorType: 'tile', c1: '#bfe6f7', c2: '#a8d9f0', grout: '#85bdd8', isSlippery: true, slipLabel: 'KÖPÜKLÜ ZEMİN 🫧' },
    { name: "ÇAMAŞIR ODASI", minX: 4, maxX: 12, minZ: -18, maxZ: -6, floorType: 'tile', c1: '#cde8f5', c2: '#b8dcee', grout: '#94bfd6', isSlippery: false },
    { name: "MUTFAK", minX: 12, maxX: 22, minZ: -18, maxZ: 10, floorType: 'tile', c1: '#f8e6ce', c2: '#eed8ba', grout: '#d6be9c', isSlippery: true, slipLabel: 'YAĞLI ZEMİN 🛢️' },
    { name: "KORİDOR / ANTRE", minX: -22, maxX: 12, minZ: -6, maxZ: -2, floorType: 'parquet', c1: '#e6c29a', c2: '#dbb488', isSlippery: false },
    { name: "OYUN ODASI", minX: -22, maxX: -8, minZ: -2, maxZ: 10, floorType: 'parquet', c1: '#c8c4dc', c2: '#b8b3cf', isSlippery: false },
    { name: "KIŞ BAHÇESİ", minX: -22, maxX: -8, minZ: 10, maxZ: 16, floorType: 'parquet', c1: '#d2dfc2', c2: '#c3d4b0', isSlippery: false },
    { name: "SALON", minX: -8, maxX: 12, minZ: -2, maxZ: 12, floorType: 'parquet', c1: '#f0cfa8', c2: '#e4be92', isSlippery: false },
    { name: "TERAS (DAR ELEME BALKONU)", minX: -1, maxX: 6, minZ: 12, maxZ: 17, floorType: 'tile', c1: '#e07a7a', c2: '#d26868', grout: '#a84a4a', isSlippery: false, isTerrace: true }
];

const wallBoxes = [];
const doors = [];

function createTextPlane(text, isTerrace, slipLabel) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = isTerrace ? 'rgba(255,250,250,0.92)' : 'rgba(55, 42, 34, 0.42)';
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
        new THREE.PlaneGeometry(w - 0.14, d - 0.14),
        new THREE.MeshStandardMaterial({ map: floorTex, roughness: r.floorType === 'tile' ? 0.36 : 0.78, metalness: 0.04 })
    );
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, cz); floor.receiveShadow = true;
    scene.add(floor);
    const label = createTextPlane(r.name, r.isTerrace, r.slipLabel);
    label.position.set(cx, 0.032, cz); scene.add(label);
});

// Evin altındaki kalın pastel maket tabanı
const houseBase = createRoundedBox(45.2, 0.9, 36.2, 0.25, new THREE.MeshStandardMaterial({ color: 0xe6d5c3, roughness: 0.85 }));
houseBase.position.set(0, -0.46, -0.5);
scene.add(houseBase);

// Pastel Dekoratif Halılar
const salonRug = createRugMesh(7.6, 5.8, '#ffe3cf', '#f4a261', '#a8e6cf');
salonRug.position.set(-2.6, 0.016, 5.6); scene.add(salonRug);

const diningRug = createRugMesh(5.2, 3.8, '#d8f3dc', '#74c69d', '#ffe5d9');
diningRug.position.set(7.2, 0.016, 6.8); scene.add(diningRug);

const bedroomRug = createRugMesh(5.8, 3.8, '#ffd6e8', '#f28482', '#cdb4db');
bedroomRug.position.set(-14.2, 0.016, -10.2); scene.add(bedroomRug);

const gameRug = createRugMesh(5.2, 3.8, '#dcd6f7', '#a6b1e1', '#f472b6');
gameRug.position.set(-14.5, 0.016, 5.0); scene.add(gameRug);

const hallRunner = createRugMesh(14.0, 1.9, '#fde2c4', '#f4a261', '#fff8f0');
hallRunner.position.set(-4.0, 0.016, -4.0); scene.add(hallRunner);

// Kaygan Birikintiler
const slipperyPuddles = [];
function addWaterPuddle(x, z, radius, label, isPermanent = false, style = 'water') {
    const group = new THREE.Group();
    group.position.set(x, 0.025, z);
    const colorHex = style === 'oil' ? 0xe9b44c : (style === 'foam' ? 0xe0fbfc : 0x38bdf8);
    const mainPuddle = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 24),
        new THREE.MeshStandardMaterial({
            color: colorHex, roughness: style === 'oil' ? 0.08 : 0.14, metalness: style === 'oil' ? 0.35 : 0.15,
            transparent: true, opacity: style === 'foam' ? 0.80 : 0.68
        })
    );
    mainPuddle.rotation.x = -Math.PI / 2;
    group.add(mainPuddle);

    if (style === 'foam') {
        const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
        for (let i = 0; i < 6; i++) {
            const b = new THREE.Mesh(new THREE.SphereGeometry(0.12 + (i % 2) * 0.07, 10, 10), bubbleMat);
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

// Pastel Duvarlar & Maket Üst Şeritleri
function addWall(x1, z1, x2, z2, h = 2.65, color = 0xf4ece1, isRail = false) {
    const w = Math.abs(x2 - x1) || 0.40, d = Math.abs(z2 - z1) || 0.40;
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.80, metalness: 0.02 }));
    wall.position.set(cx, h / 2, cz); wall.castShadow = true; wall.receiveShadow = true; scene.add(wall);

    const cap = createRoundedBox(w + 0.08, 0.14, d + 0.08, 0.04, new THREE.MeshStandardMaterial({
        color: isRail ? 0xffb703 : 0xfff8ef, roughness: 0.60, metalness: isRail ? 0.25 : 0.02
    }));
    cap.position.set(cx, h + 0.05, cz); scene.add(cap);

    if (!isRail) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.18, d + 0.05), new THREE.MeshStandardMaterial({ color: 0xe2d2be, roughness: 0.72 }));
        trim.position.set(cx, 0.09, cz); scene.add(trim);
    }
    wallBoxes.push({ minX: cx - w / 2 - 0.34, maxX: cx + w / 2 + 0.34, minZ: cz - d / 2 - 0.34, maxZ: cz + d / 2 + 0.34, isRail });
}

function createDoor(hingeX, hingeZ, width, isVertical) {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0, hingeZ);
    const doorMesh = createRoundedBox(isVertical ? 0.20 : width, 2.25, isVertical ? width : 0.20, 0.05, MAT_WOOD);
    doorMesh.position.set(isVertical ? 0 : width / 2, 1.12, isVertical ? width / 2 : 0);
    doorMesh.castShadow = true;
    pivot.add(doorMesh);

    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.65, roughness: 0.25 }));
    handle.position.set(isVertical ? 0.13 : width - 0.35, 1.05, isVertical ? width - 0.35 : 0.13);
    pivot.add(handle);

    scene.add(pivot);
    doors.push({
        pivot,
        centerX: isVertical ? hingeX : hingeX + width / 2,
        centerZ: isVertical ? hingeZ + width / 2 : hingeZ,
        isVertical, currentAngle: 0, targetAngle: 0
    });
}

function addHWallWithDoor(x1, x2, z, doorCenterX, doorWidth = 2.6, color = 0xf4ece1) {
    const leftEnd = doorCenterX - doorWidth / 2, rightStart = doorCenterX + doorWidth / 2;
    if (leftEnd > x1) addWall(x1, z, leftEnd, z, 2.65, color);
    if (x2 > rightStart) addWall(rightStart, z, x2, z, 2.65, color);
    createDoor(leftEnd, z, doorWidth, false);
}

function addVWallWithDoor(x, z1, z2, doorCenterZ, doorWidth = 2.6, color = 0xf4ece1) {
    const topEnd = doorCenterZ - doorWidth / 2, bottomStart = doorCenterZ + doorWidth / 2;
    if (topEnd > z1) addWall(x, z1, x, topEnd, 2.65, color);
    if (z2 > bottomStart) addWall(x, bottomStart, x, z2, 2.65, color);
    createDoor(x, topEnd, doorWidth, true);
}

addWall(-22, -18, 22, -18, 2.65, 0xf6ede2); addWall(-22, -18, -22, 16, 2.65, 0xf3e4ee);
addWall(22, -18, 22, 10, 2.65, 0xe8f3ec); addWall(12, 10, 22, 10, 2.65, 0xe8f3ec);
addWall(12, 10, 12, 12, 2.65, 0xf9ebdc); addWall(-22, 16, -8, 16, 2.65, 0xe6f2e2);
addWall(-8, 12, -8, 16, 2.65, 0xe6f2e2); addWall(-8, 12, -1, 12, 2.65, 0xf9ebdc);
addWall(6, 12, 12, 12, 2.65, 0xf9ebdc); addHWallWithDoor(-1, 6, 12, 2.5, 2.3, 0xf9ebdc);
addWall(-1, 12, -1, 17, 1.15, 0x94a3b8, true);
addWall(6, 12, 6, 17, 1.15, 0x94a3b8, true);
addWall(-1, 17, 6, 17, 0.85, 0xe63946, true);

addWall(-6, -18, -6, -6, 2.65, 0xe4f1f8); addWall(4, -18, 4, -6, 2.65, 0xe4f1f8);
addVWallWithDoor(12, -18, -6, -12, 2.5, 0xe8f3ec);
addHWallWithDoor(-22, -6, -6, -14, 2.6, 0xf5e5ef);
addHWallWithDoor(-6, 4, -6, -1, 2.6, 0xe4f1f8);
addHWallWithDoor(4, 12, -6, 8, 2.6, 0xe4f1f8);
addHWallWithDoor(-22, -8, -2, -15, 2.6, 0xeae6f7);
addHWallWithDoor(-8, 12, -2, 2, 3.0, 0xf9ebdc);
addVWallWithDoor(-8, -2, 10, 4, 2.6, 0xf9ebdc);
addVWallWithDoor(12, -6, 10, 2, 2.8, 0xe8f3ec);
addHWallWithDoor(-22, -8, 10, -15, 2.6, 0xe6f2e2);
addVWallWithDoor(-8, 10, 12, 11, 2.0, 0xe6f2e2);

// DUVAR TABLOLARI & POSTERLER
addWallPainting(-3.5, -1.78, 0, 2.6, 1.4, 'sunset', 0xd4a373);
addWallPainting(5.4, -1.78, 0, 1.8, 1.3, 'abstract', 0x64748b);
addWallPainting(8.8, 11.78, Math.PI, 2.3, 1.35, 'still_life', 0xc98a5b);
addWallPainting(-7.78, 7.6, Math.PI / 2, 1.9, 1.25, 'istanbul', 0xd4a373);
addWallPainting(-16.0, -17.78, 0, 2.8, 1.35, 'istanbul', 0xc98a5b);
addWallPainting(-9.2, -5.78, 0, 1.8, 1.15, 'botanical', 0x52b788);
addWallPainting(4.5, -5.78, 0, 1.7, 1.15, 'abstract', 0x64748b);
addWallPainting(-21.78, 0.2, Math.PI / 2, 2.1, 1.3, 'neon_game', 0x22d3ee);
addWallPainting(-21.78, 7.6, Math.PI / 2, 1.9, 1.25, 'neon_game', 0xd946ef);
addWallPainting(21.78, 5.5, -Math.PI / 2, 2.0, 1.25, 'still_life', 0xd4a373);
addWallPainting(-18.5, 15.78, Math.PI, 2.0, 1.2, 'botanical', 0x52b788);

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
        new THREE.MeshBasicMaterial({ color: 0x80ed99, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    auraRing.rotation.x = -Math.PI / 2; auraRing.position.y = 0.03; group.add(auraRing);

    if (def.type === 'tea') {
        const top = createRoundedBox(1.94, 0.16, 1.18, 0.07, MAT_WOOD); top.position.y = 0.92; group.add(top);
        const shelf = createRoundedBox(1.72, 0.10, 0.96, 0.04, MAT_LIGHT_WOOD); shelf.position.y = 0.35; group.add(shelf);
        [[-0.8, -0.45], [0.8, -0.45], [-0.8, 0.45], [0.8, 0.45]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.9, 12), MAT_DARK_WOOD);
            leg.position.set(lx, 0.45, lz); group.add(leg);
        });
        const potBottomPts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.26, 0), new THREE.Vector2(0.34, 0.16), new THREE.Vector2(0.30, 0.34), new THREE.Vector2(0.20, 0.40)];
        const potBottom = new THREE.Mesh(new THREE.LatheGeometry(potBottomPts, 20), new THREE.MeshStandardMaterial({ color: 0xe11d48, metalness: 0.35, roughness: 0.28 }));
        potBottom.position.set(-0.35, 0.99, 0); group.add(potBottom);
        const potTopPts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.18, 0), new THREE.Vector2(0.25, 0.14), new THREE.Vector2(0.21, 0.28), new THREE.Vector2(0.14, 0.33), new THREE.Vector2(0, 0.36)];
        const potTop = new THREE.Mesh(new THREE.LatheGeometry(potTopPts, 20), MAT_CHROME);
        potTop.position.set(-0.35, 1.38, 0); group.add(potTop);
        const handleLoop = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.028, 10, 16, Math.PI), MAT_DARK_WOOD);
        handleLoop.rotation.z = -Math.PI / 2; handleLoop.position.set(-0.62, 1.52, 0); group.add(handleLoop);
        const g1 = createTurkishTeaGlass(); g1.position.set(0.35, 0.99, 0.18); group.add(g1);
        const g2 = createTurkishTeaGlass(); g2.position.set(0.62, 0.99, -0.15); group.add(g2);
    } else if (def.type === 'energy') {
        const body = createRoundedBox(1.34, 1.64, 1.06, 0.14, MAT_DARK); body.position.y = 0.82; group.add(body);
        const innerGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.24), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
        innerGlow.position.set(0, 0.82, 0.51); group.add(innerGlow);
        const canColors = [0x00f5d4, 0xff5a8a, 0xfde047, 0x80ed99];
        for (let row = 0; row < 2; row++) {
            for (let col = 0; col < 4; col++) {
                const can = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.078, 0.078, 0.24, 12),
                    new THREE.MeshStandardMaterial({ color: canColors[(col + row) % 4], metalness: 0.55, roughness: 0.22, emissive: canColors[(col + row) % 4], emissiveIntensity: 0.25 })
                );
                can.position.set(-0.33 + col * 0.22, 0.56 + row * 0.46, 0.53); group.add(can);
            }
        }
        const glassDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1.28), new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.28, roughness: 0.06 }));
        glassDoor.position.set(0, 0.82, 0.57); group.add(glassDoor);
    } else if (def.type === 'coffee') {
        const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.92, 0.14, 24), MAT_WOOD); tableTop.position.y = 0.76; group.add(tableTop);
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 0.72, 18), MAT_DARK_WOOD); ped.position.y = 0.36; group.add(ped);
        const emberBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.38, 0.16, 20), MAT_COPPER); emberBowl.position.set(-0.22, 0.88, 0); group.add(emberBowl);
        const sand = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.04, 20), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.45, roughness: 0.9 }));
        sand.position.set(-0.22, 0.95, 0); group.add(sand);
        const cezve = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.28, 16), MAT_COPPER); cezve.position.set(-0.22, 1.08, 0); group.add(cezve);
        const cezveSap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.42, 10), MAT_DARK_WOOD);
        cezveSap.rotation.z = -1.25; cezveSap.position.set(-0.46, 1.18, 0); group.add(cezveSap);
        [0.18, -0.22].forEach(fz => {
            const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.07, 0.14, 14), MAT_PORCELAIN);
            cup.position.set(0.42, 0.89, fz); group.add(cup);
        });
    } else if (def.type === 'med') {
        const cab = createRoundedBox(1.44, 1.46, 0.90, 0.14, MAT_PORCELAIN); cab.position.y = 0.73; group.add(cab);
        const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 22), MAT_PORCELAIN);
        badge.rotation.x = Math.PI / 2; badge.position.set(0, 0.88, 0.45); group.add(badge);
        const crossMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.22, roughness: 0.35 });
        const c1 = createRoundedBox(0.46, 0.14, 0.06, 0.03, crossMat); c1.position.set(0, 0.88, 0.47); group.add(c1);
        const c2 = createRoundedBox(0.14, 0.46, 0.06, 0.03, crossMat); c2.position.set(0, 0.88, 0.47); group.add(c2);
    }

    const steamParticles = [];
    for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.46 }));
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
        new THREE.MeshBasicMaterial({ color: def.color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.38 });

    if (def.id === 'breaker') {
        const cabinet = createRoundedBox(0.50, 1.38, 1.04, 0.10, steelMat); cabinet.position.y = 1.38; g.add(cabinet);
        const stripe = createRoundedBox(0.06, 0.20, 0.90, 0.02, new THREE.MeshStandardMaterial({ map: SHARED_HAZARD_TEX }));
        stripe.position.set(0.24, 1.85, 0); g.add(stripe);
        const leverArm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.45, 12), steelMat);
        leverArm.rotation.z = -0.5; leverArm.position.set(0.32, 1.35, 0.2); g.add(leverArm);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.34, 14), new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.35 }));
        handle.rotation.x = Math.PI / 2; handle.position.set(0.45, 1.52, 0.2); g.add(handle);
        const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 12), steelMat); conduit.position.set(0, 0.45, -0.2); g.add(conduit);
    } else if (def.id === 'valve') {
        const pipeV = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 16), steelMat); pipeV.position.y = 0.9; g.add(pipeV);
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 16), MAT_COPPER); flange.position.y = 1.15; g.add(flange);
        const wheelGroup = new THREE.Group(); wheelGroup.position.set(0, 1.15, 0.28);
        const redCast = new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.3, roughness: 0.42 });
        wheelGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 12, 24), redCast));
        for (let i = 0; i < 2; i++) {
            const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.70, 10), redCast);
            spoke.rotation.z = i * (Math.PI / 2); wheelGroup.add(spoke);
        }
        g.add(wheelGroup);
    } else {
        const boiler = createRoundedBox(0.58, 1.44, 0.98, 0.13, MAT_PORCELAIN); boiler.position.y = 1.42; g.add(boiler);
        const panel = createRoundedBox(0.07, 0.36, 0.68, 0.03, MAT_DARK); panel.position.set(-0.27, 1.15, 0); g.add(panel);
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.20, 0.34), new THREE.MeshBasicMaterial({ color: 0x00f5d4 })); screen.position.set(-0.31, 1.18, -0.10); g.add(screen);
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 14), new THREE.MeshStandardMaterial({ color: 0xf43f5e }));
        knob.rotation.z = Math.PI / 2; knob.position.set(-0.31, 1.15, 0.20); g.add(knob);
        [-0.24, 0, 0.24].forEach(pz => {
            const p = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.8, 10), MAT_COPPER); p.position.set(0, 0.4, pz); g.add(p);
        });
    }

    const banner = createStationBanner(def.name, "Yaklaş & Kurcala [Q] (3 sn)");
    g.add(banner.sprite);
    g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    scene.add(g);

    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.52, 10), new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.9 }));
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
// 5. TAMAMEN YUVARLATILMIŞ GERÇEKÇİ 3D EV EŞYALARI (85 EŞYA — PARÇA 2/2)
// ============================================================================
const worldItems = [];
let heldItem = null;

const placementPreview = new THREE.Group();
const prevPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.2),
    new THREE.MeshBasicMaterial({ color: 0x80ed99, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
);
prevPlane.rotation.x = -Math.PI / 2;
const prevRing = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 0.92, 4),
    new THREE.MeshBasicMaterial({ color: 0xffb800, side: THREE.DoubleSide })
);
prevRing.rotation.x = -Math.PI / 2;
prevRing.rotation.z = Math.PI / 4;
placementPreview.add(prevPlane);
placementPreview.add(prevRing);
placementPreview.position.y = 0.04;
placementPreview.visible = false;
scene.add(placementPreview);

function buildDetailedItemMesh(type, color) {
    const g = new THREE.Group();
    const fabricMat = getFabricMaterial(color);
    const softAccentMat = new THREE.MeshStandardMaterial({ color, roughness: 0.52, metalness: 0.06 });

    if (type === 'toilet') {
        const bowlPts = [
            new THREE.Vector2(0, 0), new THREE.Vector2(0.28, 0), new THREE.Vector2(0.24, 0.22),
            new THREE.Vector2(0.36, 0.38), new THREE.Vector2(0.47, 0.54), new THREE.Vector2(0.45, 0.58),
            new THREE.Vector2(0.32, 0.58), new THREE.Vector2(0.26, 0.38), new THREE.Vector2(0, 0.34)
        ];
        const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 24), MAT_PORCELAIN);
        bowl.position.set(0, 0, 0.14); bowl.scale.set(0.94, 1, 1.15); g.add(bowl);
        const water = new THREE.Mesh(new THREE.CircleGeometry(0.24, 18), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.08, transparent: true, opacity: 0.78 }));
        water.rotation.x = -Math.PI / 2; water.position.set(0, 0.38, 0.14); g.add(water);
        const seat = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.062, 12, 24), MAT_PORCELAIN);
        seat.rotation.x = Math.PI / 2; seat.scale.set(0.94, 1.15, 1); seat.position.set(0, 0.60, 0.14); g.add(seat);
        const tank = createRoundedBox(0.78, 0.80, 0.36, 0.13, MAT_PORCELAIN); tank.position.set(0, 0.90, -0.28); g.add(tank);
        const tankCap = createRoundedBox(0.84, 0.11, 0.42, 0.05, MAT_PORCELAIN); tankCap.position.set(0, 1.31, -0.28); g.add(tankCap);
        const flushBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 14), MAT_CHROME); flushBtn.position.set(0, 1.37, -0.28); g.add(flushBtn);
        const lid = createRoundedBox(0.68, 0.70, 0.09, 0.05, MAT_PORCELAIN); lid.position.set(0, 0.94, -0.06); lid.rotation.x = -0.14; g.add(lid);

    } else if (type === 'sink') {
        const pedPts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.30, 0), new THREE.Vector2(0.22, 0.16), new THREE.Vector2(0.17, 0.74), new THREE.Vector2(0.28, 0.86)];
        g.add(new THREE.Mesh(new THREE.LatheGeometry(pedPts, 20), MAT_PORCELAIN));
        const basin = createRoundedBox(1.06, 0.30, 0.76, 0.14, MAT_PORCELAIN); basin.position.set(0, 0.95, 0.06); g.add(basin);
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.08, -0.20), new THREE.Vector3(0, 1.34, -0.18), new THREE.Vector3(0, 1.36, 0.02), new THREE.Vector3(0, 1.24, 0.06)]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.036, 10, false), MAT_CHROME));
        const soap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.35 }));
        soap.position.set(0.34, 1.18, -0.12); g.add(soap);
        const mirrorFrame = createRoundedBox(0.90, 0.98, 0.09, 0.10, MAT_WOOD); mirrorFrame.position.set(0, 1.74, -0.28); g.add(mirrorFrame);
        const mirrorGlass = createRoundedBox(0.76, 0.84, 0.03, 0.06, new THREE.MeshStandardMaterial({ color: 0xbae6fd, metalness: 0.72, roughness: 0.10 }));
        mirrorGlass.position.set(0, 1.74, -0.23); g.add(mirrorGlass);

    } else if (type === 'bathtub') {
        const outer = createRoundedBox(2.64, 0.88, 1.40, 0.34, MAT_PORCELAIN); outer.position.y = 0.44; g.add(outer);
        const water = createRoundedBox(2.22, 0.10, 1.02, 0.22, new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.08, transparent: true, opacity: 0.80 }));
        water.position.y = 0.84; g.add(water);
        [[-0.6, 0.1, 0.18], [0.35, -0.18, 0.15], [0.75, 0.12, 0.16], [-0.1, 0.2, 0.13]].forEach(([fx, fz, fr]) => {
            const f = new THREE.Mesh(new THREE.SphereGeometry(fr, 10, 10), MAT_PORCELAIN); f.position.set(fx, 0.90, fz); g.add(f);
        });
        const duckBody = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.35 }));
        duckBody.scale.set(1.2, 0.85, 0.9); duckBody.position.set(0.1, 0.92, -0.1); g.add(duckBody);
        const duckHead = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.35 }));
        duckHead.position.set(0.18, 1.03, -0.1); g.add(duckHead);
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.12, 12), MAT_CHROME); pipe.position.set(-1.18, 0.95, 0); g.add(pipe);
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 14), MAT_CHROME); head.rotation.z = -0.8; head.position.set(-1.02, 1.44, 0); g.add(head);

    } else if (type === 'laundry_basket') {
        const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.35, 0.68, 22), MAT_WICKER);
        basket.position.y = 0.34; g.add(basket);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.052, 10, 24), MAT_WOOD);
        rim.rotation.x = Math.PI / 2; rim.position.y = 0.68; g.add(rim);
        [-0.47, 0.47].forEach(hx => {
            const h = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.028, 8, 14, Math.PI), MAT_WOOD);
            h.position.set(hx, 0.66, 0); h.rotation.y = Math.PI / 2; g.add(h);
        });
        const clothesPile = new THREE.Group();
        const clothCols = [0xf43f5e, 0x38bdf8, 0xfde047, 0xf472b6, 0x4ade80, 0xfff7ed];
        clothCols.forEach((cc, i) => {
            const ang = (i / clothCols.length) * Math.PI * 2;
            const r = i === 0 ? 0.02 : 0.21;
            const lump = new THREE.Mesh(new THREE.SphereGeometry(0.19 + (i % 2) * 0.05, 12, 10), getFabricMaterial(cc));
            lump.scale.set(1.22, 0.74, 1.0);
            lump.position.set(Math.cos(ang) * r, 0.70 + (i === 0 ? 0.14 : (i % 2) * 0.06), Math.sin(ang) * r);
            clothesPile.add(lump);
        });
        g.add(clothesPile);
        g.userData.clothesPile = clothesPile;

    } else if (type === 'ironing_board') {
        const board = createRoundedBox(1.68, 0.09, 0.58, 0.22, fabricMat); board.position.y = 0.92; g.add(board);
        [-0.45, 0.45].forEach(lx => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.12, 10), MAT_CHROME);
            leg.position.set(lx, 0.46, 0); leg.rotation.z = lx < 0 ? -0.42 : 0.42; g.add(leg);
        });
        const iron = createRoundedBox(0.34, 0.18, 0.20, 0.08, new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.28 }));
        iron.position.set(0.55, 1.04, 0); g.add(iron);

    } else if (type === 'detergent') {
        const box = createRoundedBox(0.58, 0.70, 0.38, 0.11, softAccentMat); box.position.y = 0.35; g.add(box);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.11, 14), new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.35 })); cap.position.set(0.12, 0.74, 0); g.add(cap);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 14, Math.PI), softAccentMat);
        handle.rotation.z = Math.PI / 2; handle.position.set(-0.26, 0.46, 0); g.add(handle);

    } else if (type === 'water_jug') {
        const jugPts = [
            new THREE.Vector2(0, 0), new THREE.Vector2(0.28, 0), new THREE.Vector2(0.31, 0.12),
            new THREE.Vector2(0.30, 0.52), new THREE.Vector2(0.22, 0.70), new THREE.Vector2(0.11, 0.80), new THREE.Vector2(0.11, 0.90)
        ];
        const bottleMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72, roughness: 0.12, metalness: 0.08 });
        g.add(new THREE.Mesh(new THREE.LatheGeometry(jugPts, 22), bottleMat));
        const waterFill = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.52, 18), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.65, roughness: 0.08 }));
        waterFill.position.y = 0.28; g.add(waterFill);
        const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.22, 16), MAT_PORCELAIN); pumpBody.position.y = 0.98; g.add(pumpBody);
        const pumpBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.08, 16), new THREE.MeshStandardMaterial({ color: 0x3b82f6 })); pumpBtn.position.y = 1.12; g.add(pumpBtn);
        const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.26, 10), MAT_PORCELAIN); spout.rotation.z = 1.3; spout.position.set(0.18, 0.98, 0); g.add(spout);

    } else if (type === 'dining_table' || type === 'kitchen_table') {
        const w = type === 'dining_table' ? 2.95 : 2.25;
        const d = type === 'dining_table' ? 1.75 : 1.42;
        const top = createRoundedBox(w, 0.16, d, 0.08, type === 'dining_table' ? MAT_WOOD : MAT_LIGHT_WOOD); top.position.y = 0.92; g.add(top);
        const runner = createRoundedBox(w * 0.82, 0.035, d * 0.36, 0.015, fabricMat); runner.position.y = 1.00; g.add(runner);
        const hx = w / 2 - 0.20, hz = d / 2 - 0.18;
        [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.050, 0.90, 12), MAT_DARK_WOOD);
            leg.position.set(lx, 0.45, lz); g.add(leg);
        });
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.15, 0.15, 18), MAT_PORCELAIN); bowl.position.y = 1.08; g.add(bowl);
        [[0.08, 0xf43f5e], [-0.08, 0xfde047], [0, 0x4ade80]].forEach(([ox, fc], i) => {
            const fr = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.42 }));
            fr.position.set(ox, 1.16, i === 2 ? 0.08 : -0.04); g.add(fr);
        });

    } else if (type === 'chair') {
        const seat = createRoundedBox(0.78, 0.14, 0.76, 0.06, fabricMat); seat.position.y = 0.56; g.add(seat);
        const back = createRoundedBox(0.76, 0.70, 0.14, 0.07, MAT_WOOD); back.position.set(0, 0.94, -0.32); g.add(back);
        const cushion = createRoundedBox(0.62, 0.46, 0.10, 0.05, fabricMat); cushion.position.set(0, 0.96, -0.25); g.add(cushion);
        [[-0.31, -0.30], [0.31, -0.30], [-0.31, 0.30], [0.31, 0.30]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.54, 10), MAT_DARK_WOOD);
            leg.position.set(lx, 0.27, lz); g.add(leg);
        });

    } else if (type === 'bookshelf') {
        const body = createRoundedBox(2.08, 2.18, 0.66, 0.10, MAT_WOOD); body.position.y = 1.09; g.add(body);
        const booksGroup = new THREE.Group();
        const bookColors = [0xfb7185, 0x60a5fa, 0xfde047, 0x34d399, 0xc084fc, 0xfb923c, 0xf472b6, 0x22d3ee];
        [0.45, 0.96, 1.48, 1.92].forEach((sy, rowIdx) => {
            const shelf = createRoundedBox(1.88, 0.08, 0.56, 0.03, MAT_LIGHT_WOOD);
            shelf.position.set(0, sy - 0.16, 0.04); g.add(shelf);
            for (let b = 0; b < 7; b++) {
                const bh = 0.26 + ((b + rowIdx) % 3) * 0.05;
                const bk = createRoundedBox(0.15, bh, 0.36, 0.035, new THREE.MeshStandardMaterial({ color: bookColors[(b + rowIdx * 3) % bookColors.length], roughness: 0.62 }));
                bk.position.set(-0.75 + b * 0.24, sy + bh / 2 - 0.13, 0.14);
                booksGroup.add(bk);
            }
        });
        g.add(booksGroup);
        g.userData.booksGroup = booksGroup;

    } else if (type === 'coffee_table') {
        const top = createRoundedBox(1.88, 0.14, 1.10, 0.10, MAT_WOOD); top.position.y = 0.52; g.add(top);
        const lower = createRoundedBox(1.56, 0.08, 0.84, 0.05, MAT_LIGHT_WOOD); lower.position.y = 0.22; g.add(lower);
        [[-0.78, -0.42], [0.78, -0.42], [-0.78, 0.42], [0.78, 0.42]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.038, 0.50, 10), MAT_DARK_WOOD);
            leg.position.set(lx, 0.25, lz); g.add(leg);
        });
        const mag = createRoundedBox(0.45, 0.035, 0.34, 0.015, new THREE.MeshStandardMaterial({ color: 0xfb7185 })); mag.position.set(-0.35, 0.60, 0.12); mag.rotation.y = 0.2; g.add(mag);
        const rem = createRoundedBox(0.13, 0.045, 0.34, 0.02, MAT_DARK); rem.position.set(0.35, 0.60, -0.05); rem.rotation.y = -0.3; g.add(rem);

    } else if (type === 'side_table') {
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.54, 0.10, 22), MAT_LIGHT_WOOD); top.position.y = 0.64; g.add(top);
        for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.64, 10), MAT_WOOD);
            leg.position.set(Math.cos(a) * 0.32, 0.32, Math.sin(a) * 0.32);
            leg.rotation.z = -Math.cos(a) * 0.12; leg.rotation.x = Math.sin(a) * 0.12; g.add(leg);
        }
        const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.16, 14), softAccentMat); mug.position.set(0.14, 0.77, 0.08); g.add(mug);
        const book = createRoundedBox(0.32, 0.05, 0.24, 0.02, getFabricMaterial(0x60a5fa)); book.position.set(-0.14, 0.71, -0.08); book.rotation.y = 0.4; g.add(book);

    } else if (type === 'wardrobe') {
        const body = createRoundedBox(2.18, 2.38, 0.98, 0.12, MAT_WOOD); body.position.y = 1.19; g.add(body);
        [-0.52, 0.52].forEach(dx => {
            const door = createRoundedBox(0.96, 2.12, 0.07, 0.04, MAT_LIGHT_WOOD); door.position.set(dx, 1.19, 0.48); g.add(door);
            const h = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.38, 10), MAT_CHROME); h.position.set(dx < 0 ? -0.10 : 0.10, 1.15, 0.54); g.add(h);
        });

    } else if (type === 'nightstand') {
        const body = createRoundedBox(0.88, 0.74, 0.76, 0.10, MAT_WOOD); body.position.y = 0.38; g.add(body);
        [0.24, 0.52].forEach(dy => {
            const drawer = createRoundedBox(0.74, 0.22, 0.06, 0.03, MAT_LIGHT_WOOD); drawer.position.set(0, dy, 0.37); g.add(drawer);
            const knob = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), MAT_CHROME); knob.position.set(0, dy, 0.42); g.add(knob);
        });
        const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.22, 14), MAT_CHROME); lampBase.position.y = 0.85; g.add(lampBase);
        const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.26, 0.30, 16), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.45, roughness: 0.6 }));
        shade.position.y = 1.08; g.add(shade);

    } else if (type === 'floor_lamp') {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 0.10, 18), MAT_WOOD); base.position.y = 0.05; g.add(base);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 1.75, 12), MAT_CHROME); pole.position.y = 0.92; g.add(pole);
        const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.40, 0.48, 18), new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xf59e0b, emissiveIntensity: 0.48, roughness: 0.6 }));
        shade.position.y = 1.88; g.add(shade);

    } else if (type === 'potted_plant') {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.26, 0.52, 18), new THREE.MeshStandardMaterial({ color: 0xe07a5f, roughness: 0.72 })); pot.position.y = 0.26; g.add(pot);
        const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.045, 10, 20), new THREE.MeshStandardMaterial({ color: 0xe07a5f, roughness: 0.72 }));
        potRim.rotation.x = Math.PI / 2; potRim.position.y = 0.50; g.add(potRim);
        const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0x5c3a21 })); soil.position.y = 0.51; g.add(soil);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.65, 10), MAT_DARK_WOOD); trunk.position.y = 0.78; g.add(trunk);
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.58 });
        const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.58 });
        for (let i = 0; i < 7; i++) {
            const ang = (i / 7) * Math.PI * 2;
            const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), i % 2 === 0 ? leafMat : leafMat2);
            leaf.scale.set(1.42, 0.48, 0.88);
            leaf.position.set(Math.cos(ang) * 0.28, 1.08 + (i % 2) * 0.16, Math.sin(ang) * 0.28);
            leaf.rotation.y = -ang; leaf.rotation.z = 0.35; g.add(leaf);
        }

    } else if (type === 'stove') {
        const body = createRoundedBox(1.44, 1.26, 1.14, 0.12, MAT_PORCELAIN); body.position.y = 0.63; g.add(body);
        const ovenWindow = createRoundedBox(1.02, 0.62, 0.07, 0.05, MAT_DARK); ovenWindow.position.set(0, 0.52, 0.56); g.add(ovenWindow);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.92, 10), MAT_CHROME); handle.rotation.z = Math.PI / 2; handle.position.set(0, 0.88, 0.63); g.add(handle);
        [[-0.36, -0.24], [0.36, -0.24], [-0.36, 0.24], [0.36, 0.24]].forEach(([bx, bz]) => {
            const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.04, 16), MAT_DARK); burner.position.set(bx, 1.27, bz); g.add(burner);
        });

    } else if (type === 'pan') {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.30, 0.12, 20), MAT_DARK); body.position.y = 0.06; g.add(body);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.52, 10), new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.42 }));
        handle.rotation.z = Math.PI / 2; handle.position.set(0.56, 0.09, 0); g.add(handle);

    } else if (type === 'stool') {
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.12, 18), fabricMat); top.position.y = 0.58; g.add(top);
        for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.58, 10), MAT_WOOD);
            leg.position.set(Math.cos(a) * 0.20, 0.28, Math.sin(a) * 0.20); g.add(leg);
        }

    } else if (type === 'mop_bucket') {
        const bkt = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.25, 0.52, 18), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.38 })); bkt.position.y = 0.26; g.add(bkt);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.032, 8, 20), MAT_PORCELAIN); rim.rotation.x = Math.PI / 2; rim.position.y = 0.52; g.add(rim);
        const water = new THREE.Mesh(new THREE.CircleGeometry(0.30, 16), new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.1 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.46; g.add(water);
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.38, 10), MAT_WOOD); stick.position.set(0.14, 0.85, 0); stick.rotation.z = -0.22; g.add(stick);

    } else if (type === 'shoe_rack') {
        const body = createRoundedBox(1.68, 0.88, 0.66, 0.10, MAT_WOOD); body.position.y = 0.44; g.add(body);
        const cushion = createRoundedBox(1.60, 0.16, 0.58, 0.07, fabricMat); cushion.position.y = 0.94; g.add(cushion);

    } else if (type === 'gaming_chair') {
        const star = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.09, 10), MAT_DARK); star.position.y = 0.08; g.add(star);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.42, 12), MAT_CHROME); stem.position.y = 0.30; g.add(stem);
        const seat = createRoundedBox(0.84, 0.20, 0.80, 0.09, MAT_DARK); seat.position.y = 0.54; g.add(seat);
        const back = createRoundedBox(0.78, 1.18, 0.22, 0.10, MAT_DARK); back.position.set(0, 1.12, -0.32); back.rotation.x = -0.1; g.add(back);
        const accent = createRoundedBox(0.38, 0.92, 0.08, 0.04, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.22, roughness: 0.45 })); accent.position.set(0, 1.14, -0.21); g.add(accent);

    } else if (type === 'beanbag') {
        const bag = new THREE.Mesh(new THREE.SphereGeometry(0.76, 18, 16), fabricMat); bag.scale.set(1.12, 0.78, 1.12); bag.position.y = 0.48; g.add(bag);

    } else if (type === 'speaker') {
        const cab = createRoundedBox(0.64, 1.50, 0.60, 0.11, MAT_DARK); cab.position.y = 0.75; g.add(cab);
        [0.44, 0.86, 1.22].forEach((wy, idx) => {
            const r = idx === 2 ? 0.11 : 0.19;
            const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.028, 10, 18), new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? 0x00f5d4 : 0xff5a8a }));
            ring.position.set(0, wy, 0.30); g.add(ring);
        });

    } else if (type === 'sofa') {
        const base = createRoundedBox(3.78, 0.36, 1.52, 0.14, MAT_WOOD); base.position.y = 0.32; g.add(base);
        [[-1.68, -0.58], [1.68, -0.58], [-1.68, 0.58], [1.68, 0.58]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.048, 0.24, 10), MAT_DARK_WOOD); leg.position.set(lx, 0.12, lz); g.add(leg);
        });
        for (let i = -1; i <= 1; i++) {
            const seat = createRoundedBox(1.14, 0.32, 1.26, 0.14, fabricMat); seat.position.set(i * 1.14, 0.59, 0.06); g.add(seat);
            const back = createRoundedBox(1.14, 0.82, 0.38, 0.16, fabricMat); back.position.set(i * 1.14, 1.04, -0.52); back.rotation.x = -0.14; g.add(back);
        }
        [-1.80, 1.80].forEach(ax => {
            const arm = createRoundedBox(0.36, 0.66, 1.50, 0.15, fabricMat); arm.position.set(ax, 0.69, 0); g.add(arm);
        });
        const c1 = createRoundedBox(0.54, 0.46, 0.24, 0.12, getFabricMaterial(0xfef3c7));
        c1.position.set(-1.25, 0.90, -0.22); c1.rotation.set(-0.2, 0.35, 0.15); g.add(c1);
        const c2 = createRoundedBox(0.50, 0.44, 0.22, 0.11, getFabricMaterial(0xa8e6cf));
        c2.position.set(1.22, 0.90, -0.22); c2.rotation.set(-0.2, -0.35, -0.15); g.add(c2);

    } else if (type === 'armchair') {
        const base = createRoundedBox(1.66, 0.34, 1.48, 0.14, MAT_WOOD); base.position.y = 0.32; g.add(base);
        [[-0.65, -0.55], [0.65, -0.55], [-0.65, 0.55], [0.65, 0.55]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.044, 0.24, 10), MAT_DARK_WOOD); leg.position.set(lx, 0.12, lz); g.add(leg);
        });
        const seat = createRoundedBox(1.24, 0.34, 1.24, 0.15, fabricMat); seat.position.set(0, 0.59, 0.06); g.add(seat);
        const back = createRoundedBox(1.38, 0.90, 0.38, 0.16, fabricMat); back.position.set(0, 1.06, -0.50); back.rotation.x = -0.15; g.add(back);
        [-0.74, 0.74].forEach(ax => {
            const arm = createRoundedBox(0.32, 0.62, 1.44, 0.14, fabricMat); arm.position.set(ax, 0.69, 0); g.add(arm);
        });

    } else if (type === 'plasma_tv') {
        const consoleBase = createRoundedBox(2.28, 0.48, 0.80, 0.10, MAT_WOOD); consoleBase.position.y = 0.25; g.add(consoleBase);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 0.32, 12), MAT_CHROME); neck.position.set(0, 0.62, -0.05); g.add(neck);
        const bezel = createRoundedBox(2.18, 1.26, 0.14, 0.06, MAT_DARK); bezel.position.set(0, 1.32, -0.05); g.add(bezel);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.00, 1.10), new THREE.MeshStandardMaterial({ map: SHARED_PLASMA_SCREEN, emissive: 0xffffff, emissiveMap: SHARED_PLASMA_SCREEN, emissiveIntensity: 0.48, roughness: 0.08 }));
        screen.position.set(0, 1.32, 0.03); g.add(screen);
        const soundbar = createRoundedBox(1.36, 0.14, 0.20, 0.06, MAT_DARK); soundbar.position.set(0, 0.55, 0.22); g.add(soundbar);

    } else if (type === 'microwave') {
        const body = createRoundedBox(1.20, 0.70, 0.84, 0.13, MAT_CREAM); body.position.y = 0.35; g.add(body);
        const glass = createRoundedBox(0.74, 0.46, 0.06, 0.04, MAT_DARK); glass.position.set(-0.14, 0.36, 0.40); g.add(glass);
        const clockDisp = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.10), new THREE.MeshBasicMaterial({ color: 0x4ade80 })); clockDisp.position.set(0.39, 0.52, 0.43); g.add(clockDisp);
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 14), MAT_CHROME); dial.rotation.x = Math.PI / 2; dial.position.set(0.39, 0.28, 0.43); g.add(dial);

    } else if (type === 'washer') {
        const body = createRoundedBox(1.50, 1.64, 1.40, 0.16, MAT_PORCELAIN); body.position.y = 0.82; g.add(body);
        const topPanel = createRoundedBox(1.42, 0.24, 0.07, 0.04, new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.38 })); topPanel.position.set(0, 1.44, 0.68); g.add(topPanel);
        const progDial = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 16), MAT_CHROME); progDial.rotation.x = Math.PI / 2; progDial.position.set(0, 1.44, 0.73); g.add(progDial);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.072, 12, 26), MAT_CHROME); rim.position.set(0, 0.74, 0.70); g.add(rim);
        const drum = new THREE.Mesh(new THREE.CircleGeometry(0.42, 22), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.35 })); drum.position.set(0, 0.74, 0.705); g.add(drum);

    } else if (type === 'fridge') {
        const lowerDoor = createRoundedBox(1.76, 1.64, 1.50, 0.18, MAT_CREAM); lowerDoor.position.y = 0.84; g.add(lowerDoor);
        const upperDoor = createRoundedBox(1.76, 0.88, 1.50, 0.18, MAT_CREAM); upperDoor.position.y = 2.12; g.add(upperDoor);
        const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.62, 12), MAT_CHROME); h1.position.set(-0.68, 1.25, 0.79); g.add(h1);
        const h2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 12), MAT_CHROME); h2.position.set(-0.68, 2.05, 0.79); g.add(h2);
        [[0.25, 2.18, 0xfb7185], [0.46, 2.02, 0xfde047], [0.12, 1.95, 0x60a5fa]].forEach(([mx, my, mc]) => {
            const mag = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.035, 12), new THREE.MeshStandardMaterial({ color: mc }));
            mag.rotation.x = Math.PI / 2; mag.position.set(mx, my, 0.76); g.add(mag);
        });

    } else if (type === 'bed') {
        const frame = createRoundedBox(3.78, 0.44, 4.18, 0.14, MAT_WOOD); frame.position.y = 0.24; g.add(frame);
        const headboard = createRoundedBox(3.80, 1.40, 0.32, 0.16, MAT_LIGHT_WOOD); headboard.position.set(0, 0.84, -1.96); g.add(headboard);
        const mattress = createRoundedBox(3.50, 0.40, 3.88, 0.18, MAT_PORCELAIN); mattress.position.set(0, 0.58, 0.05); g.add(mattress);
        const blanket = createRoundedBox(3.58, 0.38, 2.50, 0.18, fabricMat); blanket.position.set(0, 0.68, 0.78); g.add(blanket);
        const pillowMat = getFabricMaterial(0xfef9c3);
        [-0.86, 0.86].forEach(px => {
            const p = createRoundedBox(1.24, 0.28, 0.74, 0.13, pillowMat); p.position.set(px, 0.88, -1.32); p.rotation.x = 0.15; g.add(p);
        });

    } else if (type === 'pc_desk') {
        const top = createRoundedBox(2.94, 0.16, 1.46, 0.07, MAT_WOOD); top.position.y = 0.96; g.add(top);
        [[-1.32, -0.58], [1.32, -0.58], [-1.32, 0.58], [1.32, 0.58]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.94, 10), MAT_DARK); leg.position.set(lx, 0.47, lz); g.add(leg);
        });
        const monStand = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.13, 0.35, 10), MAT_DARK); monStand.position.set(-0.25, 1.18, -0.36); g.add(monStand);
        const monFrame = createRoundedBox(1.44, 0.86, 0.12, 0.06, MAT_DARK); monFrame.position.set(-0.25, 1.54, -0.36); g.add(monFrame);
        const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.30, 0.72), new THREE.MeshStandardMaterial({ map: SHARED_PC_SCREEN, emissive: 0xffffff, emissiveMap: SHARED_PC_SCREEN, emissiveIntensity: 0.52 }));
        monScreen.position.set(-0.25, 1.54, -0.29); g.add(monScreen);
        const tower = createRoundedBox(0.54, 0.94, 0.94, 0.10, MAT_DARK); tower.position.set(1.05, 1.48, -0.05); g.add(tower);
        const rgbStrip = createRoundedBox(0.05, 0.72, 0.12, 0.02, new THREE.MeshBasicMaterial({ color: 0xd946ef })); rgbStrip.position.set(0.77, 1.48, 0.25); g.add(rgbStrip);

    } else if (type === 'watermelon') {
        const melon = new THREE.Mesh(new THREE.SphereGeometry(0.50, 22, 18), new THREE.MeshStandardMaterial({ map: SHARED_MELON_TEX, roughness: 0.40 }));
        melon.scale.set(1.22, 0.92, 0.96); melon.position.y = 0.46; g.add(melon);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0x4d7c0f }));
        stem.position.set(0.54, 0.56, 0); stem.rotation.z = -0.9; g.add(stem);

    } else if (type === 'slipper') {
        const strapMat = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
        [-0.22, 0.22].forEach((ox, idx) => {
            const sg = new THREE.Group();
            const sole = createRoundedBox(0.32, 0.10, 0.74, 0.06, MAT_DARK); sole.position.y = 0.05; sg.add(sole);
            const strap = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.058, 10, 16, Math.PI), strapMat);
            strap.position.set(0, 0.08, 0.06); strap.scale.set(1.05, 0.85, 1.5); sg.add(strap);
            sg.position.set(ox, 0, idx === 0 ? -0.05 : 0.05); sg.rotation.y = idx === 0 ? 0.18 : -0.22; g.add(sg);
        });

    } else if (type === 'keyboard') {
        const chassis = createRoundedBox(1.08, 0.12, 0.46, 0.05, MAT_DARK); chassis.position.y = 0.07; chassis.rotation.x = 0.08; g.add(chassis);
        const keysPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.36), new THREE.MeshStandardMaterial({ map: SHARED_KB_TEX, emissive: 0xffffff, emissiveMap: SHARED_KB_TEX, emissiveIntensity: 0.42 }));
        keysPlane.rotation.x = -Math.PI / 2 + 0.08; keysPlane.position.y = 0.14; g.add(keysPlane);
        const glow = createRoundedBox(1.08, 0.035, 0.46, 0.015, new THREE.MeshBasicMaterial({ color: 0x22d3ee })); glow.position.y = 0.02; g.add(glow);

    } else if (type === 'toaster') {
        const body = createRoundedBox(0.68, 0.44, 0.44, 0.14, softAccentMat); body.position.y = 0.23; g.add(body);
        const toastMat = new THREE.MeshStandardMaterial({ color: 0xe6a85c, roughness: 0.82 });
        [-0.08, 0.08].forEach(tz => {
            const slice = createRoundedBox(0.38, 0.24, 0.07, 0.03, toastMat); slice.position.set(0, 0.46, tz); g.add(slice);
        });
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), MAT_CHROME); knob.position.set(0.36, 0.24, 0); g.add(knob);

    } else if (type === 'kettle') {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.08, 18), MAT_DARK); base.position.y = 0.04; g.add(base);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.46, 18), new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.75, roughness: 0.1 }));
        body.position.y = 0.30; g.add(body);
        const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.025, 8, 18), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
        glowRing.rotation.x = Math.PI / 2; glowRing.position.y = 0.10; g.add(glowRing);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 18), softAccentMat); lid.position.y = 0.54; g.add(lid);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 8, 14, Math.PI), softAccentMat);
        handle.rotation.z = -Math.PI / 2; handle.position.set(-0.20, 0.32, 0); g.add(handle);

    } else if (type === 'blender') {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.28, 18), softAccentMat); base.position.y = 0.14; g.add(base);
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.15, 0.48, 18), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 0.08 }));
        jar.position.y = 0.52; g.add(jar);
        const smoothie = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.32, 16), new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.3 }));
        smoothie.position.y = 0.44; g.add(smoothie);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.08, 18), MAT_DARK); cap.position.y = 0.78; g.add(cap);

    } else if (type === 'pizza_box') {
        const box = createRoundedBox(0.92, 0.12, 0.92, 0.03, new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.82 }));
        box.position.y = 0.06; g.add(box);
        const label = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.84), new THREE.MeshStandardMaterial({ map: SHARED_PIZZA_TEX, roughness: 0.78 }));
        label.rotation.x = -Math.PI / 2; label.position.y = 0.125; g.add(label);

    } else if (type === 'fruit_basket') {
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 0.24, 20), MAT_WICKER); bowl.position.y = 0.12; g.add(bowl);
        const fruitsGroup = new THREE.Group();
        [[0, 0.28, 0, 0xfb923c], [-0.18, 0.24, 0.12, 0xf43f5e], [0.18, 0.24, 0.10, 0x4ade80], [0.05, 0.24, -0.18, 0xfde047], [-0.14, 0.25, -0.14, 0xc084fc]].forEach(([fx, fy, fz, fc]) => {
            const f = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.38 }));
            f.position.set(fx, fy, fz); fruitsGroup.add(f);
        });
        g.add(fruitsGroup);
        g.userData.fruitsGroup = fruitsGroup;

    } else if (type === 'trash_bin') {
        const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.24, 0.64, 20), softAccentMat); bin.position.y = 0.32; g.add(bin);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.30, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), MAT_CHROME);
        dome.position.y = 0.64; g.add(dome);
        const pedal = createRoundedBox(0.16, 0.05, 0.12, 0.02, MAT_DARK); pedal.position.set(0, 0.04, 0.28); g.add(pedal);

    } else if (type === 'acoustic_guitar') {
        const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.16, 20), MAT_WOOD);
        lower.rotation.x = Math.PI / 2; lower.position.set(0, 0.34, 0); g.add(lower);
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.16, 20), MAT_WOOD);
        upper.rotation.x = Math.PI / 2; upper.position.set(0, 0.68, 0); g.add(upper);
        const hole = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), MAT_DARK); hole.position.set(0, 0.52, 0.085); g.add(hole);
        const neck = createRoundedBox(0.11, 0.72, 0.07, 0.02, MAT_DARK_WOOD); neck.position.set(0, 1.15, 0); g.add(neck);
        const head = createRoundedBox(0.16, 0.22, 0.07, 0.03, MAT_DARK_WOOD); head.position.set(0, 1.56, 0); g.add(head);

    } else if (type === 'guitar_amp') {
        const box = createRoundedBox(0.84, 0.74, 0.50, 0.10, MAT_DARK); box.position.y = 0.37; g.add(box);
        const grill = createRoundedBox(0.72, 0.48, 0.05, 0.04, getFabricMaterial(0x64748b)); grill.position.set(0, 0.31, 0.24); g.add(grill);
        [-0.22, -0.08, 0.08, 0.22].forEach(kx => {
            const k = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 10), new THREE.MeshStandardMaterial({ color: 0xfbbf24 }));
            k.rotation.x = Math.PI / 2; k.position.set(kx, 0.62, 0.25); g.add(k);
        });
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.028, 8, 14, Math.PI), MAT_DARK_WOOD); handle.position.set(0, 0.74, 0); g.add(handle);

    } else if (type === 'soccer_ball') {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 16), new THREE.MeshStandardMaterial({ map: SHARED_SOCCER_TEX, roughness: 0.45 }));
        ball.position.y = 0.32; g.add(ball);

    } else if (type === 'dumbbell') {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.78, 12), MAT_CHROME);
        bar.rotation.z = Math.PI / 2; bar.position.y = 0.22; g.add(bar);
        [-0.28, 0.28].forEach(wx => {
            const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.14, 18), MAT_DARK);
            w1.rotation.z = Math.PI / 2; w1.position.set(wx, 0.22, 0); g.add(w1);
        });

    } else if (type === 'vacuum') {
        const body = createRoundedBox(0.66, 0.40, 0.84, 0.18, softAccentMat); body.position.y = 0.28; g.add(body);
        [-0.35, 0.35].forEach(wx => {
            const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 16), MAT_DARK);
            wheel.rotation.z = Math.PI / 2; wheel.position.set(wx, 0.16, -0.14); g.add(wheel);
        });
        const hoseCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.44, 0.34), new THREE.Vector3(0, 0.92, 0.48), new THREE.Vector3(0.24, 0.88, 0.76), new THREE.Vector3(0.28, 0.12, 0.96)]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 16, 0.042, 10, false), MAT_DARK));
        const nozzle = createRoundedBox(0.42, 0.09, 0.18, 0.04, MAT_DARK); nozzle.position.set(0.28, 0.06, 0.96); g.add(nozzle);

    } else if (type === 'standing_fan') {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.09, 18), MAT_PORCELAIN); base.position.y = 0.045; g.add(base);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.25, 12), MAT_CHROME); pole.position.y = 0.68; g.add(pole);
        const cage = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.036, 10, 24), MAT_CHROME); cage.position.set(0, 1.38, 0.06); g.add(cage);
        const hub = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 12), softAccentMat); hub.position.set(0, 1.38, 0.06); g.add(hub);
        for (let b = 0; b < 3; b++) {
            const blade = createRoundedBox(0.14, 0.30, 0.03, 0.04, softAccentMat);
            const ang = (b / 3) * Math.PI * 2;
            blade.position.set(Math.sin(ang) * 0.18, 1.38 + Math.cos(ang) * 0.18, 0.06);
            blade.rotation.z = -ang; g.add(blade);
        }

    } else if (type === 'cat_tree') {
        const base = createRoundedBox(0.96, 0.12, 0.96, 0.06, getFabricMaterial(0xf5ebe0)); base.position.y = 0.06; g.add(base);
        const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.90, 14), MAT_WICKER); post1.position.set(-0.22, 0.52, -0.22); g.add(post1);
        const post2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.48, 14), MAT_WICKER); post2.position.set(0.22, 0.78, 0.18); g.add(post2);
        const house = createRoundedBox(0.62, 0.52, 0.62, 0.10, getFabricMaterial(0xffd6e0)); house.position.set(-0.20, 1.12, -0.20); g.add(house);
        const hole = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), MAT_DARK); hole.position.set(-0.20, 1.10, 0.12); g.add(hole);
        const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 20), getFabricMaterial(0xf5ebe0)); perch.position.set(0.22, 1.54, 0.18); g.add(perch);
        const toyBall = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), new THREE.MeshStandardMaterial({ color: 0xf472b6 })); toyBall.position.set(0.50, 1.24, 0.18); g.add(toyBall);

    } else if (type === 'coat_rack') {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.10, 18), MAT_DARK_WOOD); base.position.y = 0.05; g.add(base);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.92, 12), MAT_WOOD); pole.position.y = 1.00; g.add(pole);
        for (let i = 0; i < 4; i++) {
            const ang = (i / 4) * Math.PI * 2;
            const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), MAT_WOOD);
            hook.position.set(Math.cos(ang) * 0.14, 1.78, Math.sin(ang) * 0.14);
            hook.rotation.z = -Math.cos(ang) * 0.7; hook.rotation.x = Math.sin(ang) * 0.7; g.add(hook);
        }
        const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.04, 18), softAccentMat); hatBrim.position.set(0.18, 1.92, 0); hatBrim.rotation.z = -0.35; g.add(hatBrim);
        const hatTop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), softAccentMat); hatTop.position.set(0.20, 1.94, 0); hatTop.rotation.z = -0.35; g.add(hatTop);

    } else if (type === 'toolbox') {
        const box = createRoundedBox(0.76, 0.42, 0.44, 0.09, new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.42 })); box.position.y = 0.22; g.add(box);
        const latch1 = createRoundedBox(0.10, 0.10, 0.05, 0.02, MAT_CHROME); latch1.position.set(-0.20, 0.28, 0.22); g.add(latch1);
        const latch2 = createRoundedBox(0.10, 0.10, 0.05, 0.02, MAT_CHROME); latch2.position.set(0.20, 0.28, 0.22); g.add(latch2);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 14, Math.PI), MAT_DARK); handle.position.set(0, 0.44, 0); g.add(handle);

    } else if (type === 'plush_bear') {
        const fur = getFabricMaterial(color);
        const snoutMat = getFabricMaterial(0xfef3c7);
        const torso = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 14), fur); torso.scale.set(1.0, 1.15, 0.92); torso.position.y = 0.36; g.add(torso);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), fur); head.position.y = 0.80; g.add(head);
        const snout = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 10), snoutMat); snout.position.set(0, 0.76, 0.22); g.add(snout);
        [-0.20, 0.20].forEach(ex => {
            const ear = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 10), fur); ear.position.set(ex, 1.02, 0); g.add(ear);
            const leg = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), fur); leg.position.set(ex * 0.95, 0.14, 0.22); g.add(leg);
            const arm = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), fur); arm.position.set(ex * 1.45, 0.48, 0.08); g.add(arm);
        });

    } else if (type === 'bbq_grill') {
        for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 10), MAT_CHROME);
            leg.position.set(Math.cos(a) * 0.32, 0.38, Math.sin(a) * 0.32); g.add(leg);
        }
        const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.48, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.35 }));
        bowl.position.y = 0.96; g.add(bowl);
        const coals = new THREE.Mesh(new THREE.CircleGeometry(0.44, 18), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.55, roughness: 0.85 }));
        coals.rotation.x = -Math.PI / 2; coals.position.y = 0.96; g.add(coals);
        const grate = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.025, 8, 22), MAT_CHROME); grate.rotation.x = Math.PI / 2; grate.position.y = 0.98; g.add(grate);

    } else if (type === 'towel_rack') {
        [-0.36, 0.36].forEach(rx => {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.08, 10), MAT_WOOD); post.position.set(rx, 0.54, 0); g.add(post);
            const foot = createRoundedBox(0.12, 0.08, 0.48, 0.03, MAT_WOOD); foot.position.set(rx, 0.04, 0); g.add(foot);
        });
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.80, 10), MAT_CHROME); bar.rotation.z = Math.PI / 2; bar.position.y = 1.02; g.add(bar);
        const towel1 = createRoundedBox(0.32, 0.56, 0.14, 0.06, getFabricMaterial(0xffb5a7)); towel1.position.set(-0.16, 0.80, 0); g.add(towel1);
        const towel2 = createRoundedBox(0.30, 0.48, 0.14, 0.06, getFabricMaterial(0xa8dadc)); towel2.position.set(0.18, 0.84, 0); g.add(towel2);

    } else if (type === 'game_console') {
        const unit = createRoundedBox(0.68, 0.22, 0.50, 0.08, MAT_PORCELAIN); unit.position.y = 0.12; g.add(unit);
        const core = createRoundedBox(0.56, 0.18, 0.46, 0.05, MAT_DARK); core.position.y = 0.14; g.add(core);
        const led = createRoundedBox(0.52, 0.03, 0.04, 0.01, new THREE.MeshBasicMaterial({ color: 0x38bdf8 })); led.position.set(0, 0.19, 0.23); g.add(led);
        const pad = createRoundedBox(0.32, 0.08, 0.20, 0.04, MAT_PORCELAIN); pad.position.set(0, 0.26, 0.04); pad.rotation.y = 0.25; g.add(pad);

    } else {
        const cushion = createRoundedBox(0.98, 0.38, 0.98, 0.18, fabricMat); cushion.position.y = 0.19; g.add(cushion);
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
        btn.position.set(0, 0.38, 0); btn.scale.set(1, 0.5, 1); g.add(btn);
    }

    g.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    attachCustomGLBIfConfigured(g, type, type === 'fridge' || type === 'wardrobe' ? 2.3 : 1.2);
    return g;
}

const ALL_ITEMS = [
    // SALON (20 eşya)
    { name: "3'lü Salon Kanepesi", type: 'sofa', origX: -3.2, origZ: 2.8, color: 0xf4a261, weight: 'heavy' },
    { name: 'Salon Orta Sehpası', type: 'coffee_table', origX: -3.2, origZ: 5.8, color: 0xd29a62, weight: 'medium' },
    { name: 'Büyük Plazma TV', type: 'plasma_tv', origX: -3.2, origZ: 10.2, color: 0x334155, weight: 'medium', isTech: true },
    { name: 'Tekli Berjer Koltuk', type: 'armchair', origX: -6.0, origZ: 5.8, color: 0xe76f51, weight: 'medium' },
    { name: 'Ahşap Kitaplık', type: 'bookshelf', origX: 8.2, origZ: -0.8, color: 0xc98a5b, weight: 'heavy' },
    { name: 'Salon Yemek Masası', type: 'dining_table', origX: 7.2, origZ: 6.8, color: 0xf28482, weight: 'heavy' },
    { name: 'Yemek Sandalyesi 1', type: 'chair', origX: 5.1, origZ: 6.1, color: 0xf6bd60, weight: 'light' },
    { name: 'Yemek Sandalyesi 2', type: 'chair', origX: 5.1, origZ: 7.5, color: 0xf6bd60, weight: 'light' },
    { name: 'Yemek Sandalyesi 3', type: 'chair', origX: 9.3, origZ: 6.1, color: 0xf6bd60, weight: 'light' },
    { name: 'Yemek Sandalyesi 4', type: 'chair', origX: 9.3, origZ: 7.5, color: 0xf6bd60, weight: 'light' },
    { name: 'Salon Lambaderi', type: 'floor_lamp', origX: -6.6, origZ: 9.6, color: 0xfef3c7, weight: 'light' },
    { name: 'Salon Saksı Bitkisi', type: 'potted_plant', origX: 10.6, origZ: 10.5, color: 0x4ade80, weight: 'medium' },
    { name: 'Pembe Yer Minderi', type: 'pillow', origX: 0.4, origZ: 4.8, color: 0xf472b6, weight: 'light' },
    { name: 'Anne Terliği', type: 'slipper', origX: 2.2, origZ: 8.2, color: 0xf43f5e, weight: 'light' },
    { name: 'Kedi Tırmalama Kulesi', type: 'cat_tree', origX: -6.3, origZ: 0.2, color: 0xffd6e0, weight: 'medium' },
    { name: 'Akustik Gitar', type: 'acoustic_guitar', origX: -0.4, origZ: 1.4, color: 0xd29a62, weight: 'light' },
    { name: 'Gitar Amfisi', type: 'guitar_amp', origX: -0.8, origZ: 10.2, color: 0x334155, weight: 'medium', isTech: true },
    { name: 'Sıcak Karışık Pizza', type: 'pizza_box', origX: 7.2, origZ: 9.5, color: 0xfef3c7, weight: 'light' },
    { name: 'Salon Vantilatörü', type: 'standing_fan', origX: 10.4, origZ: 4.4, color: 0x60a5fa, weight: 'light', isTech: true },
    { name: 'Salon Yan Sehpası', type: 'side_table', origX: -6.2, origZ: 2.8, color: 0xfb7185, weight: 'light' },

    // MUTFAK (16 eşya)
    { name: 'Çift Kapılı Buzdolabı', type: 'fridge', origX: 19.8, origZ: -15.6, color: 0xfff3e2, weight: 'heavy' },
    { name: 'Mikrodalga Fırın', type: 'microwave', origX: 19.8, origZ: -12.0, color: 0xfff3e2, weight: 'medium', isTech: true },
    { name: '19L Su Damacanası', type: 'water_jug', origX: 13.8, origZ: -16.2, color: 0x38bdf8, weight: 'medium' },
    { name: 'Yedek Damacana', type: 'water_jug', origX: 20.2, origZ: -4.5, color: 0x38bdf8, weight: 'medium' },
    { name: 'Fırınlı Ocak', type: 'stove', origX: 20.2, origZ: -1.2, color: 0xfffdf9, weight: 'heavy' },
    { name: 'Döküm Tava', type: 'pan', origX: 19.6, origZ: 1.8, color: 0x334155, weight: 'light' },
    { name: 'Diyarbakır Karpuzu', type: 'watermelon', origX: 16.6, origZ: 3.2, color: 0x40b868, weight: 'medium' },
    { name: 'Mutfak Yemek Masası', type: 'kitchen_table', origX: 16.8, origZ: 6.8, color: 0x52b788, weight: 'heavy' },
    { name: 'Mutfak Sandalyesi 1', type: 'chair', origX: 14.8, origZ: 6.8, color: 0xf4a261, weight: 'light' },
    { name: 'Mutfak Sandalyesi 2', type: 'chair', origX: 18.8, origZ: 6.8, color: 0xf4a261, weight: 'light' },
    { name: 'Mutfak Taburesi', type: 'stool', origX: 13.8, origZ: -7.8, color: 0xf6bd60, weight: 'light' },
    { name: 'Ekmek Kızartma Makinesi', type: 'toaster', origX: 16.8, origZ: -16.2, color: 0x95d5b2, weight: 'light', isTech: true },
    { name: 'Işıklı Kettle', type: 'kettle', origX: 14.2, origZ: -13.6, color: 0x60a5fa, weight: 'light', isTech: true },
    { name: 'Meyve Blenderı', type: 'blender', origX: 19.8, origZ: -6.6, color: 0xf472b6, weight: 'light', isTech: true },
    { name: 'Dolu Meyve Sepeti', type: 'fruit_basket', origX: 13.8, origZ: 4.8, color: 0xdeb484, weight: 'light' },
    { name: 'Mutfak Çöp Kovası', type: 'trash_bin', origX: 20.4, origZ: 8.4, color: 0x94a3b8, weight: 'light' },

    // ÇAMAŞIR ODASI (8 eşya)
    { name: 'Çamaşır Makinesi 1', type: 'washer', origX: 6.2, origZ: -16.2, color: 0xfffdf9, weight: 'heavy' },
    { name: 'Çamaşır Makinesi 2', type: 'washer', origX: 9.4, origZ: -16.2, color: 0xfffdf9, weight: 'heavy' },
    { name: 'Dolu Çamaşır Sepeti 1', type: 'laundry_basket', origX: 5.6, origZ: -10.5, color: 0xdeb484, weight: 'light' },
    { name: 'Dolu Çamaşır Sepeti 2', type: 'laundry_basket', origX: 10.2, origZ: -8.2, color: 0xdeb484, weight: 'light' },
    { name: 'Ütü Masası', type: 'ironing_board', origX: 5.8, origZ: -13.2, color: 0x93c5fd, weight: 'medium' },
    { name: 'Deterjan Bidonu', type: 'detergent', origX: 8.2, origZ: -13.2, color: 0x60a5fa, weight: 'light' },
    { name: 'Elektrikli Süpürge', type: 'vacuum', origX: 10.2, origZ: -13.4, color: 0xfb7185, weight: 'medium', isTech: true },
    { name: 'Kırmızı Tamir Çantası', type: 'toolbox', origX: 5.4, origZ: -7.8, color: 0xef4444, weight: 'light' },

    // BANYO (7 eşya)
    { name: 'Porselen Klozet', type: 'toilet', origX: 2.3, origZ: -15.6, color: 0xffffff, weight: 'heavy' },
    { name: 'Ayaklı Banyo Lavabosu', type: 'sink', origX: 2.3, origZ: -11.0, color: 0xffffff, weight: 'medium' },
    { name: 'Banyo Küveti', type: 'bathtub', origX: -3.8, origZ: -11.8, color: 0xfffdf9, weight: 'heavy' },
    { name: 'Temizlik Kovası', type: 'mop_bucket', origX: -4.4, origZ: -7.8, color: 0x38bdf8, weight: 'light' },
    { name: 'Banyo Taburesi', type: 'stool', origX: 2.4, origZ: -7.8, color: 0x7dd3fc, weight: 'light' },
    { name: 'Banyo Havluluğu', type: 'towel_rack', origX: -4.4, origZ: -14.8, color: 0xffb5a7, weight: 'light' },
    { name: 'Banyo Çöp Kovası', type: 'trash_bin', origX: 0.8, origZ: -7.8, color: 0xbae6fd, weight: 'light' },

    // YATAK ODASI (10 eşya)
    { name: 'Çift Kişilik Dev Yatak', type: 'bed', origX: -16.0, origZ: -14.2, color: 0x90dbf4, weight: 'heavy' },
    { name: 'Sol Abajurlu Komodin', type: 'nightstand', origX: -19.2, origZ: -15.6, color: 0xd29a62, weight: 'medium' },
    { name: 'Sağ Abajurlu Komodin', type: 'nightstand', origX: -12.6, origZ: -15.6, color: 0xd29a62, weight: 'medium' },
    { name: 'Büyük Gardırop', type: 'wardrobe', origX: -8.0, origZ: -16.6, color: 0xd29a62, weight: 'heavy' },
    { name: 'Yatak Odası Pufu', type: 'pillow', origX: -19.8, origZ: -8.5, color: 0xc084fc, weight: 'light' },
    { name: 'Yatak Odası Lambaderi', type: 'floor_lamp', origX: -7.6, origZ: -8.0, color: 0xfef3c7, weight: 'light' },
    { name: 'Peluş Oyuncak Ayı', type: 'plush_bear', origX: -16.0, origZ: -9.8, color: 0xd4a373, weight: 'light' },
    { name: 'Ağır Dambıl', type: 'dumbbell', origX: -10.5, origZ: -11.2, color: 0x334155, weight: 'medium' },
    { name: 'Yatak Odası Vantilatörü', type: 'standing_fan', origX: -20.2, origZ: -12.0, color: 0xf9a8d4, weight: 'light', isTech: true },
    { name: 'Yatak Yan Sehpası', type: 'side_table', origX: -10.2, origZ: -8.2, color: 0xc084fc, weight: 'light' },

    // OYUN ODASI (10 eşya)
    { name: 'RGB Yayıncı Masası', type: 'pc_desk', origX: -18.8, origZ: 1.2, color: 0xa855f7, weight: 'heavy', isTech: true },
    { name: 'Oyuncu Koltuğu', type: 'gaming_chair', origX: -16.2, origZ: 1.5, color: 0xf43f5e, weight: 'medium' },
    { name: 'Mekanik Klavye', type: 'keyboard', origX: -12.5, origZ: 6.2, color: 0x2dd4bf, weight: 'light', isTech: true },
    { name: 'Oyun Sehpası', type: 'coffee_table', origX: -11.2, origZ: 7.6, color: 0x8c5a34, weight: 'medium' },
    { name: 'Armut Koltuk', type: 'beanbag', origX: -19.5, origZ: 8.0, color: 0xfb7185, weight: 'light' },
    { name: 'RGB Kule Hoparlör', type: 'speaker', origX: -9.6, origZ: -0.4, color: 0x334155, weight: 'medium', isTech: true },
    { name: 'Oyun Konsolu', type: 'game_console', origX: -9.8, origZ: 7.8, color: 0x38bdf8, weight: 'light', isTech: true },
    { name: 'Oyun Odası Pizzası', type: 'pizza_box', origX: -16.2, origZ: 6.4, color: 0xfef3c7, weight: 'light' },
    { name: 'Futbol Topu', type: 'soccer_ball', origX: -13.4, origZ: 4.4, color: 0xffffff, weight: 'light' },
    { name: 'Oyun Odası Çöp Kovası', type: 'trash_bin', origX: -20.4, origZ: -0.4, color: 0xa78bfa, weight: 'light' },

    // KIŞ BAHÇESİ (7 eşya)
    { name: 'Rattan Hasır Koltuk', type: 'armchair', origX: -19.6, origZ: 12.6, color: 0xe9c46a, weight: 'medium' },
    { name: 'Kış Bahçesi Bitkisi 1', type: 'potted_plant', origX: -20.5, origZ: 14.8, color: 0x4ade80, weight: 'medium' },
    { name: 'Kış Bahçesi Bitkisi 2', type: 'potted_plant', origX: -9.5, origZ: 14.6, color: 0x22c55e, weight: 'medium' },
    { name: 'Bahçe Taburesi', type: 'stool', origX: -11.2, origZ: 13.6, color: 0x84a98c, weight: 'light' },
    { name: 'Kış Bahçesi Minderi', type: 'pillow', origX: -17.4, origZ: 14.6, color: 0xf4a261, weight: 'light' },
    { name: 'Bahçe Yan Sehpası', type: 'side_table', origX: -17.4, origZ: 11.8, color: 0x52b788, weight: 'light' },
    { name: 'Bahçe Meyve Sepeti', type: 'fruit_basket', origX: -11.4, origZ: 11.8, color: 0xdeb484, weight: 'light' },

    // KORİDOR / ANTRE (6 eşya)
    { name: 'Antre Ayakkabılık', type: 'shoe_rack', origX: -20.4, origZ: -4.0, color: 0x60a5fa, weight: 'medium' },
    { name: 'Antre Saksısı', type: 'potted_plant', origX: -9.5, origZ: -4.2, color: 0x4ade80, weight: 'medium' },
    { name: 'Koridor Taburesi', type: 'stool', origX: 5.2, origZ: -4.2, color: 0xf6bd60, weight: 'light' },
    { name: 'Ayaklı Portmanto', type: 'coat_rack', origX: -17.6, origZ: -4.2, color: 0xf472b6, weight: 'medium' },
    { name: 'Koridor Futbol Topu', type: 'soccer_ball', origX: -5.2, origZ: -4.0, color: 0xffffff, weight: 'light' },
    { name: 'Antre Tamir Çantası', type: 'toolbox', origX: 10.2, origZ: -4.2, color: 0xef4444, weight: 'light' },

    // TERAS (2 eşya)
    { name: 'Teras Mangalı', type: 'bbq_grill', origX: 4.6, origZ: 14.4, color: 0xe63946, weight: 'medium' },
    { name: 'Teras Taburesi', type: 'stool', origX: 0.4, origZ: 14.4, color: 0x2a9d8f, weight: 'light' }
];

// Mobilde bile kasmayan yumuşak temas gölgesi (Contact Shadow)
function createSoftShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(36, 26, 58, 0.28)');
    g.addColorStop(0.65, 'rgba(36, 26, 58, 0.11)');
    g.addColorStop(1, 'rgba(36, 26, 58, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
}

const CONTACT_SHADOW_MAT = new THREE.MeshBasicMaterial({
    map: createSoftShadowTexture(),
    transparent: true,
    depthWrite: false
});
const CONTACT_SHADOW_GEO = new THREE.CircleGeometry(1, 18);
const _shadowBox = new THREE.Box3();
const _shadowSize = new THREE.Vector3();

ALL_ITEMS.forEach((item, idx) => {
    const meshGroup = buildDetailedItemMesh(item.type, item.color);
    meshGroup.position.set(item.origX, 0, item.origZ);

    _shadowBox.setFromObject(meshGroup);
    _shadowBox.getSize(_shadowSize);
    const r = Math.max(0.42, Math.min(2.1, Math.max(_shadowSize.x, _shadowSize.z) * 0.60));
    const sh = new THREE.Mesh(CONTACT_SHADOW_GEO, CONTACT_SHADOW_MAT);
    sh.rotation.x = -Math.PI / 2;
    sh.scale.set(r, r, 1);
    sh.position.set(0, 0.014, 0);
    meshGroup.add(sh);

    scene.add(meshGroup);
    worldItems.push({
        id: 'item_' + idx, ...item, group: meshGroup, _contactShadow: sh,
        vx: 0, vy: 0, vz: 0, isThrown: false, thrownBy: null, isBarricade: false, liftProgress: 0
    });
});

// ============================================================================
// 6. FIRLATMA DAĞILMA EFEKTLERİ (ÇAMAŞIR, KİTAP, SU, PİZZA, MEYVE, ÇÖP, TAMİR)
// ============================================================================
const scatterDebris = [];
const CLOTH_COLORS = [0xfb7185, 0x60a5fa, 0xfde047, 0xf472b6, 0x4ade80, 0xfff7ed, 0xc084fc, 0xfb923c];

function addScatterPiece(mesh, x, y, z, vx, vy, vz, life = 720) {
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
    for (let i = 0; i < 10; i++) {
        const col = CLOTH_COLORS[i % CLOTH_COLORS.length];
        const mesh = (i % 3 === 0)
            ? createRoundedBox(0.24, 0.07, 0.14, 0.03, getFabricMaterial(col))
            : createRoundedBox(0.38, 0.08, 0.34, 0.04, getFabricMaterial(col));
        const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 0.06 + Math.random() * 0.14;
        addScatterPiece(mesh, x, Math.max(0.55, y + 0.4), z, Math.cos(ang) * spd, 0.14 + Math.random() * 0.16, Math.sin(ang) * spd, 850);
    }
}

function spawnBookScatter(x, y, z) {
    for (let i = 0; i < 8; i++) {
        const col = CLOTH_COLORS[(i + 2) % CLOTH_COLORS.length];
        const book = createRoundedBox(0.30, 0.08, 0.22, 0.025, new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }));
        const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.5;
        const spd = 0.07 + Math.random() * 0.13;
        addScatterPiece(book, x, Math.max(0.7, y + 0.6), z, Math.cos(ang) * spd, 0.15 + Math.random() * 0.14, Math.sin(ang) * spd, 780);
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

function spawnPizzaScatter(x, y, z) {
    const sliceMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.65 });
    for (let i = 0; i < 6; i++) {
        const slice = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 3), sliceMat);
        slice.rotation.x = Math.PI / 2;
        const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 0.07 + Math.random() * 0.12;
        addScatterPiece(slice, x, Math.max(0.45, y + 0.3), z, Math.cos(ang) * spd, 0.15 + Math.random() * 0.12, Math.sin(ang) * spd, 720);
    }
}

function spawnFruitScatter(x, y, z) {
    const cols = [0xf43f5e, 0xfb923c, 0x4ade80, 0xfde047, 0xc084fc];
    for (let i = 0; i < 7; i++) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.38 }));
        const ang = (i / 7) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 0.08 + Math.random() * 0.13;
        addScatterPiece(f, x, Math.max(0.45, y + 0.3), z, Math.cos(ang) * spd, 0.16 + Math.random() * 0.13, Math.sin(ang) * spd, 680);
    }
}

function spawnTrashScatter(x, y, z) {
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
    for (let i = 0; i < 8; i++) {
        const ball = new THREE.Mesh(new THREE.DodecahedronGeometry(0.10, 0), i % 2 === 0 ? paperMat : MAT_CHROME);
        const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 0.07 + Math.random() * 0.13;
        addScatterPiece(ball, x, Math.max(0.5, y + 0.3), z, Math.cos(ang) * spd, 0.15 + Math.random() * 0.14, Math.sin(ang) * spd, 650);
    }
}

function spawnToolScatter(x, y, z) {
    for (let i = 0; i < 6; i++) {
        const tool = createRoundedBox(0.28, 0.06, 0.08, 0.02, i % 2 === 0 ? MAT_CHROME : new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }));
        const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 0.07 + Math.random() * 0.13;
        addScatterPiece(tool, x, Math.max(0.45, y + 0.3), z, Math.cos(ang) * spd, 0.14 + Math.random() * 0.14, Math.sin(ang) * spd, 650);
    }
}

// ============================================================================
// 7. POFUDUK 3D PASTEL BULUTLAR & CANLI ATMOSFER DÖNGÜSÜ
// ============================================================================
const clouds = [];
const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.0 });
const puffGeo = new THREE.SphereGeometry(1, 12, 10);

function createFluffyCloud(x, y, z, scale) {
    const g = new THREE.Group();
    const puffs = [
        [0, 0, 0, 1.45],
        [-1.25, -0.18, 0.15, 1.05],
        [1.30, -0.15, -0.10, 1.10],
        [0.45, 0.45, 0.20, 0.95],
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
    clouds.push({ group: g, baseX: x, baseY: y, phase: Math.random() * Math.PI * 2 });
}

[
    [-28, 3.5, -22, 1.6], [26, 4.2, -20, 1.8], [-32, 1.5, 4, 1.5],
    [30, 2.2, 6, 1.7], [-22, -1.0, 24, 1.4], [24, 0.5, 25, 1.5],
    [0, 5.5, -29, 2.0], [-14, 4.0, -28, 1.3], [15, 3.0, -27, 1.35]
].forEach(([x, y, z, s]) => createFluffyCloud(x, y, z, s));

const SCATTER_TYPES = new Set(['laundry_basket', 'bookshelf', 'water_jug', 'pizza_box', 'fruit_basket', 'trash_bin', 'toolbox']);
let atmosphereTick = 0;

(function updateInteractivePropsAndAtmosphereLoop() {
    requestAnimationFrame(updateInteractivePropsAndAtmosphereLoop);
    atmosphereTick++;

    for (let i = 0; i < worldItems.length; i++) {
        const it = worldItems[i];
        if (it._contactShadow) {
            it._contactShadow.visible = it.group.position.y < 0.15;
        }
        if (SCATTER_TYPES.has(it.type)) {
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
                } else if (it.type === 'pizza_box') {
                    spawnPizzaScatter(p.x, p.y, p.z);
                    it._refillTimer = 240;
                } else if (it.type === 'fruit_basket') {
                    spawnFruitScatter(p.x, p.y, p.z);
                    if (it.group.userData.fruitsGroup) it.group.userData.fruitsGroup.visible = false;
                    it._refillTimer = 280;
                } else if (it.type === 'trash_bin') {
                    spawnTrashScatter(p.x, p.y, p.z);
                    it._refillTimer = 240;
                } else if (it.type === 'toolbox') {
                    spawnToolScatter(p.x, p.y, p.z);
                    it._refillTimer = 240;
                }
            } else if (!it.isThrown && it._scattered) {
                it._refillTimer = (it._refillTimer || 0) - 1;
                if (it._refillTimer <= 0) {
                    it._scattered = false;
                    if (it.group.userData.clothesPile) it.group.userData.clothesPile.visible = true;
                    if (it.group.userData.booksGroup) it.group.userData.booksGroup.visible = true;
                    if (it.group.userData.fruitsGroup) it.group.userData.fruitsGroup.visible = true;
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

    if (atmosphereTick % 2 === 0) {
        const t = atmosphereTick * 0.012;
        for (let i = 0; i < clouds.length; i++) {
            const c = clouds[i];
            c.group.position.x = c.baseX + Math.sin(t * 0.35 + c.phase) * 2.4;
            c.group.position.y = c.baseY + Math.cos(t * 0.5 + c.phase) * 0.45;
        }
        const isBlackout = (typeof blackoutTimer !== 'undefined' && blackoutTimer > 0);
        scene.background.lerp(isBlackout ? NIGHT_SKY_COLOR : DAY_SKY_COLOR, 0.12);
        if (scene.fog) scene.fog.color.lerp(isBlackout ? NIGHT_FOG_COLOR : DAY_FOG_COLOR, 0.12);
        pastelRimLight.intensity = isBlackout ? 0.03 : 0.34;
        pastelWarmBounce.intensity = isBlackout ? 0.02 : 0.22;
    }
})();

// ============================================================================
// 8. ODA ALGILAMA VE ÇARPIŞMA KONTROLÜ
// ============================================================================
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