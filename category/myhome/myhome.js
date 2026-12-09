// 같이 하기 타이머 (sess-bar.js · Status 와 같은 것) — 같이 하기 할 때만 뜸
function withSessBar(fn) { if (window.SessBar) return fn(); const sc = document.createElement('script'); sc.src = 'category/minjung/status/sess-bar.js?v=7'; sc.onload = fn; document.head.appendChild(sc); }
/* ==========================================================================
   마이홈 — 내 방 디오라마 + 가구별 해빗 트래커
   - 방: three.js (vendor/three), 좌우 360도 회전, 카메라 쪽 벽은 자동으로 숨김
   - 창문: 부산 동구의 해 뜨고 지는 시간 + 날씨(맑음/흐림/비/눈)를 반영 (Open-Meteo, 키 필요 없음)
   - 기록: 이 저장소의 myhome/myhome.json  { log: { 가구id: { 'YYYY-MM-DD': { d: 1, m: '메모' } } } }
   ========================================================================== */
import * as THREE from '../../vendor/three/three.module.min.js';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { RoundedBoxGeometry } from '../../vendor/three/RoundedBoxGeometry.js';

/* ---------------- 가구 설정 (이름/기록할 행동/도장) — 가구마다 규칙 바꿀 곳 ---------------- */
// zone: 메뉴에서 묶어 보여줄 구역 (보통 집처럼)
const ZONES = ['현관', '주방', '거실', '침실', '욕실'];
const OBJECTS = {
    entrance: { zone: '현관', name: '현관',       act: '현관 정리',    emoji: '🚪' },
    shoes:    { zone: '현관', name: '신발 두는 곳', act: '신발 정리',  emoji: '👟' },
    sink:     { zone: '주방', name: '싱크대',     act: '설거지',       emoji: '🫧' },
    stove:    { zone: '주방', name: '인덕션',     act: '조리대 청소',  emoji: '🧽' },
    cook:     { zone: '주방', name: '요리',       act: '요리',         emoji: '🍳' },
    upper1:   { zone: '주방', name: '상부장 1',   act: '정리',         emoji: '✨' },
    upper2:   { zone: '주방', name: '상부장 2',   act: '정리',         emoji: '✨' },
    lower1:   { zone: '주방', name: '하부장 1',   act: '정리',         emoji: '✨' },
    lower2:   { zone: '주방', name: '하부장 2',   act: '정리',         emoji: '✨' },
    washer:   { zone: '주방', name: '세탁기',     act: '빨래',         emoji: '🧺', kinds: ['속옷', '잠옷', '흰옷', '외출복', '운동복', '양말', 'etc.'] },
    fridge:   { zone: '주방', name: '냉장고',     act: '냉장고 정리',  emoji: '🧊' },
    trash:    { zone: '주방', name: '쓰레기통',   act: '쓰레기 버리기', emoji: '🗑️' },
    kfloor:   { zone: '주방', name: '주방 바닥',  act: '바닥 청소',    emoji: '🧹' },
    recycle:  { zone: '주방', name: '분리수거함', act: '분리수거',     emoji: '♻️' },
    table:    { zone: '거실', name: '식탁',       act: '밥 챙겨 먹기', emoji: '🍚' },
    lfloor:   { zone: '거실', name: '거실 바닥',  act: '바닥 청소',    emoji: '🧹' },
    books:    { zone: '거실', name: '책장',       act: '독서',         emoji: '📚' },
    drawer:   { zone: '거실', name: '수납장',     act: '정리',         emoji: '🗂️' },
    desk:     { zone: '거실', name: '책상',       act: '공부',         emoji: '✏️' },
    bed:      { zone: '침실', name: '침대',       act: '이불 개기',    emoji: '🛏️' },
    vanity:   { zone: '침실', name: '화장대',     act: '스킨케어',     emoji: '🧴' },
    plant:    { zone: '침실', name: '아글라오네마', act: '물주기',    emoji: '💧' },
    closet:   { zone: '침실', name: '옷장',       act: '옷 정리',      emoji: '👕' },
    bath:     { zone: '욕실', name: '화장실',     act: '화장실 청소',  emoji: '🛁' }
};

// 기본값 (카드에서 고친 이름/행동/도장/종류는 myhome.json의 custom에 저장되어 이 위에 덮어씀)
const DEFAULT_OBJECTS = JSON.parse(JSON.stringify(OBJECTS));
function applyCustom(custom) {
    Object.keys(DEFAULT_OBJECTS).forEach(id => { OBJECTS[id] = Object.assign({}, DEFAULT_OBJECTS[id], (custom || {})[id] || {}); });
}
// Solar pen-2-linear (480 Design, CC BY 4.0)
const PEN = '<svg viewBox="0 0 24 24" width="15" height="15"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"><path d="M4 22H20"/><path d="M13.8881 3.66293L14.6296 2.92142C15.8581 1.69286 17.85 1.69286 19.0786 2.92142C20.3071 4.14999 20.3071 6.14188 19.0786 7.37044L18.3371 8.11195M13.8881 3.66293C13.8881 3.66293 13.9807 5.23862 15.3711 6.62894C16.7614 8.01926 18.3371 8.11195 18.3371 8.11195M13.8881 3.66293L7.07106 10.4799C6.60933 10.9416 6.37846 11.1725 6.17992 11.4271C5.94571 11.7273 5.74491 12.0522 5.58107 12.396C5.44219 12.6874 5.33894 12.9972 5.13245 13.6167L4.25745 16.2417M4.25745 16.2417L4.04356 16.8833C3.94194 17.1882 4.02128 17.5243 4.2485 17.7515C4.47573 17.9787 4.81182 18.0581 5.11667 17.9564L5.75834 17.7426L8.38334 16.8675C9.00282 16.6611 9.31256 16.5578 9.60398 16.4189C9.94775 16.2551 10.2727 16.0543 10.5729 15.8201C10.8275 15.6215 11.0584 15.3907 11.5201 14.9289L18.3371 8.11195M5.75834 17.7426L4.25745 16.2417"/></g></svg>';
const EMOJI_PICKS = ['🫧', '🧽', '🍳', '🧺', '🧹', '🛁', '🚪', '👟', '📚', '🗂️', '🧊', '🍚', '🛏️', '🧴', '✏️', '👕', '💧', '🗑️', '♻️', '🌿', '☕', '💊', '🏃', '💤', '✨', '🎀', '🐰', '🍓'];

// 부산광역시 동구
const HOME = { name: '부산 동구', lat: 35.1295, lon: 129.0454 };
// 날씨는 접속한 기기의 현재 위치 기준 (위치 권한을 거절하거나 못 받으면 집)
let PLACE = Object.assign({}, HOME);

// 메뉴에 들어올 때마다 새로 그림 (index.html의 작은 스크립트가 부름)
export function init() {
    const DATA = 'myhome/myhome.json';
    withSessBar(() => { try { SessBar.mount(document.getElementById('mh-wrap')); } catch (e) { console.warn(e); } });
    const repo = window.ghdb.repo();
    let db = { log: {} };

    /* ---------------- 방 크기 (도면 비율, 단위 m) ---------------- */
    const W = 3.5, D = 5.3, H = 2.35, T = 0.12;
    const EX = W - 3.2;                               // 도면보다 넓힌 만큼 (오른쪽 벽 가구는 이만큼 옮김)
    const X = x => x - W / 2, Z = z => z - D / 2;     // 도면 좌표(왼쪽 위 0,0) → 장면 좌표

    // 화이트 톤 + 연분홍 포인트만
    const C = {
        wall: 0xfffdfb, base: 0xf3eff0, trim: 0xf2b8c6, skirting: 0xf2eeec,
        white: 0xffffff, off: 0xfaf8f6, soft: 0xf1eeec, gray: 0xdedbd9, steel: 0xd3d7da, dark: 0x4f4b4d,
        pink: 0xf8d3dc, pinkMid: 0xf3b8c7, pinkDeep: 0xe99bb0, leaf: 0xa6d3a0, wood: 0xf0e6dc,
        oak: 0xecdcc8, oakDark: 0xdfcab1, silver: 0xe8ebee
    };

    /* ---------------- 기본 준비 ---------------- */
    const stage = document.getElementById('mh-stage');
    const canvas = document.getElementById('mh-canvas');
    const labelEl = document.getElementById('mh-label');

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(7.5, 8.2, 9.5);

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 0.55, 0.15);
    controls.enableDamping = true; controls.dampingFactor = 0.08;
    controls.enablePan = true;                 // 두 손가락으로 쓸면 그쪽으로 걸어가듯 이동 (바닥을 따라)
    controls.screenSpacePanning = false;
    controls.panSpeed = 0.9;
    controls.zoomSpeed = 1.4;                  // 두 손가락 오므리기/벌리기 줌을 또렷하게
    // 아이폰 사파리: 두 손가락 제스처가 페이지 확대로 새지 않게
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => stage.addEventListener(t, e => e.preventDefault(), { passive: false }));
    controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.3;
    controls.minDistance = 3.2; controls.maxDistance = 17;
    controls.rotateSpeed = 0.7;

    // 조명 (시간/날씨에 따라 아래 applySky에서 바뀜)
    const hemi = new THREE.HemisphereLight(0xffffff, 0xf4e9ec, 1.3); scene.add(hemi);
    const amb = new THREE.AmbientLight(0xffffff, 0.25); scene.add(amb);
    const sun = new THREE.DirectionalLight(0xfff5ea, 0.9);
    sun.position.set(2.5, 7, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -5; sun.shadow.camera.right = 5; sun.shadow.camera.top = 5; sun.shadow.camera.bottom = -5;
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xf5f3ff, 0.28); fill.position.set(-5, 4, -4); scene.add(fill);
    // 실내 불: 창밖이 어두워지면 저절로 켜짐 (applySky)
    const roomLamp = new THREE.PointLight(0xffe2bf, 0, 9, 1.2); roomLamp.position.set(0.1, 2.15, 0.1); scene.add(roomLamp);
    const bedLamp = new THREE.PointLight(0xffd7b0, 0, 4, 1.5); bedLamp.position.set(-0.6, 1.2, 1.8); scene.add(bedLamp);
    const kitchenLamp = new THREE.PointLight(0xfff0d6, 0, 2.8, 1.4); kitchenLamp.position.set(0.52 - W / 2, 1.45, 0.34 - D / 2); scene.add(kitchenLamp);   // 인덕션 위(환풍구) 조명
    const livingLamp = new THREE.PointLight(0xffe6c8, 0, 6, 1.1); livingLamp.position.set(1.9 - W / 2, 2.15, 3.0 - D / 2); scene.add(livingLamp);       // 거실 조명
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, emissive: 0xffe6c4, emissiveIntensity: 0, roughness: 0.6 });

    /* ---------------- 모양 도우미 ---------------- */
    const matCache = {};
    function mat(color, opts) {
        const key = color + JSON.stringify(opts || {});
        if (!matCache[key]) matCache[key] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0 }, opts || {}));
        return matCache[key];
    }
    function rbox(w, h, d, color, r, opts) {
        const rad = Math.min(r == null ? 0.05 : r, Math.min(w, h, d) / 2 - 0.001);
        const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.max(rad, 0.001)), mat(color, opts));
        m.castShadow = true; m.receiveShadow = true;
        return m;
    }
    function at(m, x, y, z) { m.position.set(x, y, z); return m; }
    function block(x0, x1, z0, z1, y0, h, color, r, opts) {
        return at(rbox(x1 - x0, h, z1 - z0, color, r, opts), X((x0 + x1) / 2), y0 + h / 2, Z((z0 + z1) / 2));
    }
    function cyl(rt, rb, h, color, seg) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 24), mat(color));
        m.castShadow = true; m.receiveShadow = true; return m;
    }
    function sphere(r, color, sx, sy, sz) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat(color));
        m.scale.set(sx || 1, sy || 1, sz || 1); m.castShadow = true; return m;
    }
    // 손잡이 (가는 막대)
    function handle(x, y, z, vertical, len) {
        const h = rbox(vertical ? 0.025 : (len || 0.16), vertical ? (len || 0.16) : 0.025, 0.025, C.gray, 0.01);
        return at(h, x, y, z);
    }

    // 경첩으로 열리는 문. 문 가로 범위(a0~a1), 앞면 위치(face), 높이(y0,h), 방향(facing: '+z' | '-z' | '-x')
    // hinge: 'a0' 또는 'a1' 쪽이 경첩. 반환된 pivot을 그룹에 넣으면 됨
    function hingedDoor(g, facing, a0, a1, face, y0, h, color, hinge, handleLen) {
        const w = a1 - a0, along = facing === '-x' ? 'z' : 'x';
        const pivot = new THREE.Group();
        const hingeAt = hinge === 'a0' ? a0 : a1;
        const pos = along === 'x' ? [X(hingeAt), y0 + h / 2, Z(face)] : [X(face), y0 + h / 2, Z(hingeAt)];
        pivot.position.set(pos[0], pos[1], pos[2]);
        const sign = hinge === 'a0' ? 1 : -1;
        const door = along === 'x' ? rbox(w - 0.01, h, 0.025, color, 0.01) : rbox(0.025, h, w - 0.01, color, 0.01);
        if (along === 'x') door.position.x = sign * w / 2; else door.position.z = sign * w / 2;
        pivot.add(door);
        const hd = handle(0, 0, 0, true, handleLen || 0.14);
        const hOff = sign * (w - 0.07), out = 0.02;
        if (along === 'x') hd.position.set(hOff, 0, facing === '+z' ? out : -out); else hd.position.set(-out, 0, hOff);
        pivot.add(hd);
        // 열릴 때 바깥으로 도는 각도
        let A;
        const OPEN = 0.95;                          // 활짝이 아니라 살짝 (약 55도)
        if (facing === '+z') A = hinge === 'a0' ? -OPEN : OPEN;
        else if (facing === '-z') A = hinge === 'a0' ? OPEN : -OPEN;
        else A = hinge === 'a0' ? -OPEN : OPEN;    // '-x'
        g.add(pivot);
        g.userData.doors.push({ pivot, A });
        return pivot;
    }

    // 속이 빈 가구 몸통 (앞면만 뚫림): 문을 열면 안이 보이게
    function carcass(g, x0, x1, z0, z1, y0, h, open, color) {
        const t = 0.025, col = color || C.white, inner = C.soft;
        const P = (a0, a1, b0, b1, yy, hh, c) => g.add(block(a0, a1, b0, b1, yy, hh, c, 0.006));
        P(x0, x1, z0, z1, y0, t, col); P(x0, x1, z0, z1, y0 + h - t, t, col);                 // 바닥/천장
        if (open !== '-x') P(x0, x0 + t, z0, z1, y0, h, col);
        if (open !== '+x') P(x1 - t, x1, z0, z1, y0, h, col);
        if (open !== '-z') P(x0, x1, z0, z0 + t, y0, h, col);
        if (open !== '+z') P(x0, x1, z1 - t, z1, y0, h, col);
        // 안쪽 벽 색 (살짝 회색)
        if (open === '+z') P(x0 + t, x1 - t, z0 + t, z0 + t + 0.004, y0 + t, h - 2 * t, inner);
        if (open === '-z') P(x0 + t, x1 - t, z1 - t - 0.004, z1 - t, y0 + t, h - 2 * t, inner);
        if (open === '-x') P(x1 - t - 0.004, x1 - t, z0 + t, z1 - t, y0 + t, h - 2 * t, inner);
        if (open === '+x') P(x0 + t, x0 + t + 0.004, z0 + t, z1 - t, y0 + t, h - 2 * t, inner);
    }

    const clickable = [];
    function furniture(id, build, wallName, dx) {
        const g = new THREE.Group();
        g.userData.id = id; if (wallName) g.userData.wall = wallName;
        g.userData.doors = [];
        build(g);
        if (dx) g.children.forEach(ch => { ch.position.x += dx; });
        const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3());
        g.children.forEach(ch => { ch.position.x -= c.x; ch.position.z -= c.z; ch.position.y -= box.min.y; });
        g.position.set(c.x, box.min.y, c.z);
        g.userData.top = box.max.y - box.min.y;
        scene.add(g); clickable.push(g);
        return g;
    }

    /* ---------------- 바닥 + 받침 (연분홍 테두리) ---------------- */
    function plankTexture() {
        const c = document.createElement('canvas'); c.width = 512; c.height = 512;
        const g = c.getContext('2d');
        g.fillStyle = '#f7f2ee'; g.fillRect(0, 0, 512, 512);
        const rows = 8;
        for (let r = 0; r < rows; r++) {
            const y = r * 512 / rows, off = (r % 2) * 128 + (r % 3) * 40;
            g.fillStyle = r % 2 ? '#f4eee9' : '#f8f4f0';
            g.fillRect(0, y + 1, 512, 512 / rows - 2);
            g.fillStyle = '#ebe2dc';
            g.fillRect(0, y, 512, 1.5);
            for (let x = -off; x < 512; x += 256) g.fillRect(x, y, 1.5, 512 / rows);
        }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.6, 2.6); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        return t;
    }
    scene.add(at(rbox(W + T * 2 + 0.06, 0.3, D + T * 2 + 0.06, C.base, 0.05), 0, -0.17, 0));
    // 받침 윗면 둘레 연분홍 선
    [[W + T * 2 + 0.08, 0.02, 0, -(D / 2 + T + 0.03)], [W + T * 2 + 0.08, 0.02, 0, D / 2 + T + 0.03]].forEach(([w, d, x, z]) =>
        scene.add(at(rbox(w, 0.025, d, C.trim, 0.008), x, -0.025, z)));
    [-(W / 2 + T + 0.03), W / 2 + T + 0.03].forEach(x => scene.add(at(rbox(0.02, 0.025, D + T * 2 + 0.08, C.trim, 0.008), x, -0.025, 0)));
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.02, D), new THREE.MeshStandardMaterial({ map: plankTexture(), roughness: 0.9 }));
    floor.receiveShadow = true; at(floor, 0, -0.01, 0); scene.add(floor);

    /* ---------------- 벽 (카메라 쪽 벽은 숨김) ---------------- */
    const walls = [], wallByName = {};
    function wall(name, normal, build) {
        const g = new THREE.Group(); g.userData.normal = normal; build(g); scene.add(g); walls.push(g); wallByName[name] = g; return g;
    }
    function wallSlab(w, h, d) {
        const g = new THREE.Group();
        g.add(at(rbox(w, h, d, C.wall, 0.02), 0, h / 2, 0));
        g.add(at(rbox(w + 0.01, 0.1, d + 0.02, C.skirting, 0.015), 0, 0.05, 0));
        g.add(at(rbox(w + 0.02, 0.025, d + 0.02, C.trim, 0.008), 0, h + 0.012, 0));     // 벽 윗면 연분홍 선
        return g;
    }
    // 위쪽 벽: 환풍구 + 닫힌 수납장 두 개
    wall('N', new THREE.Vector3(0, 0, -1), g => {
        g.add(at(wallSlab(W + T * 2, H, T), 0, 0, Z(0) - T / 2));
        g.add(at(rbox(0.7, 0.2, 0.46, C.white, 0.04), X(0.52), 1.68, Z(0.23)));                         // 후드
        g.add(at(rbox(0.72, 0.035, 0.48, C.soft, 0.012), X(0.52), 1.575, Z(0.24)));
        g.add(at(rbox(0.3, H - 1.78, 0.26, C.white, 0.03), X(0.52), 1.78 + (H - 1.78) / 2, Z(0.13)));  // 덕트
        const hoodLed = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.01, 0.07), glowMat); g.add(at(hoodLed, X(0.52), 1.555, Z(0.3)));

    });
    // 아래쪽 벽: 창문 (하늘은 시간/날씨로 바뀜)
    let skyTex, skyCanvas, weatherFX;
    wall('S', new THREE.Vector3(0, 0, 1), g => {
        g.add(at(wallSlab(W + T * 2, H, T), 0, 0, Z(D) + T / 2));
        g.add(at(rbox(1.96, 1.15, 0.08, C.white, 0.04), X(1.71), 1.48, Z(D) - 0.03));
        skyCanvas = document.createElement('canvas'); skyCanvas.width = 256; skyCanvas.height = 144;
        skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace;
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.0), new THREE.MeshBasicMaterial({ map: skyTex }));
        at(glass, X(1.71), 1.48, Z(D) - 0.075); glass.rotation.y = Math.PI; g.add(glass);
        g.add(at(rbox(0.04, 1.0, 0.03, C.white, 0.01), X(1.71), 1.48, Z(D) - 0.09));
        g.add(at(rbox(2.1, 0.05, 0.16, C.white, 0.02), X(1.71), 0.9, Z(D) - 0.08));

        const rod = cyl(0.015, 0.015, 2.6, C.gray); rod.rotation.z = Math.PI / 2; g.add(at(rod, X(1.71), 2.17, Z(D) - 0.12));
        weatherFX = new THREE.Group(); g.add(weatherFX);
    });
    wall('W', new THREE.Vector3(-1, 0, 0), g => g.add(at(wallSlab(T, H, D), X(0) - T / 2, 0, 0)));
    wall('E', new THREE.Vector3(1, 0, 0), g => g.add(at(wallSlab(T, H, D), X(W) + T / 2, 0, 0)));

    /* ---------------- 커튼: 누르면 닫힘/열림, 닫아 둔 커튼은 해 뜨면 저절로 열림 ---------------- */
    const curtainPanels = [];
    let curtainT = 0;                 // 0 열림 → 1 닫힘 (화면 애니메이션 값)
    furniture('curtain', g => {
        [[0.62, 1.2], [2.8, 2.22]].forEach(([xo, xc]) => {
            const m = rbox(0.26, 1.45, 0.07, C.pink, 0.035); at(m, X(xo), 1.42, Z(D) - 0.12);
            m.userData = { xo: X(xo), xc: X(xc) };
            g.add(m); curtainPanels.push(m);
        });
    }, 'S');
    function stepCurtain(dt) {
        const want = curtainClosed() ? 1 : 0;
        if (Math.abs(want - curtainT) < 0.001) return;
        curtainT += (want - curtainT) * Math.min(1, dt * 4);
        curtainPanels.forEach(m => {
            m.position.x = m.userData.xo + (m.userData.xc - m.userData.xo) * curtainT - m.parent.position.x;
            m.scale.x = 1 + curtainT * (1.08 / 0.26 - 1);          // 0.26m → 1.08m 로 펼쳐짐
        });
    }

    /* ---------------- 부엌 (올 화이트) ---------------- */
    scene.add(block(0, 0.98, 0, 0.62, 0, 0.86, C.white, 0.04));
    scene.add(block(-0.01, 2.11, -0.01, 0.65, 0.86, 0.05, C.off, 0.02));        // 상판
    // 상부장 2개 (따로지만 딱 붙어 있음) / 하부장 2개 — 각각 눌러서 '정리' 기록
    // 가리키거나 누르면 문이 실제로 열림 (안에 그릇/병 조금)
    [['upper1', 0.94, 1.51, 'a0'], ['upper2', 1.51, 2.08, 'a1']].forEach(([id, x0, x1, hinge]) => furniture(id, g => {
        carcass(g, x0, x1, 0, 0.34, 1.36, 0.62, '+z');
        g.add(block(x0 + 0.03, x1 - 0.03, 0.03, 0.33, 1.66, 0.02, C.white, 0.005));      // 가운데 선반
        g.add(at(cyl(0.09, 0.09, 0.05, C.white), X((x0 + x1) / 2 - 0.08), 1.44, Z(0.18)));
        g.add(at(cyl(0.04, 0.04, 0.12, C.pink), X((x0 + x1) / 2 + 0.12), 1.74, Z(0.18)));
        hingedDoor(g, '+z', x0 + 0.012, x1 - 0.012, 0.35, 1.375, 0.59, C.off, hinge);
    }, 'N'));
    [['lower1', 0.98, 1.535, 'a0'], ['lower2', 1.535, 2.09, 'a1']].forEach(([id, x0, x1, hinge]) => furniture(id, g => {
        carcass(g, x0, x1, 0, 0.6, 0, 0.86, '+z');
        g.add(block(x0 + 0.03, x1 - 0.03, 0.03, 0.58, 0.44, 0.02, C.white, 0.005));      // 가운데 선반
        g.add(at(cyl(0.06, 0.06, 0.18, C.white), X((x0 + x1) / 2), 0.2, Z(0.46)));
        hingedDoor(g, '+z', x0 + 0.005, x1 - 0.005, 0.615, 0.08, 0.7, C.off, hinge);
    }));
    furniture('stove', g => {
        g.add(block(0.18, 0.86, 0.08, 0.56, 0.91, 0.03, C.dark, 0.012, { roughness: 0.3 }));
        [[0.36, 0.22], [0.66, 0.4]].forEach(([x, z]) => {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.008, 8, 32), mat(0xf3a5b5, { emissive: 0xec8aa0, emissiveIntensity: 0.35 }));
            ring.rotation.x = Math.PI / 2; g.add(at(ring, X(x), 0.945, Z(z)));
        });
    });
    furniture('sink', g => {
        g.add(block(0.98, 1.72, 0.1, 0.52, 0.86, 0.065, C.steel, 0.03, { roughness: 0.3, metalness: 0.25 }));
        g.add(block(1.03, 1.67, 0.14, 0.48, 0.89, 0.03, 0xc5cacf, 0.012, { roughness: 0.3, metalness: 0.25 }));
        g.add(at(cyl(0.022, 0.022, 0.28, C.steel), X(1.35), 1.05, Z(0.06)));
        const spout = cyl(0.02, 0.02, 0.18, C.steel); spout.rotation.x = Math.PI / 2; g.add(at(spout, X(1.35), 1.18, Z(0.14)));
    });
    furniture('washer', g => {
        g.add(block(0.12, 0.84, 0.58, 0.64, 0.06, 0.74, C.white, 0.04));
        const door = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 36), mat(0xe3edf3, { roughness: 0.15 }));
        door.rotation.x = Math.PI / 2; g.add(at(door, X(0.48), 0.4, Z(0.655)));
        g.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 10, 36), mat(C.gray)), X(0.48), 0.4, Z(0.665)));
        g.add(at(sphere(0.02, C.pinkDeep), X(0.74), 0.7, Z(0.65)));
    });

    /* ---------------- 현관 / 화장실 ---------------- */
    furniture('entrance', g => {
        g.add(block(2.29 + EX, 3.07 + EX, 0.0, 0.012, 0.02, 1.98, 0x6e6a6c, 0.004));        // 문 뒤 (열리면 보이는 바깥)
        hingedDoor(g, '+z', 2.27 + EX, 3.09 + EX, 0.035, 0.0, 2.0, C.silver, 'a1', 0.16);  // 현관문 (옅은 실버, 눌러야 열림)
    }, 'N');
    // 현관문 안쪽에 붙인 메모지 (눌러서 메모 보기/쓰기). 메모 수만큼(최대 4장), 없으면 빈 한 장
    const noteColors = [0xfde4ea, 0xfff3c8, 0xe6f1fb, 0xeaf5e3];
    let notesGroup = null;
    function buildNotes(count) {
        if (notesGroup) { notesGroup.clear(); } else { notesGroup = furniture('notes', g => {
            g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.002), new THREE.MeshBasicMaterial({ visible: false })), X(2.68 + EX), 1.4, Z(0.07)));   // 누르는 영역
        }, 'N'); }
        const n = Math.max(1, Math.min(4, count));
        if (notesGroup.children.length === 0) notesGroup.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.002), new THREE.MeshBasicMaterial({ visible: false })), 0, 0.25, 0));
        for (let i = 0; i < n; i++) {
            const note = rbox(0.15, 0.15, 0.006, noteColors[i % noteColors.length], 0.004);
            note.position.set(-0.1 + (i % 2) * 0.19, 0.3 - Math.floor(i / 2) * 0.19 + (i % 2 ? -0.02 : 0), 0.004);
            note.rotation.z = [0.06, -0.05, -0.03, 0.07][i];
            const tape = rbox(0.06, 0.02, 0.008, 0xffffff, 0.003, { transparent: true, opacity: 0.75 });
            tape.position.set(note.position.x, note.position.y + 0.075, 0.008); tape.rotation.z = note.rotation.z;
            notesGroup.add(note, tape);
        }
        notesGroup.userData.top = 0.5;
    }
    buildNotes(0);

    // 신발 두는 바닥: 현관문 앞, 싱크대만큼 나와 있는 타일 바닥 (한 칸 낮음)
    furniture('shoes', g => {
        g.add(block(2.14, W, 0, 0.64, -0.03, 0.035, 0xe7e4e2, 0.006));
        for (let x = 2.14 + 0.27; x < W - 0.05; x += 0.27) g.add(block(x - 0.004, x + 0.004, 0.01, 0.63, 0.0, 0.008, 0xd8d4d2, 0.002));
        g.add(block(2.15, W, 0.36, 0.364, 0.0, 0.008, 0xd8d4d2, 0.002));
        g.add(block(2.12, W, 0.62, 0.66, 0, 0.04, C.off, 0.01));                    // 마루와의 턱
    });
    // 현관문과 화장실 문 사이, 화장실 쪽 벽: 액자처럼 납작하게 걸린 분리수거 봉지 + 아래 쓰레기통
    furniture('recycle', g => {
        g.add(at(rbox(0.04, 0.03, 0.56, C.gray, 0.01), X(W) - 0.03, 1.63, Z(0.96)));                 // 걸이 (장바구니까지)
        g.add(at(rbox(0.04, 0.55, 0.26, 0xeeeae8, 0.02), X(W) - 0.035, 1.31, Z(0.83)));          // 납작한 분리수거 봉지
        g.add(at(rbox(0.045, 0.035, 0.26, C.white, 0.01), X(W) - 0.035, 1.6, Z(0.83)));
    }, 'E');
    // 분리수거 옆에 걸린 장바구니(에코백) — 눌러서 장보기 목록
    furniture('shop', g => {
        g.add(at(rbox(0.05, 0.34, 0.24, 0xf2ebe1, 0.03), X(W) - 0.045, 1.22, Z(1.08)));            // 가방
        g.add(at(rbox(0.052, 0.06, 0.1, C.pink, 0.01), X(W) - 0.07, 1.2, Z(1.08)));                // 작은 분홍 라벨
        [1.02, 1.14].forEach(z => {                                                                // 손잡이 두 줄
            const h = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.007, 6, 20, Math.PI), mat(0xe2d6c6));
            h.rotation.y = Math.PI / 2; at(h, X(W) - 0.045, 1.39, Z(z)); g.add(h);
        });
    }, 'E');
    furniture('trash', g => {
        g.add(at(cyl(0.14, 0.12, 0.4, C.white, 32), X(1.4), 0.2, Z(2.15)));          // 식탁 아래
        g.add(at(cyl(0.145, 0.145, 0.03, C.soft, 32), X(1.4), 0.415, Z(2.15)));
        g.add(at(rbox(0.07, 0.02, 0.04, C.gray, 0.008), X(1.4), 0.02, Z(1.99)));
    });
    furniture('bath', g => {
        g.add(block(W - 0.012, W, 1.23, 2.03, 0.02, 1.98, 0xdfe7ec, 0.004));             // 문 뒤 (열리면 보이는 화장실 타일)
        hingedDoor(g, '-x', 1.21, 2.05, W - 0.035, 0.0, 2.0, C.oak, 'a0', 0.16);          // 화장실 문 (우드, 눌러야 열림)
    }, 'E');

    /* ---------------- 요리 스티커 (조리대와 냉장고 사이, 조리대 쪽): 누르면 요리 기록 ---------------- */
    let cookSprite = null;
    furniture('cook', g => {
        const tex = new THREE.TextureLoader().load('myhome/assets/chef.png'); tex.colorSpace = THREE.SRGBColorSpace;
        const h = 0.36, w = h * 351 / 309;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide }));
        m.rotation.y = Math.PI / 2;                                       // 왼쪽 벽에 납작하게 붙임 (방 쪽을 봄)
        at(m, X(0) + 0.006, 1.14, Z(0.95)); g.add(m); cookSprite = null;
    }, 'W');

    /* ---------------- 위에서부터 책장(식탁 쪽) · 수납장(뚫림, 세탁기 쪽) · 냉장고(세탁기 쪽) ---------------- */
    const U0 = 0.04, U1 = 1.0, UZ0 = 1.76, UZ1 = 2.54;
    furniture('fridge', g => {
        carcass(g, U0, U1, UZ0, UZ1, 0, 0.92, '-z');
        g.add(block(U0 + 0.03, U1 - 0.03, UZ0 + 0.03, UZ1 - 0.03, 0.46, 0.02, 0xe8eef2, 0.004));    // 칸
        g.add(at(cyl(0.05, 0.05, 0.2, C.pink), X(U0 + 0.3), 0.18, Z(UZ0 + 0.2)));
        g.add(at(rbox(0.18, 0.1, 0.14, 0xe7f1e4, 0.02), X(U0 + 0.62), 0.54, Z(UZ0 + 0.2)));
        hingedDoor(g, '-z', U0 + 0.04, U1 - 0.04, UZ0 - 0.005, 0.47, 0.41, C.off, 'a0', 0.16);
        hingedDoor(g, '-z', U0 + 0.04, U1 - 0.04, UZ0 - 0.005, 0.05, 0.4, C.off, 'a0', 0.16);
    });
    furniture('drawer', g => {   // 수납장: 문 없이 뚫린 칸, 세탁기 쪽(-z)을 봄
        carcass(g, U0, U1, UZ0, UZ1, 0.92, 0.5, '-z');
    });
    furniture('books', g => {    // 책장: 문 없이 식탁 쪽(+x)을 봄
        carcass(g, U0, U1, UZ0, UZ1, 1.42, 0.58, '+x');
        const cols = [C.pinkMid, C.white, C.pink, C.gray, C.pinkDeep, C.white, C.soft];   // 책장 안에 들어가는 만큼만
        let z = UZ0 + 0.06;
        cols.forEach((col, i) => {
            const w = 0.065 + (i % 3) * 0.012, h = 0.26 + (i % 4) * 0.03;
            g.add(at(rbox(0.28, h, w, col, 0.012), X(U1 - 0.2), 1.445 + h / 2, Z(z + w / 2)));
            z += w + 0.008;
        });
    });
    furniture('table', g => {
        g.add(block(1.0, 1.96, 1.88, 2.42, 0.68, 0.05, C.white, 0.02));
        [[1.9, 1.94], [1.9, 2.36]].forEach(([x, z]) => g.add(at(cyl(0.022, 0.022, 0.68, C.soft), X(x), 0.34, Z(z))));
    });

    /* ---------------- 바닥 (눌러서 바닥 청소 기록): 가리키면 살짝 분홍 ---------------- */
    function floorArea(id, x0, x1, z0, z1) {
        furniture(id, g => {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0),
                new THREE.MeshBasicMaterial({ color: 0xf3b8c7, transparent: true, opacity: 0, depthWrite: false }));
            m.rotation.x = -Math.PI / 2; at(m, X((x0 + x1) / 2), 0.004, Z((z0 + z1) / 2));
            g.add(m); g.userData.floor = m.material;
        });
    }
    floorArea('kfloor', 0, W, 0.66, 1.76);
    floorArea('lfloor', 0, W, 1.76, D);

    /* ---------------- 침대 (머리는 창문 쪽) ---------------- */
    furniture('bed', g => {
        g.add(block(0.02, 1.56, 2.62, 5.24, 0, 0.28, C.off, 0.06));
        g.add(block(0.02, 1.56, 5.12, 5.24, 0, 0.82, C.white, 0.05));                  // 머리판
        g.add(block(0.07, 1.51, 2.66, 5.12, 0.28, 0.2, C.white, 0.08));                // 매트리스
        g.add(block(0.05, 1.53, 2.64, 4.4, 0.4, 0.14, C.pink, 0.07));                  // 이불
        g.add(block(0.05, 1.53, 4.26, 4.42, 0.41, 0.15, C.white, 0.06));              // 이불 끝 접힘
        [0.42, 1.14].forEach(x => g.add(at(rbox(0.58, 0.16, 0.36, C.white, 0.08), X(x), 0.56, Z(4.82))));
    });

    /* ---------------- 오른쪽: 화장대 / 책상 / 옷장 ---------------- */
    furniture('vanity', g => {
        // 좌식 화장대: 책상 절반 높이, 왼쪽은 다리, 오른쪽은 서랍 두 칸, 위에 세워 둔 거울
        const VT = 0.36;
        g.add(block(2.62, 3.18, 2.3, 3.1, VT - 0.04, 0.04, C.white, 0.015));
        [[2.67, 2.35], [3.13, 2.35]].forEach(([x, z]) => g.add(block(x - 0.025, x + 0.025, z - 0.025, z + 0.025, 0, VT - 0.04, C.white, 0.008)));
        g.add(block(2.64, 3.16, 2.8, 3.08, 0.02, VT - 0.06, C.white, 0.015));               // 서랍장 몸통
        [0.03, 0.17].forEach(y => {
            g.add(block(2.625, 2.64, 2.82, 3.06, y, 0.12, C.off, 0.006));
            g.add(at(sphere(0.012, C.gray), X(2.615), y + 0.06, Z(2.94)));
        });
        const mz = 2.62, mx = 3.06;                                                       // 거울
        g.add(at(rbox(0.1, 0.02, 0.16, C.white, 0.008), X(mx), VT + 0.01, Z(mz)));
        g.add(at(cyl(0.012, 0.012, 0.14, C.white), X(mx), VT + 0.08, Z(mz)));
        const frame = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 10, 40), mat(C.white));
        frame.scale.set(1, 1.25, 1); frame.rotation.y = Math.PI / 2; at(frame, X(mx), VT + 0.33, Z(mz)); g.add(frame);
        const glass = new THREE.Mesh(new THREE.CircleGeometry(0.15, 36), mat(0xe9f1f6, { roughness: 0.1, emissive: 0xe9f1f6, emissiveIntensity: 0.25 }));
        glass.scale.set(1, 1.25, 1); glass.rotation.y = -Math.PI / 2; at(glass, X(mx) - 0.006, VT + 0.33, Z(mz)); g.add(glass);
        [[2.82, 2.4, C.pinkMid, 0.11], [2.9, 2.48, C.white, 0.08], [2.8, 2.98, C.pink, 0.09]].forEach(([x, z, col, h]) =>
            g.add(at(cyl(0.028, 0.032, h, col), X(x), VT + h / 2, Z(z))));
    }, null, EX);
    furniture('desk', g => {
        g.add(block(2.55, 3.18, 3.2, 4.28, 0.72, 0.05, C.oak, 0.02));
        [[2.6, 3.25], [2.6, 4.23], [3.13, 3.25], [3.13, 4.23]].forEach(([x, z]) => g.add(at(cyl(0.022, 0.022, 0.72, C.oakDark), X(x), 0.36, Z(z))));
        const lap = new THREE.Group();                                                              // 노트북: 벽 쪽, 가운데 자리를 보게 살짝 돌림
        lap.add(at(rbox(0.26, 0.02, 0.38, C.gray, 0.01), 0, 0, 0));
        const screen = rbox(0.02, 0.24, 0.38, C.dark, 0.01); screen.rotation.z = -0.22; lap.add(at(screen, 0.13, 0.12, 0));
        lap.rotation.y = 0.32; g.add(at(lap, X(2.98), 0.78, Z(3.56)));
        [-1, 1].forEach(sd => {                                                                    // 펼친 책
            const pg = rbox(0.22, 0.012, 0.16, 0xfffdf8, 0.004); pg.rotation.x = sd * 0.06; g.add(at(pg, X(2.73), 0.778, Z(3.95) + sd * 0.082));
        });
        g.add(at(rbox(0.23, 0.008, 0.34, C.pinkMid, 0.003), X(2.73), 0.77, Z(3.95)));              // 책 표지
        // 필기구: 오른손잡이라 공책 오른쪽
        const pen = cyl(0.006, 0.006, 0.15, C.dark, 8); pen.rotation.z = Math.PI / 2; pen.rotation.y = 0.35; g.add(at(pen, X(2.72), 0.783, Z(4.19)));
        const pen2 = cyl(0.006, 0.006, 0.13, C.pinkDeep, 8); pen2.rotation.z = Math.PI / 2; pen2.rotation.y = -0.2; g.add(at(pen2, X(2.7), 0.783, Z(4.23)));
    }, null, EX);
    furniture('closet', g => {
        carcass(g, 2.62, 3.18, 4.34, 5.27, 0, 2.0, '-x');
        const rodM = cyl(0.012, 0.012, 0.8, C.gray); rodM.rotation.x = Math.PI / 2; g.add(at(rodM, X(2.9), 1.7, Z(4.8)));   // 옷걸이 봉
        [[4.5, C.pink], [4.62, C.white], [4.74, 0xe3edf4], [4.9, C.pinkMid], [5.04, C.white]].forEach(([z, col]) =>
            g.add(at(rbox(0.36, 0.62, 0.05, col, 0.02), X(2.9), 1.34, Z(z))));
        hingedDoor(g, '-x', 4.38, 4.8, 2.605, 0.08, 1.84, C.off, 'a0', 0.22);
        hingedDoor(g, '-x', 4.81, 5.23, 2.605, 0.08, 1.84, C.off, 'a1', 0.22);
    }, null, EX);

    // 창가 화분: 아글라오네마 (넓고 끝이 뾰족한 잎, 초록 가장자리 + 분홍 무늬) — 눌러서 물주기
    furniture('plant', g => {
        const px = X(2.2), pz = Z(5.0);
        g.add(at(cyl(0.13, 0.1, 0.24, C.white, 32), px, 0.12, pz));
        g.add(at(cyl(0.12, 0.12, 0.02, 0x8b7262, 24), px, 0.235, pz));                 // 흙
        const leafGeo = new THREE.SphereGeometry(1, 20, 12);
        const N = 11;
        for (let i = 0; i < N; i++) {
            const ang = i / N * Math.PI * 2 + (i % 2) * 0.3;
            const tilt = 0.55 + (i % 3) * 0.18;                  // 바깥으로 눕는 정도
            const len = 0.2 + (i % 4) * 0.025, wid = 0.075;
            const leaf = new THREE.Group();
            const stem = cyl(0.006, 0.008, 0.16, 0x4f7a4a, 6); stem.position.y = 0.08; leaf.add(stem);
            const outer = new THREE.Mesh(leafGeo, mat(0x2f5b34)); outer.scale.set(wid, 0.012, len); outer.position.set(0, 0.17, len * 0.85); outer.castShadow = true;
            const inner = new THREE.Mesh(leafGeo, mat(0xdbe6c0)); inner.scale.set(wid * 0.62, 0.014, len * 0.78); inner.position.set(0, 0.172, len * 0.85);
            const vein = new THREE.Mesh(leafGeo, mat(0xf3f6e2)); vein.scale.set(0.006, 0.016, len * 0.8); vein.position.set(0, 0.174, len * 0.85);
            // 진한 초록 점 몇 개를 얹어 점무늬처럼
            for (let k = 0; k < 5; k++) {
                const dot = new THREE.Mesh(leafGeo, mat(0x3d6b41));
                dot.scale.set(0.009 + (k % 2) * 0.006, 0.016, 0.014 + (k % 3) * 0.006);
                dot.position.set(((k * 37) % 9 - 4) * 0.008, 0.175, len * (0.45 + (k * 0.13) % 0.75));
                leaf.add(dot);
            }
            leaf.add(outer, inner, vein);
            leaf.rotation.order = 'YXZ'; leaf.rotation.y = ang; leaf.rotation.x = -(Math.PI / 2 - tilt) * 0.55;
            at(leaf, px, 0.22, pz);
            g.add(leaf);
        }
    });

    /* ==========================================================================
       하늘 / 날씨 (창문 + 방 밝기)
       ========================================================================== */
    let weather = null;     // Open-Meteo 응답
    let sky = { phase: 'day', kind: 'clear' };
    const WMO = c => c === 0 ? 'clear' : c <= 2 ? 'partly' : c === 3 ? 'cloudy' : c <= 48 ? 'fog'
        : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : c >= 95 ? 'storm' : 'rain';
    const KIND_TXT = { clear: '맑음', partly: '구름 조금', cloudy: '흐림', fog: '안개', rain: '비', snow: '눈', storm: '뇌우' };
    const KIND_IC = { clear: '☀️', partly: '⛅', cloudy: '☁️', fog: '🌫️', rain: '🌧️', snow: '❄️', storm: '⛈️' };

    function phaseNow() {
        const now = new Date();
        let rise, set;
        if (weather && weather.daily && weather.daily.sunrise) { rise = new Date(weather.daily.sunrise[0]); set = new Date(weather.daily.sunset[0]); }
        else { rise = new Date(now); rise.setHours(7, 10, 0, 0); set = new Date(now); set.setHours(17, 20, 0, 0); }   // 받기 전 대략값
        const m = 40 * 60000;
        if (now < rise - m || now > set.getTime() + m) return 'night';
        if (Math.abs(now - rise) <= m) return 'dawn';
        if (Math.abs(now - set) <= m) return 'dusk';
        return 'day';
    }

    function drawSky() {
        const g = skyCanvas.getContext('2d'), w = skyCanvas.width, h = skyCanvas.height;
        const P = {
            day:   ['#9fd0f2', '#d8eefb'], dawn: ['#f6c9d5', '#fde8d8'],
            dusk:  ['#d9a6c9', '#f8c7b5'], night: ['#1f2a4a', '#3b4a72']
        }[sky.phase];
        const grey = ['cloudy', 'fog', 'rain', 'storm', 'snow'].includes(sky.kind);
        const top = grey ? (sky.phase === 'night' ? '#2a2f3d' : '#b9c1ca') : P[0];
        const bot = grey ? (sky.phase === 'night' ? '#3e4453' : '#dde2e6') : P[1];
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(1, bot);
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        if (sky.phase === 'night') {
            if (!grey) { g.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 26; i++) g.fillRect((i * 97) % w, (i * 53) % (h * 0.7), 1.5, 1.5); }
            g.fillStyle = grey ? 'rgba(255,250,230,.35)' : '#fff6d8'; g.beginPath(); g.arc(w * 0.72, h * 0.3, 11, 0, 7); g.fill();
        } else if (!grey) {
            g.fillStyle = sky.phase === 'day' ? 'rgba(255,248,215,.95)' : 'rgba(255,225,200,.95)';
            g.beginPath(); g.arc(w * 0.25, sky.phase === 'day' ? h * 0.28 : h * 0.75, 14, 0, 7); g.fill();
        }
        if (sky.kind !== 'clear') {
            g.fillStyle = sky.phase === 'night' ? 'rgba(120,130,150,.55)' : 'rgba(255,255,255,.85)';
            const n = sky.kind === 'partly' ? 2 : 4;
            for (let i = 0; i < n; i++) {
                const cx = (i * 71 + 30) % w, cy = 18 + (i % 2) * 20;
                [[0, 0, 14], [12, -5, 12], [24, 0, 13], [10, 5, 12]].forEach(([dx, dy, r]) => { g.beginPath(); g.arc(cx + dx, cy + dy, r, 0, 7); g.fill(); });
            }
        }
        // 계절 나무 (봄 벚꽃 / 여름 초록 / 가을 단풍 / 겨울 빈 가지)
        drawSeasonTree(g, w, h);
        // 건물 실루엣 살짝 (아래쪽)
        g.fillStyle = sky.phase === 'night' ? 'rgba(20,25,45,.7)' : 'rgba(255,255,255,.55)';
        [[0, 40], [30, 28], [52, 48], [88, 34], [120, 52], [160, 30], [190, 44], [225, 36]].forEach(([x, hh]) => g.fillRect(x, h - hh, 26, hh));
        if (sky.phase === 'night') {
            g.fillStyle = 'rgba(255,220,150,.75)';
            for (let i = 0; i < 14; i++) g.fillRect((i * 37) % w + 6, h - 8 - (i * 13) % 30, 3, 3);
        }
        skyTex.needsUpdate = true;
    }

    function drawSeasonTree(g, w, h) {
        const mo = new Date().getMonth() + 1;
        const season = mo >= 3 && mo <= 5 ? 'spring' : mo >= 6 && mo <= 8 ? 'summer' : mo >= 9 && mo <= 11 ? 'autumn' : 'winter';
        const night = sky.phase === 'night';
        const trunk = night ? '#3a3340' : '#a88a74';
        const leaf = {
            spring: night ? ['#6d5468', '#7d6077'] : ['#f9cfdc', '#f4b5c8', '#fde6ee'],
            summer: night ? ['#2e4a3e', '#3a5a4a'] : ['#9fd39a', '#86c482', '#b7e0b0'],
            autumn: night ? ['#5a3d34', '#6b4638'] : ['#f2a65a', '#e9805d', '#f6c56f', '#d96b52'],
            winter: null
        }[season];
        const bx = w * 0.84, by = h;
        g.strokeStyle = trunk; g.lineCap = 'round';
        g.lineWidth = 7; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - 4, h * 0.45); g.stroke();
        g.lineWidth = 3;
        [[-4, 0.55, -30, 0.3], [-3, 0.62, 26, 0.36], [-4, 0.48, -14, 0.18], [-3, 0.5, 20, 0.2]].forEach(([x0, y0, dx, y1]) => {
            g.beginPath(); g.moveTo(bx + x0, h * y0); g.lineTo(bx + x0 + dx, h * y1); g.stroke();
        });
        if (leaf) {
            const blobs = [[0, 0.3, 26], [-24, 0.38, 20], [22, 0.36, 20], [-10, 0.18, 18], [14, 0.2, 17], [-30, 0.26, 14], [30, 0.24, 14]];
            blobs.forEach(([dx, yy, r], i) => { g.fillStyle = leaf[i % leaf.length]; g.beginPath(); g.arc(bx + dx, h * yy, r, 0, 7); g.fill(); });
            if (!night && (season === 'spring' || season === 'autumn')) {      // 떨어지는 꽃잎/잎
                g.fillStyle = leaf[1];
                for (let i = 0; i < 10; i++) { g.beginPath(); g.ellipse(bx - 60 + (i * 23) % 90, h * 0.5 + (i * 17) % (h * 0.45), 2.5, 1.6, i, 0, 7); g.fill(); }
            }
        } else if (sky.kind === 'snow') {
            g.fillStyle = 'rgba(255,255,255,.9)';
            [[-26, 0.3], [24, 0.36], [-14, 0.18], [18, 0.2]].forEach(([dx, yy]) => { g.beginPath(); g.ellipse(bx + dx, h * yy, 8, 2.5, 0, 0, 7); g.fill(); });
        }
    }

    // 비/눈 (창문 안쪽에서만 보이게)
    let drops = null;
    function setWeatherFX() {
        weatherFX.clear(); drops = null;
        const kind = sky.kind;
        if (!['rain', 'storm', 'snow'].includes(kind)) return;
        const snow = kind === 'snow', N = snow ? 70 : 90;
        const pos = new Float32Array(N * (snow ? 3 : 6));
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const m = snow ? new THREE.PointsMaterial({ color: 0xffffff, size: 0.035, transparent: true, opacity: 0.9 })
            : new THREE.LineBasicMaterial({ color: 0xdfe9f2, transparent: true, opacity: 0.7 });
        const obj = snow ? new THREE.Points(geo, m) : new THREE.LineSegments(geo, m);
        weatherFX.add(obj);
        const seeds = [];
        for (let i = 0; i < N; i++) seeds.push({ x: Math.random(), y: Math.random(), v: snow ? 0.12 + Math.random() * 0.1 : 1.4 + Math.random() * 0.8, p: Math.random() * 6 });
        drops = { snow, seeds, geo, pos };
    }
    function stepWeatherFX(dt) {
        if (!drops) return;
        const x0 = X(0.82), x1 = X(2.6), y0 = 0.98, y1 = 1.98, z = Z(D) - 0.085;
        drops.seeds.forEach((s, i) => {
            s.y -= s.v * dt; if (s.y < 0) { s.y += 1; s.x = Math.random(); }
            const px = x0 + (x1 - x0) * s.x + (drops.snow ? Math.sin(s.p + s.y * 8) * 0.02 : 0), py = y0 + (y1 - y0) * s.y;
            if (drops.snow) { drops.pos[i * 3] = px; drops.pos[i * 3 + 1] = py; drops.pos[i * 3 + 2] = z; }
            else {
                drops.pos.set([px, py, z, px + 0.012, Math.max(y0, py - 0.07), z], i * 6);
            }
        });
        drops.geo.attributes.position.needsUpdate = true;
    }

    function applySky() {
        const phase = phaseNow();
        const kind = weather && weather.current ? WMO(weather.current.weather_code) : 'clear';
        const changedKind = kind !== sky.kind;
        sky = { phase, kind };
        drawSky();
        if (changedKind || !drops) setWeatherFX();
        const grey = ['cloudy', 'fog', 'rain', 'storm', 'snow'].includes(kind);
        const L = {   // 방 밝기
            day:   { hemi: 1.3, sun: 0.9, sunC: 0xfff5ea, amb: 0.25, lamp: 0 },
            dawn:  { hemi: 1.05, sun: 0.6, sunC: 0xffd9c7, amb: 0.22, lamp: 0.3 },
            dusk:  { hemi: 0.95, sun: 0.55, sunC: 0xffc6b0, amb: 0.2, lamp: 0.6 },
            night: { hemi: 0.62, sun: 0.1, sunC: 0x9fb2e6, amb: 0.16, lamp: 3.2 }
        }[phase];
        const lightsOn = phase === 'night' || phase === 'dusk' || (grey && phase === 'dawn');
        hemi.intensity = L.hemi * (grey ? 0.88 : 1);
        hemi.color.set(0xffffff);
        sun.intensity = L.sun * (grey ? 0.45 : 1) * (typeof curtainClosed === 'function' && db && curtainClosed() ? 0.25 : 1); sun.color.set(L.sunC);
        amb.intensity = L.amb;
        roomLamp.intensity = lightsOn ? Math.max(L.lamp, 1.6) : L.lamp;
        bedLamp.intensity = lightsOn ? 0.9 : 0;
        kitchenLamp.intensity = lightsOn ? 1.1 : 0;
        livingLamp.intensity = lightsOn ? (phase === 'night' ? 3.4 : 1.8) : 0;
        glowMat.emissiveIntensity = lightsOn ? 1.1 : 0.15;
        if (phase === 'night') hemi.color.set(0xffe9d6);     // 불 켜진 실내는 따뜻하게
        drawWeatherChip();
    }

    async function loadWeather() {
        try {
            const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + PLACE.lat + '&longitude=' + PLACE.lon +
                '&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max' +
                '&timezone=auto&forecast_days=7';
            const res = await fetch(url);
            if (!res.ok) throw new Error(res.status);
            weather = await res.json();
        } catch (e) { console.warn('날씨를 못 받았어요', e); }
        applySky();
    }

    function drawWeatherChip() {
        const el = document.getElementById('mh-weather');
        if (!el) return;
        if (!weather || !weather.current) { el.classList.remove('on'); return; }
        const k = WMO(weather.current.weather_code);
        el.innerHTML = KIND_IC[k] + ' <b>' + Math.round(weather.current.temperature_2m) + '°</b> <small>' + PLACE.name + '</small>';
        el.classList.add('on');
    }

    /* ---------------- 현재 위치 ---------------- */
    function shortPlace(j) {
        const strip = t => String(t || '').replace(/(특별자치시|특별자치도|특별시|광역시)$/, '').trim();
        const city = strip(j.city || j.principalSubdivision), loc = String(j.locality || '').trim();
        const name = [city, loc && loc !== j.city ? loc : ''].filter(Boolean).join(' ');
        return name || '현재 위치';
    }
    // 위치는 처음 한 번만 물음. 허용하면 기억해서 계속 사용, 거절하면 다시 묻지 않음(집 사용)
    // 기억 칸 mh-place = { p: 위치, t: 그 위치로 정한 때 } — 김민정(날씨 알림)과 같이 씀. 더 최근에 정한 쪽을 둘 다 따라감
    let placeT = 0;
    function getPosition(onDone, manual) {
        navigator.geolocation.getCurrentPosition(async pos => {
            const lat = +pos.coords.latitude.toFixed(3), lon = +pos.coords.longitude.toFixed(3);
            const moved = Math.abs(lat - PLACE.lat) > 0.01 || Math.abs(lon - PLACE.lon) > 0.01;
            if (!moved && !manual) { syncSionPlace(PLACE); if (onDone) onDone(true); return; }   // 그대로면 '정한 때'를 바꾸지 않음
            let name = '현재 위치';
            try {
                const r = await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=ko');
                if (r.ok) name = shortPlace(await r.json());
            } catch (e) {}
            const changed = moved || name !== PLACE.name;
            PLACE = { name, lat, lon }; placeT = Date.now();
            try { localStorage.setItem('mh-place', JSON.stringify({ p: PLACE, t: placeT })); } catch (e) {}
            if (changed) loadWeather();
            syncSionPlace(PLACE);
            if (onDone) onDone(true);
        }, () => { if (onDone) onDone(false); }, { enableHighAccuracy: false, timeout: 10000, maximumAge: manual ? 0 : 30 * 60000 });
    }
    // 하시온 날씨(아침 알림·비 알림)도 이 위치로: minjung/sion.json 의 place (동네 정도로 반올림)
    async function syncSionPlace(p) {
        if (!window.ghdb.hasToken() || !p || !p.lat) return;
        const r = v => Math.round(v * 10) / 10, next = { name: p.name || '', lat: r(p.lat), lon: r(p.lon), at: placeT };
        try {
            const cur = ((await repo.readJSON('minjung/sion.json', {})) || {}).place || {};
            if ((cur.at || 0) > placeT) return;                                   // 저쪽이 더 최근 → 올리지 않음 (locate에서 따라감)
            if (cur.lat === next.lat && cur.lon === next.lon && cur.name === next.name) return;
            await repo.commit('마이홈: 시온 날씨 위치', {}, { 'minjung/sion.json': { fallback: {}, mutate: c => { c.place = next; return c; } } });
        } catch (e) { console.warn('sion place', e); }
    }
    async function locate() {
        let asked = false;
        try {
            const c = JSON.parse(localStorage.getItem('mh-place') || 'null');
            if (c && c.p) { PLACE = c.p; placeT = c.t || 0; }            // 기억해 둔 위치
            asked = localStorage.getItem('mh-geo-asked') === '1';
        } catch (e) {}
        // 김민정(날씨 알림)이나 다른 기기에서 더 최근에 정한 위치가 있으면 그걸로
        try {
            const sp = ((await repo.readJSON('minjung/sion.json', {})) || {}).place;
            if (sp && sp.lat && sp.lon && (sp.at || 0) > placeT) {
                PLACE = { name: sp.name || '현재 위치', lat: sp.lat, lon: sp.lon }; placeT = sp.at;
                try { localStorage.setItem('mh-place', JSON.stringify({ p: PLACE, t: placeT })); } catch (e) {}
                loadWeather();
            }
        } catch (e) {}
        if (!navigator.geolocation) return;
        let state = 'prompt';
        try { if (navigator.permissions) state = (await navigator.permissions.query({ name: 'geolocation' })).state; } catch (e) {}
        if (state === 'granted') { getPosition(); return; }               // 이미 허용됨: 묻지 않고 조용히 갱신
        if (state === 'denied' || asked) return;                          // 거절했거나 이미 한 번 물었음
        try { localStorage.setItem('mh-geo-asked', '1'); } catch (e) {}
        getPosition();
    }

    applySky();
    locate();
    loadWeather();
    const skyTimer = setInterval(() => { if (!canvas.isConnected) { clearInterval(skyTimer); return; } applySky(); }, 5 * 60000);
    const wxTimer = setInterval(() => { if (!canvas.isConnected) { clearInterval(wxTimer); return; } loadWeather(); }, 30 * 60000);

    /* ---------------- 화면 크기 / 렌더 ---------------- */
    function fitStage() {
        // 아이폰 사파리 아래 막대까지 고려해서, 지금 실제로 보이는 높이에 맞춤
        const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
        const top = stage.getBoundingClientRect().top + window.scrollY;
        stage.style.height = Math.max(380, Math.round(vh - top - 6)) + 'px';
    }
    fitStage();
    window.addEventListener('resize', fitStage);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', fitStage);
    function resize() {
        if (!canvas.isConnected) { window.removeEventListener('resize', fitStage); return; }
        const w = stage.clientWidth, h = stage.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // 세로로 긴 폰 화면: 가로 시야를 30도로 유지해서 방이 옆으로 잘리지 않게
        const hFov = 30 * Math.PI / 180;
        camera.fov = w / h < 1 ? 2 * Math.atan(Math.tan(hFov / 2) / (w / h)) * 180 / Math.PI : 30;
        camera.updateProjectionMatrix();
    }
    const ro = new ResizeObserver(resize); ro.observe(stage); resize();

    const camDir = new THREE.Vector3();
    function updateWalls() {
        camDir.copy(camera.position).sub(controls.target).setY(0).normalize();
        walls.forEach(w => { w.visible = w.userData.normal.dot(camDir) < 0.25; });
        clickable.forEach(g => { if (g.userData.wall) g.visible = wallByName[g.userData.wall].visible; });
    }

    /* ---------------- 누르기 / 가리키기 ---------------- */
    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    let hovered = null, downAt = null;
    function pick(ev) {
        const r = canvas.getBoundingClientRect();
        ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ptr, camera);
        for (const h of ray.intersectObjects(clickable, true)) {
            let o = h.object;
            while (o && !o.userData.id) o = o.parent;
            if (o && o.visible) return o;
        }
        return null;
    }
    function setHover(g) {
        if (hovered === g) return;
        hovered = g;
        canvas.classList.toggle('is-hover', !!g);
        if (!g) { labelEl.classList.remove('on'); return; }
        if (g.userData.id === 'curtain') { labelEl.innerHTML = '커튼' + (curtainClosed() ? '<span class="n">닫힘</span>' : ''); labelEl.classList.add('on'); return; }
        if (g.userData.id === 'shop') { const left = (db.shopping || []).filter(x => !x.done).length; labelEl.innerHTML = '장바구니' + (left ? '<span class="n">' + left + '</span>' : ''); labelEl.classList.add('on'); return; }
        if (g.userData.id === 'notes') { labelEl.innerHTML = '메모' + ((db.notes || []).length ? '<span class="n">' + db.notes.length + '</span>' : ''); labelEl.classList.add('on'); return; }
        const o = OBJECTS[g.userData.id], done = isDone(g.userData.id, todayKey());
        labelEl.innerHTML = o.name + (done ? '<span class="n">✓</span>' : '');
        labelEl.classList.add('on');
    }
    canvas.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse') setHover(pick(ev)); });
    canvas.addEventListener('pointerleave', () => setHover(null));
    canvas.addEventListener('pointerdown', ev => { downAt = { x: ev.clientX, y: ev.clientY }; closeList(); });
    canvas.addEventListener('pointerup', ev => {
        if (!downAt) return;
        const moved = Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y);
        downAt = null;
        if (moved > 8) return;
        const g = pick(ev);
        if (!g) { setHover(null); return; }
        setHover(g);
        const hasDoors = g.userData.doors && g.userData.doors.length;
        if (!hasDoors && !g.userData.floor && g.userData.id !== 'curtain') g.userData.bounce = 1;
        setTimeout(() => openCard(g.userData.id), hasDoors ? 380 : 140);
    });

    const tmp = new THREE.Vector3();
    function placeLabel() {
        if (!hovered) return;
        tmp.set(hovered.position.x, hovered.position.y + hovered.userData.top + 0.12, hovered.position.z).project(camera);
        labelEl.style.left = ((tmp.x + 1) / 2 * stage.clientWidth) + 'px';
        labelEl.style.top = ((1 - tmp.y) / 2 * stage.clientHeight) + 'px';
    }

    /* ---------------- 휠 / 트랙패드 ----------------
       두 손가락 옆으로 밀기 → 돌리기, 위아래로 밀기·마우스 휠·오므리기 → 확대/축소 (페이지는 안 움직임) */
    stage.addEventListener('wheel', ev => {
        ev.preventDefault(); ev.stopPropagation();        // 기본 휠 줌 대신 아래 규칙으로
        camAnim = null;
        const off = camera.position.clone().sub(controls.target), sp = new THREE.Spherical().setFromVector3(off);
        const unit = ev.deltaMode === 1 ? 16 : 1, dx = ev.deltaX * unit, dy = ev.deltaY * unit;
        if (!ev.ctrlKey && Math.abs(dx) > Math.abs(dy)) sp.theta -= dx * 0.006;
        else sp.radius = Math.min(controls.maxDistance, Math.max(controls.minDistance, sp.radius * Math.exp(dy * (ev.ctrlKey ? 0.012 : 0.0018))));
        camera.position.setFromSpherical(sp).add(controls.target);
    }, { passive: false, capture: true });

    /* ---------------- 오른쪽 아래 막대: 목록 / 회전 / 확대 ---------------- */
    let camAnim = null;
    const sph = new THREE.Spherical();
    function startAnim(to) {
        sph.setFromVector3(camera.position.clone().sub(controls.target));
        let th1 = to.theta == null ? sph.theta : to.theta;
        while (th1 - sph.theta > Math.PI) th1 -= Math.PI * 2;       // 가까운 쪽으로 돌기
        while (th1 - sph.theta < -Math.PI) th1 += Math.PI * 2;
        const r1 = Math.min(controls.maxDistance, Math.max(controls.minDistance, to.radius == null ? sph.radius : to.radius));
        camAnim = { t: 0, th0: sph.theta, th1, r0: sph.radius, r1, ph0: sph.phi, ph1: to.phi == null ? sph.phi : to.phi,
            tg0: controls.target.clone(), tg1: to.target ? to.target.clone() : controls.target.clone() };
    }
    function moveCam(dTheta, zoom) {
        sph.setFromVector3(camera.position.clone().sub(controls.target));
        startAnim({ theta: sph.theta + dTheta, radius: sph.radius * zoom });
    }
    function stepCam(dt) {
        if (!camAnim) return;
        camAnim.t = Math.min(1, camAnim.t + dt * 1.8);
        const e = 1 - Math.pow(1 - camAnim.t, 3), L = (a, b) => a + (b - a) * e;
        controls.target.lerpVectors(camAnim.tg0, camAnim.tg1, e);
        sph.set(L(camAnim.r0, camAnim.r1), L(camAnim.ph0, camAnim.ph1), L(camAnim.th0, camAnim.th1));
        camera.position.setFromSpherical(sph).add(controls.target);
        if (camAnim.t >= 1) camAnim = null;
    }

    /* ---------------- 구역 버튼: 그 구역이 잘 보이는 쪽에서 다가가기 ---------------- */
    // x,z: 도면 좌표 / theta: 카메라 방향(벽 쪽 가구가 가려지지 않게) / r: 거리
    const ZONE_VIEW = {
        '전체': { x: 1.75, z: 2.7, y: 0.5, theta: 0.67, r: 12.2, phi: 0.92 },
        '현관': { x: 2.9, z: 0.8, y: 0.7, theta: -0.75, r: 6.4, phi: 0.95 },
        '주방': { x: 1.1, z: 0.5, y: 0.9, theta: 0.35, r: 6.4, phi: 0.95 },
        '거실': { x: 2.3, z: 3.5, y: 0.6, theta: -1.62, r: 6.2, phi: 1.0 },      // 침대 쪽에서 책상을 바라봄
        '침실': { x: 1.6, z: 4.2, y: 0.6, theta: 2.55, r: 7.4, phi: 0.92 },
        '욕실': { x: 3.0, z: 1.3, y: 0.9, theta: -1.35, r: 6.4, phi: 0.98 }
    };
    const zonesEl = document.getElementById('mh-zones');
    zonesEl.innerHTML = Object.keys(ZONE_VIEW).map(z => '<button data-zone="' + z + '"' + (z === '전체' ? ' class="on"' : '') + '>' + z + '</button>').join('');
    // 처음엔 '전체' 보기로 시작
    {
        const v = ZONE_VIEW['전체'];
        controls.target.set(X(v.x), v.y, Z(v.z));
        camera.position.setFromSpherical(new THREE.Spherical(v.r, v.phi, v.theta)).add(controls.target);
    }
    zonesEl.addEventListener('click', e => {
        const b = e.target.closest('[data-zone]'); if (!b) return;
        const v = ZONE_VIEW[b.dataset.zone];
        zonesEl.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
        startAnim({ target: new THREE.Vector3(X(v.x), v.y, Z(v.z)), theta: v.theta, radius: v.r, phi: v.phi });
    });
    const listEl = document.getElementById('mh-list');
    function closeList() { listEl.classList.remove('open'); document.querySelector('[data-cam=list]').classList.remove('on'); }
    function toggleList() {
        drawList();
        const open = !listEl.classList.contains('open');
        listEl.classList.toggle('open', open);
        document.querySelector('[data-cam=list]').classList.toggle('on', open);
        // 아래에서부터 차례로 좌르르
        const items = Array.from(listEl.children).reverse();
        items.forEach((s, i) => { s.style.transitionDelay = open ? (i * 25) + 'ms' : '0ms'; });
    }
    document.getElementById('mh-ctrl').addEventListener('click', e => {
        const b = e.target.closest('[data-cam]'); if (!b) return;
        const a = b.dataset.cam;
        if (a === 'list') { toggleList(); return; }
        ({ left: () => moveCam(Math.PI / 4, 1), right: () => moveCam(-Math.PI / 4, 1), out: () => moveCam(0, 1.18), in: () => moveCam(0, 0.85) })[a]();
    });
    listEl.addEventListener('click', e => { const s = e.target.closest('[data-id]'); if (s) { closeList(); openCard(s.dataset.id); } });
    document.getElementById('mh-weather').addEventListener('click', openWeek);

    const clock = new THREE.Clock();
    function tick() {
        if (!canvas.isConnected) { ro.disconnect(); renderer.dispose(); return; }   // 다른 메뉴로 가면 정지
        requestAnimationFrame(tick);
        const dt = Math.min(clock.getDelta(), 0.05);
        stepCam(dt);
        stepCurtain(dt);
        controls.update();
        // 이동은 방 안에서만
        const tg = controls.target, lim = 0.2;
        const cx = Math.max(-W / 2 - lim, Math.min(W / 2 + lim, tg.x)), cz = Math.max(-D / 2 - lim, Math.min(D / 2 + lim, tg.z));
        if (cx !== tg.x || cz !== tg.z) { const dx = cx - tg.x, dz = cz - tg.z; tg.x = cx; tg.z = cz; camera.position.x += dx; camera.position.z += dz; }
        tg.y = Math.max(0.2, Math.min(1.4, tg.y));
        updateWalls();
        // 현관문이 열려 있는 동안엔 문 안쪽 메모지를 숨김
        const ent = clickable.find(g => g.userData.id === 'entrance');
        if (notesGroup && ent && (ent.userData.openT || 0) > 0.03) notesGroup.visible = false;
        stepWeatherFX(dt);
        clickable.forEach(g => {
            if (g.userData.floor) {
                const want = g === hovered ? 0.16 : (card && card.id === g.userData.id) ? 0.12 : 0;
                g.userData.floor.opacity += (want - g.userData.floor.opacity) * Math.min(1, dt * 10);
                return;
            }
            const doors = g.userData.doors;
            if (doors && doors.length) {
                // 문 달린 가구: 커지지 않고 문이 열림 (가리킬 때, 그 가구 기록 카드가 열려 있을 때)
                const want = (card && card.id === g.userData.id) ? 1 : 0;      // 눌러야 열림
                g.userData.openT = (g.userData.openT || 0) + (want - (g.userData.openT || 0)) * Math.min(1, dt * 6);
                const e = g.userData.openT;
                doors.forEach(d => { d.pivot.rotation.y = d.A * e; });
                return;
            }
            const target = g === hovered ? 1.03 : 1;
            const s = g.scale.x + (target - g.scale.x) * Math.min(1, dt * 12);
            if (g.userData.bounce > 0) {
                g.userData.bounce = Math.max(0, g.userData.bounce - dt * 3.2);
                const b = g.userData.bounce;
                g.scale.set(s * (1 + Math.sin(b * Math.PI) * 0.05), s * (1 - Math.sin(b * Math.PI * 2) * 0.07), s * (1 + Math.sin(b * Math.PI) * 0.05));
            } else g.scale.setScalar(s);
        });
        placeLabel();
        renderer.render(scene, camera);
    }
    document.getElementById('mh-loading').remove();


    /* ==========================================================================
       기록 (해빗 트래커)
       ========================================================================== */
    const pad = n => String(n).padStart(2, '0');
    const keyOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const todayKey = () => keyOf(new Date());
    const rec = (id, k) => (db.log[id] || {})[k];
    const countOf = (id, k) => { const r = rec(id, k); return r ? ((r.items && r.items.length) || r.count || (r.done ? 1 : 0) || (r.meals ? Object.keys(r.meals).length : 0)) : 0; };
    const isDone = (id, k) => countOf(id, k) > 0;
    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const MONTH_EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
    const MON_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

    /* 저장 형식 (myhome/README.md 참고) — 나중에 리포트/통계에서 그대로 불러 쓰기 좋게
       { version: 1, updated_at, place, zones, objects: { id: {zone,name,act,emoji} },
         log: { id: { 'YYYY-MM-DD': { done: true, memo: '...', at: '기록한 시각' } } } } */
    function stamp() { const d = new Date(), o = -d.getTimezoneOffset(); return new Date(d.getTime() + o * 60000).toISOString().slice(0, 19) + (o >= 0 ? '+' : '-') + pad(Math.floor(Math.abs(o) / 60)) + ':' + pad(Math.abs(o) % 60); }
    // 기록 시각: 오늘이면 지금, 지난 날짜를 누르면 그 날의 가장 마지막 시각(23:59:59)
    function atFor(k) {
        if (!k || k >= todayKey()) return stamp();
        return k + 'T23:59:59' + stamp().slice(19);
    }
    function normalize(d) {
        d = d && typeof d === 'object' ? d : {};
        d.log = d.log || {};
        Object.keys(d.log).forEach(id => Object.keys(d.log[id]).forEach(k => {     // 예전 짧은 키(d/m) → done/memo
            const r = d.log[id][k];
            if ('d' in r) { if (r.d) r.done = true; delete r.d; }
            if ('m' in r) { if (r.m) r.memo = r.m; delete r.m; }
            if (r.done && !r.count) r.count = 1;
        }));
        d.version = 1;
        d.place = HOME.name;
        d.zones = ZONES;
        d.custom = d.custom && typeof d.custom === 'object' ? d.custom : {};     // 카드에서 고친 이름/행동/도장/종류
        applyCustom(d.custom);
        d.objects = JSON.parse(JSON.stringify(OBJECTS));
        d.notes = Array.isArray(d.notes) ? d.notes : [];     // 현관 메모: [{ id, title, date, body, at }]
        d.shopping = Array.isArray(d.shopping) ? d.shopping : [];   // 장바구니: [{ id, name, tag, done, at, done_at }]
        d.shop_tags = Array.isArray(d.shop_tags) && d.shop_tags.length ? d.shop_tags : SHOP_TAGS.slice();   // 장바구니 태그 (직접 추가 가능)
        d.shop_tags = d.shop_tags.map(t => t === '기타' ? 'etc.' : t);                                    // '기타' → 'etc.'
        d.shopping.forEach(x => { if (x.tag === '기타') x.tag = 'etc.'; });
        d.curtain = d.curtain && typeof d.curtain === 'object' ? d.curtain : { closed: false };        // 커튼: { closed, at }
        return d;
    }
    async function load() {
        try { db = normalize(await repo.readJSON(DATA, { log: {} })); } catch (e) { console.error(e); }
        drawList();
        if (card) drawCard();
    }
    // 다른 기기에서 바꾼 기록도 보이게: 이 화면으로 돌아오면 다시 불러옴
    const onVisible = () => {
        if (!canvas.isConnected) { document.removeEventListener('visibilitychange', onVisible); return; }
        if (document.visibilityState === 'visible' && !pending && !(document.activeElement && document.activeElement.classList.contains('mh-memo-text'))) load();
    };
    // 실시간: 저장소의 myhome.json 이 바뀌면 바로 (ghdb.live) · 없으면 예전처럼 돌아올 때만
    if (window.ghdb.live) window.ghdb.live.on(DATA, () => {
        if (!pending && !(document.activeElement && document.activeElement.classList.contains('mh-memo-text'))) load();
    }, canvas);
    else document.addEventListener('visibilitychange', onVisible);

    // 저장: 화면 먼저, GitHub은 뒤에서
    let pending = 0;
    function setPending(n) {
        pending = n;
        const el = document.getElementById('mh-saving');
        if (el) { el.textContent = pending ? '저장 중…' : ''; el.classList.toggle('on', !!pending); }
    }
    // extra: 같은 커밋으로 함께 고칠 다른 파일 { 경로: { mutate, fallback } } (예: 요리 → 김민정 식사)
    // 마이홈에 집안일·요리·식사를 기록하면 → 김민정 Status 대화창에 🐰 줄 + 시온이 옆에서 한마디 (알림도)
    const SION_TALK = 'minjung/letters.json';
    // 지우기: 마이홈에서 기록을 빼면 Status 대화의 그 🐰 줄 + 시온이 거기에 한 말(re)도 같이 지움 (ref 가 같은 것 중 마지막 하나 또는 전부)
    function statusRemove(ref, all, extra) {
        if (!ref) return extra;
        const same = r => r.src === 'myhome' && r.ref && Object.keys(ref).every(k => r.ref[k] === ref[k]);
        return Object.assign({}, extra || {}, { [SION_TALK]: { fallback: {}, mutate: cur => { cur = cur || {}; const st = cur.status = cur.status || {}, t = st.talk || [];
            const mine = t.filter(same), gone = new Set((all ? mine : mine.slice(-1)).map(r => r.id));
            if (gone.size) st.talk = t.filter(r => !gone.has(r.id) && !gone.has(r.re));
            return cur; } } });
    }
    function statusExtra(text, extra, ref) {
        if (!text) return extra;
        const at = new Date().toISOString(), row = Object.assign({ id: 'h' + Date.now().toString(36), from: 'me', kind: 'act', src: 'myhome', text, at }, ref ? { ref } : {});
        const memo = text.replace(/^\S+\s/, '');   // 이모지 뗀 글
        const cook = /^🍳/.test(text);
        const me = cook ? { acts: ['요리'], etc: '', memo, at, src: 'myhome' } : { acts: ['집안일'], etc: '', memo, at, src: 'myhome' };   // Status 민정 하는 중 바로 바뀜 (요리 → Status '요리' · 부엌)
        return Object.assign({}, extra || {}, { [SION_TALK]: { fallback: {}, mutate: cur => { cur = cur || {}; const st = cur.status = cur.status || {}; st.talk = (st.talk || []).concat([row]).slice(-3000); st.me = me; return cur; } } });
    }
    function runSion() {   // GitHub Actions letter.yml → status (시온이 반응 · 알림)
        repo.api('/actions/workflows/letter.yml/dispatches', { method: 'POST', body: { ref: 'main', inputs: { mode: 'status', date: '' } } }).catch(e => console.warn('sion', e));
    }
    function save(message, fn, extra, tell, ref, untell) {
        fn(db);
        if (!window.ghdb.hasToken()) { alert('저장하려면 오른쪽 위 자물쇠에 GitHub 토큰을 넣어 주세요.'); load().then(() => card && drawCard()); return; }
        setPending(pending + 1);
        const j = Object.assign({}, untell ? statusRemove(untell.ref, untell.all, extra) : statusExtra(tell, extra, ref)); j[DATA] = { mutate: cur => { cur = normalize(cur); fn(cur); cur.updated_at = stamp(); return cur; }, fallback: { log: {} } };
        repo.commit(message, {}, j).then(res => {
            if (tell) runSion();
            setPending(pending - 1);
            // 저장소가 기억해 둔 최신본과 같은 객체를 쓰면 다음 수정이 두 번 반영되므로 복사해서 씀
            if (!pending && res && res[DATA]) { db = normalize(JSON.parse(JSON.stringify(res[DATA]))); drawList(); redrawCardSafely(); }
        }, e => {
            setPending(pending - 1);
            alert('저장하지 못했어요.\n' + (e.message || e));
            load().then(() => card && drawCard());
        });
    }
    // 카드 안에서 입력 중(메모·시간 등)이면 다시 그리지 않고, 입력이 끝난 뒤에 그림
    let redrawLater = false;
    function redrawCardSafely() {
        if (!card) return;
        const cardBox = document.getElementById('mh-card');
        if (cardBox && cardBox.contains(document.activeElement) && document.activeElement !== document.body) { redrawLater = true; return; }
        drawCard();
    }
    document.getElementById('mh-card').addEventListener('focusout', () => {
        if (!redrawLater) return;
        setTimeout(() => {
            const cardBox = document.getElementById('mh-card');
            if (cardBox && cardBox.contains(document.activeElement)) return;      // 다른 칸으로 옮겨 간 경우는 계속 기다림
            redrawLater = false; if (card) drawCard();
        }, 50);
    });
    function setRec(id, k, patch) {
        db.log[id] = db.log[id] || {};
        const cur = Object.assign({}, db.log[id][k] || {}, patch);
        if (!cur.done && !cur.memo) delete db.log[id][k]; else db.log[id][k] = cur;
    }

    function drawList() {
        const tday = todayKey();
        document.getElementById('mh-list').innerHTML = ZONES.map(z =>
            '<em>' + z + '</em>' + Object.keys(OBJECTS).filter(id => OBJECTS[id].zone === z).map(id =>
                '<span data-id="' + id + '" class="' + (isDone(id, tday) ? 'done' : '') + '">' + OBJECTS[id].name + '</span>').join('') +
            (z === '현관' ? '<span data-id="notes">현관 메모' + ((db.notes || []).length ? ' · ' + db.notes.length : '') + '</span>' : '') +
            (z === '침실' ? '<span data-id="curtain">커튼' + (typeof curtainClosed === 'function' && curtainClosed() ? ' · 닫힘' : '') + '</span>' : '') +
            (z === '주방' ? '<span data-id="shop">장바구니' + ((db.shopping || []).filter(x => !x.done).length ? ' · ' + db.shopping.filter(x => !x.done).length : '') + '</span>' : '')
        ).join('');
        if (typeof buildNotes === 'function') buildNotes((db.notes || []).length);
    }

    /* ---------------- 카드 ---------------- */
    let card = null;   // { id, y, m, sel }
    const bg = document.getElementById('mh-card-bg'), cardEl = document.getElementById('mh-card');

    function openCard(id) {
        if (id === 'notes') { openNotes(); return; }
        if (id === 'shop') { openShop(); return; }
        if (id === 'curtain') { toggleCurtain(); return; }
        const now = new Date();
        card = { id, y: now.getFullYear(), m: now.getMonth(), sel: todayKey() };
        bg.style.display = 'flex';
        drawCard();
    }
    function closeCard() { bg.style.display = 'none'; card = null; drawList(); }
    bg.addEventListener('click', e => { if (e.target === bg) closeCard(); });
    document.getElementById('mh-x').addEventListener('click', () => closeCard());

    function streak(id) {
        let n = 0; const d = new Date();
        if (!isDone(id, keyOf(d))) d.setDate(d.getDate() - 1);   // 오늘 아직이면 어제부터 셈
        while (isDone(id, keyOf(d))) { n++; d.setDate(d.getDate() - 1); }
        return n;
    }

    function drawCard() {
        if (card.id === 'notes') { drawNotes(); return; }
        if (card.editing) { drawEdit(); return; }
        if (card.id === 'shop') { drawShop(); return; }
        const o = OBJECTS[card.id], y = card.y, m = card.m, t = todayKey();
        const first = new Date(y, m, 1).getDay(), last = new Date(y, m + 1, 0).getDate();
        let monthCount = 0;
        let cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(w => '<div class="mh-wd">' + w + '</div>').join('');
        for (let i = 0; i < first; i++) cells += '<div class="mh-day empty"></div>';
        for (let d = 1; d <= last; d++) {
            const k = y + '-' + pad(m + 1) + '-' + pad(d), r = rec(card.id, k) || {}, n = countOf(card.id, k);
            monthCount += n;
            const cls = ['mh-day', n ? 'done' : '', k === t ? 'is-today' : '', k > t ? 'future' : '', k === card.sel ? 'sel' : '', r.memo ? 'has-memo' : ''].join(' ');
            cells += '<div class="' + cls + '" data-k="' + k + '">' + (n ? o.emoji + (n > 1 ? '<i class="mh-n">' + n + '</i>' : '') : d) + '</div>';
        }
        const sel = card.sel, sr = rec(card.id, sel) || {}, sn = countOf(card.id, sel), sd = new Date(sel + 'T00:00:00');
        const canStamp = sel <= t;
        cardEl.innerHTML =
            '<div class="mh-head"><span class="mh-title"><b>' + esc(o.name) + '</b><span class="mh-act">' + o.emoji + ' ' + esc(o.act) + '</span></span>' +
            '<button class="mh-edit" aria-label="카드 고치기">' + PEN + '</button></div>' +
            '<div class="mh-sub"><span class="mh-nav" data-nav="-1">‹</span><span>' + y + '.' + pad(m + 1) + '</span><span class="mh-nav" data-nav="1">›</span></div>' +
            '<div class="mh-grid">' + cells + '</div>' +
            (o.kinds ? '<div class="mh-kinds">' + o.kinds.map(kd => '<span class="mh-kind' + ((sr.items || []).includes(kd) ? ' on' : '') + (canStamp ? '' : ' off') + '" data-kind="' + esc(kd) + '">' + esc(kd) + '</span>').join('') + '</div>' : '') +
            (card.id === 'cook' ? mealsHtml(sr, sd) :
            '<div class="mh-memo"><span class="mh-memo-date">' + (sd.getMonth() + 1) + '.' + sd.getDate() + '</span>' +
            '<textarea class="mh-memo-text" rows="1">' + esc(sr.memo || '') + '</textarea></div>') +
            '<div class="mh-foot"><span class="mh-stat">이번 달 ' + monthCount + '번 · 연속 ' + streak(card.id) + '일</span>' +
            (o.kinds ? '' :
            '<span class="mh-count' + (sn ? ' on' : '') + '">' +
                '<button class="mh-minus" aria-label="빼기"' + (canStamp && sn ? '' : ' disabled') + '><svg viewBox="0 0 24 24" width="13" height="13"><path d="M6 12h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>' +
                '<span class="mh-num">' + sn + '</span>' +
                '<button class="mh-plus" aria-label="더하기"' + (canStamp ? '' : ' disabled') + '><svg viewBox="0 0 24 24" width="13" height="13"><path d="M6 12h12M12 6v12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>' +
            '</span>') +
            '</div>';
        if (card.id === 'cook') { bindMeals(); return; }
        const ta = cardEl.querySelector('.mh-memo-text');
        const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
        fit(); ta.addEventListener('input', fit);
        ta.addEventListener('blur', () => saveMemo(ta.value));
        ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ta.blur(); } });
    }

    /* ---------------- 요리: 아침·점심·저녁·밤 메모 + 시간 ----------------
       log.cook[날짜].meals = { breakfast|lunch|dinner|night: { memo, time: 'HH:MM' } }  (나중에 '김민정' 식사와 연결) */
    const MEALS = [['breakfast', '아침'], ['lunch', '점심'], ['dinner', '저녁'], ['night', '밤']];
    function mealsHtml(sr, sd) {
        const meals = sr.meals || {};
        return '<div class="mh-meals"><div class="mh-meals-date">' + (sd.getMonth() + 1) + '.' + sd.getDate() + '</div>' +
            MEALS.map(([k, label]) => {
                const m = meals[k] || {};
                return '<div class="mh-meal" data-meal="' + k + '"><span class="mh-meal-label">' + label + '</span>' +
                    '<textarea class="mh-meal-text" rows="1">' + esc(m.memo || '') + '</textarea>' +
                    '<input class="mh-meal-time" type="time" value="' + esc(m.time || '') + '"' + (m.memo ? '' : ' disabled') + '></div>';
            }).join('') + '</div>';
    }
    function hhmm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
    // 요리 칸에 적은 식사는 김민정 > Condition > Meal 에도 들어감 (한쪽으로만: 요리 → 식사)
    const MINJUNG = 'minjung/minjung.json';
    function mealToMinjung(k, slot, m) {
        const mid = 'cd_cook_' + k + '_' + slot, j = {};
        j[MINJUNG] = { fallback: {}, mutate: cur => {
            cur = cur && typeof cur === 'object' ? cur : {};
            cur.condition = Array.isArray(cur.condition) ? cur.condition : [];
            const i = cur.condition.findIndex(x => x.id === mid);
            // 김민정에서 같은 끼니 식사를 이미 적었으면 따로 만들지 않음 (식사가 두 번 들어가지 않게 · 메모가 비어 있으면 채워 줌)
            const twin = i < 0 && cur.condition.find(x => x.type === 'meal' && x.date === k && x.slot === slot && x.from !== 'myhome-cook');
            if (twin) { if (m && m.memo && !twin.memo) { twin.memo = m.memo; twin.at = stamp(); cur.updated_at = stamp(); } return cur; }
            if (!m || !m.memo) { if (i >= 0) cur.condition.splice(i, 1); }
            else {
                const now = new Date();
                const it = { id: mid, date: k, time: m.time || (String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0')),
                    at: stamp(), type: 'meal', slot, memo: m.memo, from: 'myhome-cook' };
                if (i >= 0) cur.condition[i] = Object.assign({}, cur.condition[i], it); else cur.condition.push(it);
            }
            cur.updated_at = stamp();
            return cur;
        } };
        return j;
    }
    function saveMeal(slot, patch) {
        const id = 'cook', k = card.sel;
        const before = (((db.log[id] || {})[k] || {}).meals || {})[slot] || {};
        const after = Object.assign({}, before, patch);
        const mealName = (MEALS.find(m => m[0] === slot) || [, slot])[1];
        const tellMeal = k === todayKey() && patch.memo && patch.memo !== before.memo ? `🍳 ${mealName} ${patch.memo}` : '';
        save('myhome: 요리 ' + k + ' ' + mealName, d => {
            d.log[id] = d.log[id] || {};
            const r = Object.assign({}, d.log[id][k] || {});
            const meals = Object.assign({}, r.meals || {});
            const m = Object.assign({}, meals[slot] || {}, patch);
            if (!m.memo) delete meals[slot]; else meals[slot] = m;
            if (Object.keys(meals).length) r.meals = meals; else delete r.meals;
            r.at = atFor(k);
            if (!r.count && !r.memo && !r.meals) delete d.log[id][k]; else d.log[id][k] = r;
        }, mealToMinjung(k, slot, after), tellMeal, { o: 'cook', d: k, s: slot }, !patch.memo && before.memo ? { ref: { o: 'cook', d: k, s: slot }, all: true } : null);
    }
    function bindMeals() {
        cardEl.querySelectorAll('.mh-meal').forEach(row => {
            const slot = row.dataset.meal, ta = row.querySelector('.mh-meal-text'), tm = row.querySelector('.mh-meal-time');
            const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
            fit(); ta.addEventListener('input', fit);
            ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ta.blur(); } });
            ta.addEventListener('blur', () => {
                const cur = ((rec('cook', card.sel) || {}).meals || {})[slot] || {}, v = ta.value.trim();
                if (v === (cur.memo || '')) return;
                // 처음 쓸 때 시간은 지금 (고른 날이 오늘이 아니면 비워 둠)
                const time = cur.time || (card.sel === todayKey() ? hhmm(new Date()) : '');
                saveMeal(slot, { memo: v, time });
                drawCard();
            });
            // 시간 누르면 바로 시간 고르기 창 (컴퓨터에서도)
            tm.addEventListener('click', () => { try { tm.showPicker && tm.showPicker(); } catch (e) {} });
            let lastTime = tm.value;
            const saveTime = () => { if (tm.value && tm.value !== lastTime) { lastTime = tm.value; saveMeal(slot, { time: tm.value }); } };
            tm.addEventListener('change', saveTime);
            tm.addEventListener('blur', saveTime);
        });
    }

    function saveMemo(text) {
        if (!card) return;
        const id = card.id, k = card.sel, v = text.trim(), cur = (rec(id, k) || {}).memo || '';
        if (v === cur) return;
        save('myhome: ' + OBJECTS[id].name + ' ' + k + ' 메모', d => {
            d.log[id] = d.log[id] || {};
            const r = Object.assign({}, d.log[id][k] || {}); if (v) r.memo = v; else delete r.memo;
            r.at = atFor(k);
            if (!r.count && !r.done && !r.memo) delete d.log[id][k]; else d.log[id][k] = r;
        });
        drawCard();
    }
    /* ---------------- 카드 고치기: 이름 / 행동 / 도장 / 종류 ---------------- */
    function drawEdit() {
        const o = OBJECTS[card.id];
        cardEl.innerHTML =
            '<div class="mh-head"><span class="mh-title"><b>' + esc(o.name) + '</b></span></div>' +
            '<label class="mh-f"><span>이름</span><input class="mh-e-name" value="' + esc(o.name) + '"></label>' +
            '<label class="mh-f"><span>행동</span><input class="mh-e-act" value="' + esc(o.act) + '"></label>' +
            '<label class="mh-f"><span>도장</span><input class="mh-e-emoji" value="' + esc(o.emoji) + '"></label>' +
            '<div class="mh-picks">' + EMOJI_PICKS.map(e => '<span data-pick="' + e + '">' + e + '</span>').join('') + '</div>' +
            (o.kinds ? '<label class="mh-f"><span>종류</span><input class="mh-e-kinds" value="' + esc(o.kinds.join(', ')) + '"></label>' : '') +
            '<div class="mh-foot"><button class="mh-close mh-e-reset">처음대로</button>' +
            '<span><button class="mh-close mh-e-cancel">취소</button><button class="mh-stamp on mh-e-save">저장</button></span></div>';
    }
    function editClick(e) {
        const pick = e.target.closest('[data-pick]');
        if (pick) { cardEl.querySelector('.mh-e-emoji').value = pick.dataset.pick; return true; }
        if (e.target.closest('.mh-e-cancel')) { card.editing = false; drawCard(); return true; }
        const id = card.id;
        if (e.target.closest('.mh-e-reset')) {
            if (!confirm('이 카드를 처음 이름과 도장으로 되돌릴까요?')) return true;
            save('myhome: 카드 되돌리기 ' + DEFAULT_OBJECTS[id].name, d => { d.custom = d.custom || {}; delete d.custom[id]; });
            applyCustom(db.custom); card.editing = false; drawCard(); drawList(); return true;
        }
        if (e.target.closest('.mh-e-save')) {
            const v = c => (cardEl.querySelector(c) || {}).value;
            const patch = { name: (v('.mh-e-name') || '').trim(), act: (v('.mh-e-act') || '').trim(), emoji: (v('.mh-e-emoji') || '').trim() };
            if (OBJECTS[id].kinds) patch.kinds = (v('.mh-e-kinds') || '').split(',').map(x => x.trim()).filter(Boolean);
            Object.keys(patch).forEach(k => { if (!patch[k] || (Array.isArray(patch[k]) && !patch[k].length)) delete patch[k]; });
            // 기본값과 같은 건 빼고 저장
            Object.keys(patch).forEach(k => { if (JSON.stringify(patch[k]) === JSON.stringify(DEFAULT_OBJECTS[id][k])) delete patch[k]; });
            save('myhome: 카드 고치기 ' + (patch.name || OBJECTS[id].name), d => {
                d.custom = d.custom || {};
                if (Object.keys(patch).length) d.custom[id] = patch; else delete d.custom[id];
            });
            applyCustom(db.custom); card.editing = false; drawCard(); drawList(); return true;
        }
        return false;
    }

    // 빨래 종류 고르기 (하루에 여러 개)
    function toggleKind(k, kind) {
        const id = card.id, on = !((rec(id, k) || {}).items || []).includes(kind);
        const tellK = on && k === todayKey() ? `${OBJECTS[id].emoji} ${OBJECTS[id].act} (${kind})` : '';
        save('myhome: ' + OBJECTS[id].name + ' ' + k + ' ' + kind + (on ? '' : ' 취소'), d => {
            d.log[id] = d.log[id] || {};
            const r = Object.assign({}, d.log[id][k] || {});
            const items = (r.items || []).filter(x => x !== kind);
            if (on) items.push(kind);
            if (items.length) { r.items = items; r.done = true; r.count = items.length; } else { delete r.items; delete r.done; delete r.count; }
            r.at = atFor(k);
            if (!r.count && !r.memo) delete d.log[id][k]; else d.log[id][k] = r;
        }, null, tellK, { o: id, d: k, s: kind }, on ? null : { ref: { o: id, d: k, s: kind }, all: true });
        drawCard();
    }

    // 횟수 더하기/빼기 (하루에 여러 번 가능)
    function addCount(k, delta) {
        const id = card.id, next = Math.max(0, countOf(id, k) + delta);
        const tellC = delta > 0 && k === todayKey() ? `${OBJECTS[id].emoji} ${OBJECTS[id].act}${OBJECTS[id].name !== OBJECTS[id].act ? ' · ' + OBJECTS[id].name : ''}` : '';
        save('myhome: ' + OBJECTS[id].name + ' ' + k + ' ' + next + '번', d => {
            d.log[id] = d.log[id] || {};
            const r = Object.assign({}, d.log[id][k] || {});
            const cur = r.count || (r.done ? 1 : 0), n = Math.max(0, cur + delta);
            if (n) { r.count = n; r.done = true; } else { delete r.count; delete r.done; }
            r.at = atFor(k);
            if (!r.count && !r.memo) delete d.log[id][k]; else d.log[id][k] = r;
        }, null, tellC, { o: id, d: k }, delta < 0 ? { ref: { o: id, d: k }, all: false } : null);
        drawCard();
    }

    cardEl.addEventListener('click', e => {
        if (card && card.id === 'notes') { notesClick(e); return; }
        if (card && card.id === 'shop') { shopClick(e); return; }
        if (!card && e.target.closest('.mh-here')) {
            const btn = e.target.closest('.mh-here'); btn.textContent = '…';
            getPosition(ok => { if (ok) setTimeout(() => { if (!card && bg.style.display === 'flex') openWeek(); }, 1200); else btn.textContent = '위치 권한이 꺼져 있어요'; }, true);   // 직접 누름 = 지금 위치로 다시 정함
            return;
        }
        if (!card) { if (e.target.closest('.mh-close')) closeCard(); return; }
        const nav = e.target.closest('[data-nav]');
        if (nav) { const d = new Date(card.y, card.m + Number(nav.dataset.nav), 1); card.y = d.getFullYear(); card.m = d.getMonth(); drawCard(); return; }
        const day = e.target.closest('.mh-day[data-k]');
        if (day) {
            const k = day.dataset.k;
            if (k > todayKey()) return;
            // 고른 날을 한 번 더 누르면 한 번 더하기
            if (card.sel === k && !OBJECTS[card.id].kinds) addCount(k, 1); else { card.sel = k; drawCard(); }
            return;
        }
        if (e.target.closest('.mh-edit')) { card.editing = true; drawCard(); return; }
        if (card.editing) { editClick(e); return; }
        const kind = e.target.closest('[data-kind]');
        if (kind && card.sel <= todayKey()) { toggleKind(card.sel, kind.dataset.kind); return; }
        if (e.target.closest('.mh-plus')) { addCount(card.sel, 1); return; }
        if (e.target.closest('.mh-minus')) { addCount(card.sel, -1); return; }
        if (e.target.closest('.mh-close')) closeCard();
    });

    /* ---------------- 현관 메모 ---------------- */
    function openNotes() {
        card = { id: 'notes', edit: null };
        bg.style.display = 'flex';
        drawNotes();
    }
    function drawNotes() {
        const notes = (db.notes || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || '').localeCompare(a.at || ''));
        if (card.edit) {
            const n = card.edit === 'new' ? { title: '', date: todayKey(), body: '' } : (db.notes.find(x => x.id === card.edit) || {});
            cardEl.innerHTML =
                '<div class="mh-head"><span class="mh-title"><b>현관 메모</b></span></div>' +
                '<input class="mh-note-title" value="' + esc(n.title) + '">' +
                '<input class="mh-note-date" type="date" value="' + esc(n.date || todayKey()) + '">' +
                '<textarea class="mh-note-body">' + esc(n.body) + '</textarea>' +
                '<div class="mh-foot">' + (card.edit !== 'new' ? '<button class="mh-close mh-note-del">지우기</button>' : '<span></span>') +
                '<span><button class="mh-close mh-note-cancel">취소</button><button class="mh-stamp on mh-note-save">붙이기</button></span></div>';
            return;
        }
        cardEl.innerHTML =
            '<div class="mh-head"><span class="mh-title"><b>현관 메모</b><span class="mh-act">' + notes.length + '장</span></span></div>' +
            (notes.length ? notes.map(n =>
                '<div class="mh-note" data-note="' + esc(n.id) + '">' +
                    '<div class="mh-note-top"><b>' + esc(n.title || '제목 없음') + '</b><span>' + esc((n.date || '').replace(/-/g, '.')) + '</span></div>' +
                    (n.body ? '<div class="mh-note-text">' + esc(n.body) + '</div>' : '') +
                '</div>').join('') : '') +
            '<div class="mh-foot"><button class="mh-stamp mh-note-add">+ 메모 붙이기</button></div>';
    }
    function notesClick(e) {
        if (e.target.closest('.mh-note-add')) { card.edit = 'new'; drawNotes(); return; }
        const item = e.target.closest('[data-note]');
        if (item) { card.edit = item.dataset.note; drawNotes(); return; }
        if (e.target.closest('.mh-note-cancel')) { card.edit = null; drawNotes(); return; }
        if (e.target.closest('.mh-note-save')) {
            const title = cardEl.querySelector('.mh-note-title').value.trim(), date = cardEl.querySelector('.mh-note-date').value || todayKey();
            const body = cardEl.querySelector('.mh-note-body').value.trim();
            if (!title && !body) { alert('제목이나 본문을 적어 주세요.'); return; }
            const id = card.edit === 'new' ? 'n' + Date.now().toString(36) : card.edit;
            save('myhome: 현관 메모 ' + (card.edit === 'new' ? '붙이기' : '고치기') + ' ' + (title || date), d => {
                d.notes = d.notes || [];
                const rec = { id, title, date, body, at: stamp() };
                const i = d.notes.findIndex(x => x.id === id);
                if (i >= 0) d.notes[i] = rec; else d.notes.push(rec);
            });
            card.edit = null; drawNotes(); drawList(); return;
        }
        if (e.target.closest('.mh-note-del')) {
            if (!confirm('이 메모를 뗄까요?')) return;
            const id = card.edit;
            save('myhome: 현관 메모 지우기', d => { d.notes = (d.notes || []).filter(x => x.id !== id); });
            card.edit = null; drawNotes(); drawList(); return;
        }
        if (e.target.closest('.mh-close')) closeCard();
    }

    /* ---------------- 커튼 상태 ---------------- */
    // 닫은 뒤 해가 한 번 뜨면 저절로 열림
    function lastSunrise() {
        const now = new Date();
        let rise = weather && weather.daily && weather.daily.sunrise ? new Date(weather.daily.sunrise[0]) : null;
        if (!rise || isNaN(rise)) { rise = new Date(now); rise.setHours(7, 10, 0, 0); }       // 날씨를 못 받았으면 대략 7:10
        if (rise > now) rise = new Date(rise.getTime() - 86400000);
        return rise.getTime();
    }
    function curtainClosed() {
        const c = db.curtain || {};
        if (!c.closed) return false;
        const at = Date.parse(c.at || 0) || 0;
        return at >= lastSunrise();
    }
    function toggleCurtain() {
        const close = !curtainClosed();
        save('myhome: 커튼 ' + (close ? '닫기' : '열기'), d => { d.curtain = { closed: close, at: new Date().toISOString() }; });
        applySky();
    }

    /* ---------------- 장바구니 (장보기 목록) ---------------- */
    const SHOP_TAGS = ['장보기', '마트', '다이소', '쿠팡', 'etc.'];
    // Solar 아이콘 heart-bold (480 Design, CC BY 4.0)
    const HEART = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M2 9.1371C2 14 6.01943 16.5914 8.96173 18.9109C10 19.7294 11 20.5 12 20.5C13 20.5 14 19.7294 15.0383 18.9109C17.9806 16.5914 22 14 22 9.1371C22 4.27416 16.4998 0.825464 12 5.50063C7.50016 0.825464 2 4.27416 2 9.1371Z"/></svg>';
    const shopTags = () => (db.shop_tags && db.shop_tags.length ? db.shop_tags : SHOP_TAGS);
    function lsTag() { try { return localStorage.getItem('mh-shop-tag') || ''; } catch (e) { return ''; } }
    function setLsTag(t) { try { localStorage.setItem('mh-shop-tag', t); } catch (e) {} }
    function openShop() {
        card = { id: 'shop', showDone: false, tag: lsTag() };
        bg.style.display = 'flex';
        drawShop();
        setTimeout(() => { const i = cardEl.querySelector('.mh-shop-input'); if (i && window.matchMedia('(pointer: fine)').matches) i.focus(); }, 50);
    }
    function drawShop() {
        // 저장이 끝나 다시 그릴 때, 입력 중이던 글자와 커서는 그대로 둠
        const prev = cardEl.querySelector('.mh-shop-input');
        const typed = prev ? prev.value : '', hadFocus = prev && document.activeElement === prev;
        const list = db.shopping || [];
        const tags = shopTags();
        if (card.tag && !tags.includes(card.tag)) card.tag = '';
        const inTag = x => !card.tag || (x.tag || 'etc.') === card.tag;
        const todo = list.filter(x => !x.done && inTag(x)).sort((a, b) => (a.at || '').localeCompare(b.at || ''));
        const done = list.filter(x => x.done && inTag(x)).sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''));
        const leftOf = t => list.filter(x => !x.done && (!t || (x.tag || 'etc.') === t)).length;
        const tagSelect = x => '<select class="mh-shop-tag" data-act="tag">' + tags.map(t => '<option' + ((x.tag || 'etc.') === t ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select>';
        const row = x => '<div class="mh-shop-row' + (x.done ? ' done' : '') + '" data-item="' + esc(x.id) + '">' +
            '<span class="mh-shop-check" data-act="toggle"></span>' +
            '<span class="mh-shop-name" data-act="toggle">' + esc(x.name) + '</span>' +
            tagSelect(x) +
            '<span class="mh-shop-x" data-act="del">×</span></div>';
        cardEl.innerHTML =
            '<div class="mh-head"><span class="mh-title"><b>장바구니</b><span class="mh-act">' + (todo.length || '') + '</span></span></div>' +
            '<div class="mh-shop-tags">' +
                '<span class="mh-chip' + (card.tag ? '' : ' on') + '" data-tag="">전체<small>' + leftOf('') + '</small></span>' +
                tags.map(t => '<span class="mh-chip' + (card.tag === t ? ' on' : '') + '" data-tag="' + esc(t) + '">' + esc(t) + (leftOf(t) ? '<small>' + leftOf(t) + '</small>' : '') + '</span>').join('') +
                '<span class="mh-chip mh-chip-add" data-act="newtag">+</span>' +
            '</div>' +
            '<div class="mh-shop-add"><input class="mh-shop-input" enterkeyhint="done"><button class="mh-shop-plus" aria-label="추가">' + HEART + '</button></div>' +
            '<div class="mh-shop-sec">살 것</div>' +
            todo.map(row).join('') +
            (done.length ? '<div class="mh-shop-sec mh-shop-donehead" data-act="fold">산 것 ' + done.length + ' <span>' + (card.showDone ? '▾' : '▸') + '</span></div>' +
                (card.showDone ? done.map(row).join('') + '<button class="mh-close mh-shop-clear">산 것 비우기</button>' : '') : '') +
            '<div class="mh-foot">' + (card.tag && !SHOP_TAGS.includes(card.tag) ? '<button class="mh-close mh-shop-deltag">이 태그 지우기</button>' : '') + '</div>';
        const input = cardEl.querySelector('.mh-shop-input');
        input.value = typed;
        if (hadFocus) { input.focus(); input.setSelectionRange(typed.length, typed.length); }
        input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addShop(input.value); } });
    }
    function addShop(text) {
        const names = String(text || '').split(/[,\n]/).map(t => t.trim()).filter(Boolean);
        if (!names.length) return;
        const base = Date.now(), tag = card.tag || 'etc.';
        const inp = cardEl.querySelector('.mh-shop-input'); if (inp) inp.value = '';
        save('myhome: 장바구니 추가 ' + names.join(', '), d => {
            d.shopping = d.shopping || [];
            names.forEach((name, i) => d.shopping.push({ id: 's' + (base + i).toString(36), name, tag, done: false, at: stamp() }));
        });
        drawShop(); drawList();
        const i = cardEl.querySelector('.mh-shop-input'); if (i) i.focus();
    }
    cardEl.addEventListener('change', e => {
        const sel = e.target.closest('.mh-shop-tag'); if (!sel || !card || card.id !== 'shop') return;
        const id = sel.closest('[data-item]').dataset.item, t = sel.value;
        save('myhome: 장바구니 태그 바꾸기 → ' + t, d => { const x = (d.shopping || []).find(y => y.id === id); if (x) x.tag = t; });
        drawShop();
    });
    function shopClick(e) {
        if (e.target.closest('.mh-shop-plus')) { addShop(cardEl.querySelector('.mh-shop-input').value); return; }
        if (e.target.closest('.mh-shop-tag')) return;                     // 태그 바꾸기는 change에서
        const chip = e.target.closest('[data-tag]');
        if (chip) { card.tag = chip.dataset.tag; setLsTag(card.tag); drawShop(); return; }
        if (e.target.closest('[data-act=newtag]')) {
            const t = (prompt('새 태그 이름') || '').trim().replace(/\s+/g, ' ').slice(0, 12);
            if (!t) return;
            if (shopTags().includes(t)) { card.tag = t; drawShop(); return; }
            save('myhome: 장바구니 태그 추가 ' + t, d => { d.shop_tags = (d.shop_tags && d.shop_tags.length ? d.shop_tags : SHOP_TAGS.slice()); if (!d.shop_tags.includes(t)) d.shop_tags.push(t); });
            card.tag = t; setLsTag(t); drawShop(); return;
        }
        if (e.target.closest('.mh-shop-deltag')) {
            const t = card.tag;
            if (!confirm("'" + t + "' 태그를 지울까요? 이 태그의 항목은 'etc.'로 옮겨져요.")) return;
            save('myhome: 장바구니 태그 지우기 ' + t, d => {
                d.shop_tags = (d.shop_tags || SHOP_TAGS.slice()).filter(x => x !== t);
                (d.shopping || []).forEach(x => { if (x.tag === t) x.tag = 'etc.'; });
            });
            card.tag = ''; setLsTag(''); drawShop(); return;
        }
        if (e.target.closest('[data-act=fold]')) { card.showDone = !card.showDone; drawShop(); return; }
        if (e.target.closest('.mh-shop-clear')) {
            if (!confirm('산 것을 목록에서 모두 지울까요?')) return;
            save('myhome: 장바구니 산 것 비우기', d => { d.shopping = (d.shopping || []).filter(x => !x.done); });
            drawShop(); drawList(); return;
        }
        const row = e.target.closest('[data-item]'), act = e.target.closest('[data-act]');
        if (row && act) {
            const id = row.dataset.item, item = (db.shopping || []).find(x => x.id === id);
            if (!item) return;
            if (act.dataset.act === 'toggle') {
                const on = !item.done;
                save('myhome: 장바구니 ' + item.name + (on ? ' 삼' : ' 다시 살 것'), d => {
                    const x = (d.shopping || []).find(y => y.id === id); if (!x) return;
                    x.done = on; if (on) x.done_at = stamp(); else delete x.done_at;
                });
            } else if (act.dataset.act === 'del') {
                save('myhome: 장바구니 지우기 ' + item.name, d => { d.shopping = (d.shopping || []).filter(y => y.id !== id); });
            }
            drawShop(); drawList(); return;
        }
        if (e.target.closest('.mh-close')) closeCard();
    }

    /* ---------------- 일주일 날씨 ---------------- */
    function openWeek() {
        if (!weather || !weather.daily) return;
        const d = weather.daily, WK = ['일', '월', '화', '수', '목', '금', '토'];
        const nowK = WMO(weather.current.weather_code);
        let rows = '';
        d.time.forEach((day, i) => {
            const dt = new Date(day + 'T00:00:00'), k = WMO(d.weather_code[i]);
            const pr = d.precipitation_probability_max ? d.precipitation_probability_max[i] : null;
            rows += '<div class="mh-wk-row"><span class="mh-wk-day">' + (i === 0 ? '오늘' : WK[dt.getDay()]) +
                '<small>' + (dt.getMonth() + 1) + '.' + dt.getDate() + '</small></span>' +
                '<span class="mh-wk-ic">' + KIND_IC[k] + '</span>' +
                '<span class="mh-wk-txt">' + KIND_TXT[k] + (pr != null && pr >= 30 ? ' · ' + pr + '%' : '') + '</span>' +
                '<span class="mh-wk-t"><span class="lo">' + Math.round(d.temperature_2m_min[i]) + '°</span><span class="hi">' + Math.round(d.temperature_2m_max[i]) + '°</span></span></div>';
        });
        const rise = d.sunrise[0].slice(11, 16), set = d.sunset[0].slice(11, 16);
        card = null;
        cardEl.innerHTML =
            '<div class="mh-head"><span class="mh-title"><b>' + PLACE.name + '</b> · WEEK</span><span class="mh-today">해 ' + rise + ' – ' + set + '</span></div>' +
            '<div class="mh-wk-now"><b>' + Math.round(weather.current.temperature_2m) + '°</b>' + KIND_IC[nowK] + ' ' + KIND_TXT[nowK] + '</div>' +
            rows +
            '<div class="mh-foot"><span class="mh-stat">Open-Meteo</span><button class="mh-close mh-here">현재 위치로</button></div>';
        bg.style.display = 'flex';
    }

    tick();
    load();
}
