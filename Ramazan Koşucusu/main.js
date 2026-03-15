// GAME STATE & CONSTANTS
const CONSTANTS = {
    laneWidth: 4,
    gravity: 0.035,
    jumpForce: 0.70,
    baseSpeed: 0.6,
    maxSpeed: 2.4,
    speedIncrease: 0.0001, // Much slower gradual acceleration over minutes
    chunkLength: 50,
    cameraOffset: new THREE.Vector3(0, 10, 18), // Behind and slightly above
    slideDuration: 450 // ms
};

let gameState = {
    mode: 'iftar', // default
    isPlaying: false,
    isPaused: false,
    isCountingDown: false,
    isGameOver: false,
    speed: CONSTANTS.baseSpeed,
    score: 0,
    dates: 0,
    playTime: 0,
    runPhase: 0,
    lane: 0, // -1, 0, 1
    yVelocity: 0,
    isJumping: false,
    isSliding: false,
    slideEndTime: 0
};

// INITIALIZE THREE.JS
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050a14); // Very dark blue night
scene.fog = new THREE.Fog(0x050a14, 60, 250);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// LIGHTING SETUP
const ambientLight = new THREE.AmbientLight(0x202545, 1.0); // Night ambient
scene.add(ambientLight);

const moonLight = new THREE.DirectionalLight(0x405580, 1.2);
moonLight.position.set(-20, 50, -20);
moonLight.castShadow = true;
moonLight.shadow.camera.left = -30;
moonLight.shadow.camera.right = 30;
moonLight.shadow.camera.top = 30;
moonLight.shadow.camera.bottom = -30;
moonLight.shadow.camera.far = 100;
moonLight.shadow.mapSize.width = 512;
moonLight.shadow.mapSize.height = 512;
scene.add(moonLight);

// CHARACTER SYSTEM
function createHumanoid(type) {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xffcc99 });
    const clothesMat = new THREE.MeshLambertMaterial({ color: type === 'player' ? 0xd11111 : 0x7a1111 }); // Both wearing red now
    const pantsMat = new THREE.MeshLambertMaterial({ color: type === 'player' ? 0x2f3542 : 0x1e272e });

    // Body parts
    const headGeo = new THREE.SphereGeometry(0.5, 16, 16);
    const bodyGeo = new THREE.BoxGeometry(1.0, 1.4, 0.6);
    const limbGeo = new THREE.BoxGeometry(0.3, 1.2, 0.3);

    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 3.0;
    head.castShadow = true;
    group.add(head);

    const body = new THREE.Mesh(bodyGeo, clothesMat);
    body.position.y = 1.8;
    body.castShadow = true;
    group.add(body);

    const leftArm = new THREE.Group();
    const laMesh = new THREE.Mesh(limbGeo, skinMat);
    laMesh.position.y = -0.5;
    laMesh.castShadow = true;
    leftArm.add(laMesh);
    leftArm.position.set(-0.65, 2.4, 0);
    group.add(leftArm);

    const rightArm = new THREE.Group();
    const raMesh = new THREE.Mesh(limbGeo, skinMat);
    raMesh.position.y = -0.5;
    raMesh.castShadow = true;
    rightArm.add(raMesh);
    rightArm.position.set(0.65, 2.4, 0);
    group.add(rightArm);

    const leftLeg = new THREE.Group();
    const llMesh = new THREE.Mesh(limbGeo, pantsMat);
    llMesh.position.y = -0.6;
    llMesh.castShadow = true;
    leftLeg.add(llMesh);
    leftLeg.position.set(-0.3, 1.1, 0);
    group.add(leftLeg);

    const rightLeg = new THREE.Group();
    const rlMesh = new THREE.Mesh(limbGeo, pantsMat);
    rlMesh.position.y = -0.6;
    rlMesh.castShadow = true;
    rightLeg.add(rlMesh);
    rightLeg.position.set(0.3, 1.1, 0);
    group.add(rightLeg);

    // Accessories
    if (type === 'player') {
        const drumGeo = new THREE.CylinderGeometry(0.6, 0.6, 0.8, 16);
        drumGeo.rotateZ(Math.PI / 2);
        const drumMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b });
        const drum = new THREE.Mesh(drumGeo, drumMat);
        // Drum is attached to the body
        drum.position.set(0, 1.7, -0.6);
        drum.castShadow = true;
        group.add(drum);

        // Add fez to player kid
        const fezGeo = new THREE.CylinderGeometry(0.3, 0.4, 0.5, 16);
        const fezMat = new THREE.MeshStandardMaterial({ color: 0xba0000 });
        const fez = new THREE.Mesh(fezGeo, fezMat);
        fez.position.y = 3.6;
        fez.castShadow = true;
        group.add(fez);
    } else {
        const fezGeo = new THREE.CylinderGeometry(0.3, 0.4, 0.5, 16);
        const fezMat = new THREE.MeshStandardMaterial({ color: 0xba0000 });
        const fez = new THREE.Mesh(fezGeo, fezMat);
        fez.position.y = 3.6;
        fez.castShadow = true;
        group.add(fez);
    }

    return { group, leftArm, rightArm, leftLeg, rightLeg, type };
}

const playerObj = createHumanoid('player');
const playerGroup = playerObj.group;
scene.add(playerGroup);

let playerBox = new THREE.Box3();

// Initial Positions
playerGroup.position.set(0, 0, 0);

// SEAMLESS CAMERA START MENU FIX
camera.position.set(
    CONSTANTS.cameraOffset.x,
    CONSTANTS.cameraOffset.y,
    CONSTANTS.cameraOffset.z
);
camera.lookAt(playerGroup.position.x, 3, playerGroup.position.z - 10);

// WORLD GENERATION (Chunks)
let chunks = [];

function createCobblestoneTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Grout/mortar base (dark outline)
    ctx.fillStyle = '#0a0a0c';
    ctx.fillRect(0, 0, 512, 512);

    // Concrete paving brick settings
    const brickW = 60;
    const brickH = 30;
    const pad = 4;

    // Draw running bond interlocking concrete paving bricks
    for (let y = 0; y < 512; y += brickH + pad) {
        // Offset every other row by half a brick width
        let rowOffset = ((Math.floor(y / (brickH + pad))) % 2 === 0) ? -20 : -(brickW / 2) - 20;

        for (let x = rowOffset; x < 512; x += brickW + pad) {
            // Randomize concrete color slightly to look realistic, but very dark grey
            let shade = 30 + Math.random() * 20; // Dark concrete grays
            let blueTint = shade + 5; // Slight bluish hue common in dark asphalt/concrete
            ctx.fillStyle = `rgb(${shade}, ${shade}, ${blueTint})`;

            ctx.beginPath();
            if (ctx.roundRect) {
                // Concrete blocks have slightly beveled/rounded edges
                ctx.roundRect(x, y, brickW, brickH, 4);
            } else {
                ctx.fillRect(x, y, brickW, brickH);
            }
            ctx.fill();

            // Subtle lighting bevel highlighting
            ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.fillRect(x + 2, y + 2, brickW - 4, 3);

            // Soft shadow edge at the bottom of the brick
            ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
            ctx.fillRect(x + 2, y + brickH - 5, brickW - 4, 3);
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    // Tile texture to match the street proportions evenly
    tex.repeat.set(4, 15);
    return tex;
}

function createSidewalkTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Base dark gray stone
    ctx.fillStyle = '#131318';
    ctx.fillRect(0, 0, 256, 256);

    // Draw large clean square tiles for the sidewalk edge
    for (let y = 0; y < 256; y += 128) {
        for (let x = 0; x < 256; x += 128) {
            ctx.fillStyle = '#222228';
            ctx.fillRect(x + 4, y + 4, 120, 120);

            // Stone edge lighting (highlight)
            ctx.fillStyle = '#2e2e36';
            ctx.fillRect(x + 4, y + 4, 116, 4);
            ctx.fillRect(x + 4, y + 4, 4, 116);
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 15);
    return tex;
}

const streetMaterial = new THREE.MeshLambertMaterial({ map: createCobblestoneTexture() });
const sidewalkMaterial = new THREE.MeshLambertMaterial({ map: createSidewalkTexture() });

// CACHED ASSETS FOR OPTIMIZATION
const cachedGeo = {
    buildingBase: new THREE.BoxGeometry(8, 1, 8),
    roof: new THREE.ConeGeometry(6, 4, 4), // Pyramid roof
    window: new THREE.BoxGeometry(1.5, 2, 0.2),
    lantern: new THREE.SphereGeometry(0.5, 8, 8),
    lanternCap: new THREE.CylinderGeometry(0.3, 0.4, 0.2, 8),
    mahya: new THREE.BoxGeometry(0.8, 0.8, 0.1),
    low: new THREE.BoxGeometry(2.0, 1.8, 2.0), // Wooden crate
    high: new THREE.BoxGeometry(4.2, 0.2, 0.2), // Rope / wood beam
    post: new THREE.CylinderGeometry(0.15, 0.15, 3.5, 8), // Support posts for high
    coin: new THREE.CylinderGeometry(0.5, 0.5, 0.1, 10),
    date: new THREE.SphereGeometry(0.4, 8, 8) // slightly more detailed sphere for scaling
};
cachedGeo.coin.rotateX(Math.PI / 2);
cachedGeo.roof.rotateY(Math.PI / 4); // Align the square base 
cachedGeo.date.scale(0.7, 1.3, 0.7); // Stretch to look like a Mecca date (oval/oblong shape)

const cachedMat = {
    wallObj: new THREE.MeshLambertMaterial({ color: 0xd4c4a8 }), // Warmer historic plaster
    woodObj: new THREE.MeshLambertMaterial({ color: 0x4a3320 }), // Dark wood details
    windowObj: new THREE.MeshLambertMaterial({ color: 0x0a1a2a, emissive: 0x05101a }), // Dark night windows
    roofObj: new THREE.MeshLambertMaterial({ color: 0x7a3020 }), // Clay tile
    lantern: new THREE.MeshBasicMaterial({ color: 0xffaa00 }),
    mahya: new THREE.MeshBasicMaterial({ color: 0xffd166 }),
    low: new THREE.MeshLambertMaterial({ color: 0x8b5a2b }),
    high: new THREE.MeshLambertMaterial({ color: 0xef476f }),
    coin: new THREE.MeshLambertMaterial({ color: 0xffd166 }),
    date: new THREE.MeshLambertMaterial({ color: 0x3d1c04 }) // Dark rich brown like a real date
};

let activeObstacles = [];
let activeCollectibles = [];
let chunkOffsetZ = 0;

function createChunk(offsetZ, isStartingArea = false) {
    const chunkGroup = new THREE.Group();

    // Street
    const streetGeo = new THREE.PlaneGeometry(16, CONSTANTS.chunkLength);
    const streetMesh = new THREE.Mesh(streetGeo, streetMaterial);
    streetMesh.rotation.x = -Math.PI / 2;
    streetMesh.receiveShadow = true;
    chunkGroup.add(streetMesh);

    // Left Sidewalk
    const leftSidewalkMesh = new THREE.Mesh(streetGeo, sidewalkMaterial);
    leftSidewalkMesh.rotation.x = -Math.PI / 2;
    leftSidewalkMesh.position.x = -16;
    leftSidewalkMesh.receiveShadow = true;
    chunkGroup.add(leftSidewalkMesh);

    // Right Sidewalk
    const rightSidewalkMesh = new THREE.Mesh(streetGeo, sidewalkMaterial);
    rightSidewalkMesh.rotation.x = -Math.PI / 2;
    rightSidewalkMesh.position.x = 16;
    rightSidewalkMesh.receiveShadow = true;
    chunkGroup.add(rightSidewalkMesh);

    // Buildings with Lanterns
    for (let i = 0; i < CONSTANTS.chunkLength / 10; i++) {
        const zPos = (i * 10) - (CONSTANTS.chunkLength / 2);

        // Left building
        createBuilding(chunkGroup, -12, zPos);
        // Right building
        createBuilding(chunkGroup, 12, zPos);
    }

    // Mahya (Glowing string lights far above)
    if (Math.random() > 0.7) {
        createMahya(chunkGroup, offsetZ);
    }

    chunkGroup.position.z = offsetZ;
    scene.add(chunkGroup);

    // Spawn objects on this chunk
    spawnEntitiesInChunk(offsetZ, isStartingArea);

    return { group: chunkGroup, z: offsetZ };
}

function createBuilding(group, x, z) {
    const height = 12 + Math.random() * 8;
    const bMesh = new THREE.Mesh(cachedGeo.buildingBase, cachedMat.wallObj);
    bMesh.scale.y = height;
    bMesh.position.set(x, height / 2, z);
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    group.add(bMesh);

    // Roof
    const roofMesh = new THREE.Mesh(cachedGeo.roof, cachedMat.roofObj);
    roofMesh.position.set(x, height + 2, z);
    roofMesh.castShadow = true;
    group.add(roofMesh);

    // Windows
    for (let w = 4; w < height - 2; w += 4) {
        if (Math.random() > 0.2) {
            const winMesh = new THREE.Mesh(cachedGeo.window, cachedMat.windowObj);
            const wx = x > 0 ? x - 3.9 : x + 3.9;
            winMesh.position.set(wx, w, z);
            group.add(winMesh);
        }
    }

    // Lantern
    if (Math.random() > 0.3) {
        const lanternG = new THREE.Group();
        const lSphere = new THREE.Mesh(cachedGeo.lantern, cachedMat.lantern);
        const lCap = new THREE.Mesh(cachedGeo.lanternCap, cachedMat.woodObj);
        lCap.position.y = 0.5;
        lanternG.add(lSphere);
        lanternG.add(lCap);

        const lx = x > 0 ? x - 4.2 : x + 4.2;
        lanternG.position.set(lx, 6 + Math.random() * 3, z);
        group.add(lanternG);
    }
}

function createMahya(group, offsetZ) {
    const zPos = (Math.random() - 0.5) * CONSTANTS.chunkLength;
    // Simple boxes to simulate glowing text string
    for (let i = -6; i <= 6; i += 1.2) {
        const b = new THREE.Mesh(cachedGeo.mahya, cachedMat.mahya);
        b.position.set(i, 18, zPos);
        group.add(b);
    }
}

function spawnEntitiesInChunk(chunkZ, isStartingArea) {
    // Distribute spawns over chunk
    for (let i = 0; i < 3; i++) {
        let spawnZ = chunkZ - (CONSTANTS.chunkLength / 2) + (i * 15) + 5;
        let laneIdx = Math.floor(Math.random() * 3) - 1; // -1, 0, 1
        let spawnX = laneIdx * CONSTANTS.laneWidth;
        let rand = Math.random();

        if (isStartingArea) {
            // First ~2 seconds are completely safe: No obstacles, No Hurma!
            continue;
        } else {
            if (rand < 0.3) {
                // Low Obstacle (Pita Cart, cat, stall)
                createObstacle(spawnX, spawnZ, 'low');
            } else if (rand < 0.5) {
                // High Obstacle (Laundry string, awning)
                createObstacle(spawnX, spawnZ, 'high');
            } else if (rand < 0.80) {
                // Collectible line (Increased spawn chance up to 30%)
                createCollectibleLine(spawnX, spawnZ);
            }
            // If rand is 0.80 to 1.0, nothing spawns in this grid slot (Empty space)
        }
    }
}

function createObstacle(x, z, type) {
    const obs = new THREE.Group();

    if (type === 'low') {
        let mesh = new THREE.Mesh(cachedGeo.low, cachedMat.woodObj);
        mesh.position.y = 0.9;
        mesh.castShadow = true;
        obs.add(mesh);
    } else {
        // High obstacle: Floating rope / wood beam between two side posts
        let beam = new THREE.Mesh(cachedGeo.high, cachedMat.woodObj);
        beam.position.y = 3.5;
        beam.castShadow = true;
        obs.add(beam);

        let post1 = new THREE.Mesh(cachedGeo.post, cachedMat.woodObj);
        post1.position.set(-2, 1.75, 0);
        post1.castShadow = true;
        obs.add(post1);

        let post2 = new THREE.Mesh(cachedGeo.post, cachedMat.woodObj);
        post2.position.set(2, 1.75, 0);
        post2.castShadow = true;
        obs.add(post2);
    }

    obs.position.set(x, 0, z);
    scene.add(obs);

    // Create accurate collision box (For high, only top part causes collision so sliding works)
    const boundingBox = new THREE.Box3();
    if (type === 'low') {
        boundingBox.setFromObject(obs);
    } else {
        // For HIGH obstacle, we shrink the Y-axis so player slicing under won't hit the post's roots
        boundingBox.setFromObject(obs);
        boundingBox.min.y = 2.8;
    }

    activeObstacles.push({ group: obs, box: boundingBox, type: type });
}

function createCollectibleLine(x, z) {
    const itemType = 'date'; // Only spawn Hurma now!

    for (let i = 0; i < 3; i++) {
        let zPos = z - (i * 2);

        let mesh = new THREE.Mesh(cachedGeo.date, cachedMat.date);

        mesh.position.set(x, 1.5, zPos);
        scene.add(mesh);

        const boundingBox = new THREE.Box3().setFromObject(mesh);

        activeCollectibles.push({
            mesh: mesh,
            box: boundingBox,
            type: itemType,
            id: Math.random()
        });
    }
}

// Ensure initial chunks
for (let i = 0; i < 8; i++) {
    // First 2 chunks give exactly 2+ seconds runtime clearance empty path!
    chunks.push(createChunk(-i * CONSTANTS.chunkLength, i < 2));
    chunkOffsetZ = -i * CONSTANTS.chunkLength;
}

// INPUT HANDLING
window.addEventListener('keydown', (e) => {
    // ESC - Toggle Pause
    if (e.key === 'Escape' || e.key === 'Esc') {
        if (gameState.isPlaying && !gameState.isGameOver && !gameState.isCountingDown) {
            togglePause();
        }
        return;
    }

    if (!gameState.isPlaying || gameState.isPaused || gameState.isCountingDown) return;

    switch (e.key.toLowerCase()) {
        case 'a':
        case 'arrowleft':
            if (gameState.lane > -1) gameState.lane--;
            break;
        case 'd':
        case 'arrowright':
            if (gameState.lane < 1) gameState.lane++;
            break;
        case 'w':
        case 'arrowup':
        case ' ': // Jump with space too
            jump();
            break;
        case 's':
        case 'arrowdown':
            slide();
            break;
    }
});

// touch controls
let touchStartX = 0;
let touchStartY = 0;
window.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
});

window.addEventListener('touchend', (e) => {
    if (!gameState.isPlaying) return;

    let touchEndX = e.changedTouches[0].screenX;
    let touchEndY = e.changedTouches[0].screenY;

    let xDiff = touchEndX - touchStartX;
    let yDiff = touchEndY - touchStartY;

    if (Math.abs(xDiff) > Math.abs(yDiff)) {
        // Horizontal swipe
        if (xDiff > 30 && gameState.lane < 1) gameState.lane++;
        else if (xDiff < -30 && gameState.lane > -1) gameState.lane--;
    } else {
        // Vertical swipe
        if (yDiff < -30) jump();
        else if (yDiff > 30) slide();
    }
});

function jump() {
    if (!gameState.isJumping && !gameState.isSliding) {
        gameState.isJumping = true;
        gameState.yVelocity = CONSTANTS.jumpForce;
    }
}

function slide() {
    if (!gameState.isJumping && !gameState.isSliding) {
        gameState.isSliding = true;
        // scale down group
        playerGroup.scale.y = 0.4;

        setTimeout(() => {
            if (gameState.isSliding) {
                endSlide();
            }
        }, CONSTANTS.slideDuration);
    } else if (gameState.isJumping) {
        // Fast fall if swiped down while jumping
        gameState.yVelocity -= 1.0;
    }
}

function endSlide() {
    gameState.isSliding = false;
    playerGroup.scale.y = 1.0;
}

// UI & AUDIO
const uiContainer = document.getElementById('ui-container');
const scoreDisplay = document.getElementById('score-display');
const startScreen = document.getElementById('start-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const pauseScreen = document.getElementById('pause-screen');
const finalScore = document.getElementById('final-score');

// Local Audio Setup
const bgMusic = document.getElementById('bg-music');
const volumeSlider = document.getElementById('volume-slider');
const pauseVolumeSlider = document.getElementById('pause-volume-slider');

// Set initial volume based on the slider value matches (50)
bgMusic.volume = volumeSlider.value / 100;

// Update volume dynamically when user changes it in the menu
volumeSlider.addEventListener('input', (e) => {
    bgMusic.volume = e.target.value / 100;
    pauseVolumeSlider.value = e.target.value; // Sync sliders
});
pauseVolumeSlider.addEventListener('input', (e) => {
    bgMusic.volume = e.target.value / 100;
    volumeSlider.value = e.target.value; // Sync sliders
});

document.getElementById('btn-sahur').addEventListener('click', () => startGame('sahur'));
document.getElementById('btn-iftar').addEventListener('click', () => startGame('iftar'));
document.getElementById('restart-btn').addEventListener('click', resetGame);
document.getElementById('home-btn-go').addEventListener('click', goHome);
document.getElementById('home-btn-pause').addEventListener('click', goHome);
document.getElementById('resume-btn').addEventListener('click', togglePause);

function goHome() {
    gameOverScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    startScreen.classList.remove('hidden');

    // Cleanup old obstacles & chunks
    activeObstacles.forEach(o => scene.remove(o.group));
    activeCollectibles.forEach(c => scene.remove(c.mesh));
    chunks.forEach(c => scene.remove(c.group));

    activeObstacles = [];
    activeCollectibles = [];
    chunks = [];

    // Clean states
    gameState.isPlaying = false;
    gameState.isGameOver = false;
    gameState.isPaused = false;
    gameState.isCountingDown = false;

    // Render an empty safe area for visual
    chunkOffsetZ = 0;
    for (let i = 0; i < 5; i++) {
        chunks.push(createChunk(-i * CONSTANTS.chunkLength, true));
        chunkOffsetZ = -i * CONSTANTS.chunkLength;
    }
}

function togglePause() {
    if (!gameState.isPaused) {
        // Pausing the game
        gameState.isPaused = true;
        pauseScreen.classList.remove('hidden');
        bgMusic.pause();
    } else {
        // Resuming the game => Initiate countdown
        pauseScreen.classList.add('hidden');
        startResumeCountdown();
    }
}

function startResumeCountdown() {
    gameState.isCountingDown = true;
    const countdownScreen = document.getElementById('countdown-screen');
    const countdownText = document.getElementById('countdown-text');

    countdownScreen.classList.remove('hidden');
    let count = 3;
    countdownText.innerText = count;

    const countInterval = setInterval(() => {
        count--;
        if (count > 0) {
            countdownText.innerText = count;
        } else if (count === 0) {
            countdownText.innerText = "Koş!";
        } else {
            clearInterval(countInterval);
            countdownScreen.classList.add('hidden');
            gameState.isCountingDown = false;
            gameState.isPaused = false;
            clock.getDelta(); // Reset clock delta so game doesn't jump forward visually
            bgMusic.play().catch(e => console.log('Audio error:', e));
        }
    }, 1000);
}

function applyModeLighting(mode) {
    if (mode === 'sahur') {
        // Gündüz (Aydınlık) Modu
        scene.background.setHex(0x87CEEB); // Light Sky blue
        scene.fog.color.setHex(0x87CEEB);
        ambientLight.color.setHex(0xffffff);
        ambientLight.intensity = 0.85;
        moonLight.color.setHex(0xfff0dd); // Warm sun
        moonLight.intensity = 1.3;

        // Söndürülmüş Pencereler ve Fenerler
        cachedMat.windowObj.color.setHex(0x5a7994);
        cachedMat.windowObj.emissive.setHex(0x000000);
        cachedMat.lantern.color.setHex(0xbababa);
        cachedMat.mahya.color.setHex(0xaaaaaa);
    } else {
        // İftar (Gece) Modu
        scene.background.setHex(0x050a14); // Dark Night
        scene.fog.color.setHex(0x050a14);
        ambientLight.color.setHex(0x202545);
        ambientLight.intensity = 1.0;
        moonLight.color.setHex(0x405580);
        moonLight.intensity = 1.2;

        // Yanan Pencereler ve Fenerler
        cachedMat.windowObj.color.setHex(0x0a1a2a);
        cachedMat.windowObj.emissive.setHex(0x05101a);
        cachedMat.lantern.color.setHex(0xffaa00);
        cachedMat.mahya.color.setHex(0xffd166);
    }
}

function startGame(selectedMode) {
    gameState.mode = selectedMode;
    applyModeLighting(selectedMode);

    // Set selected music and collision sound
    const selectedMusic = document.getElementById('music-select').value;
    bgMusic.src = selectedMusic;
    
    const dieSound = document.getElementById('ah-sound');
    if (selectedMusic === 'Manifest Manifest.mp3') {
        dieSound.src = 'Manifest-auv.mp3';
    } else {
        // Default collision sound
        dieSound.src = 'ah.mp3';
    }

    startScreen.classList.add('hidden');

    // resetGame handles everything: positions, chunks, score, and music
    resetGame();
}

function resetGame() {
    // Reset global state
    gameState.isPlaying = true;
    gameState.isGameOver = false;

    // Restart bg music smoothly
    const selectedMusic = document.getElementById('music-select').value;
    if (selectedMusic === 'Oğuzhan Koç Ayy.mp3') {
        bgMusic.currentTime = 1.0;
    } else {
        bgMusic.currentTime = 0;
    }
    bgMusic.play().catch((err) => console.log('Music start blocked by browser:', err));

    gameState.speed = CONSTANTS.baseSpeed;
    gameState.score = 0;
    gameState.dates = 0;
    gameState.playTime = 0;
    gameState.runPhase = 0;
    gameState.lane = 0;

    playerGroup.position.set(0, 0, 0);

    camera.position.set(
        CONSTANTS.cameraOffset.x,
        CONSTANTS.cameraOffset.y,
        CONSTANTS.cameraOffset.z
    );
    camera.lookAt(playerGroup.position.x, 3, playerGroup.position.z - 10);

    if (gameState.isSliding) endSlide();

    gameOverScreen.classList.add('hidden');

    // Cleanup old obstacles, collectibles, and chunks to fix 'void' restart bug!
    activeObstacles.forEach(o => scene.remove(o.group));
    activeCollectibles.forEach(c => scene.remove(c.mesh));
    chunks.forEach(c => scene.remove(c.group));

    activeObstacles = [];
    activeCollectibles = [];
    chunks = [];

    // Refresh chunks directly at the immediate starting area
    for (let i = 0; i < 8; i++) {
        // First 2 chunks empty = ~3 seconds of running clear
        chunks.push(createChunk(-i * CONSTANTS.chunkLength, i < 2));
        chunkOffsetZ = -i * CONSTANTS.chunkLength;
    }

    updateScoreUI();
}

let lastScoreText = "";

function updateScoreUI() {
    const newText = `Skor: ${Math.floor(gameState.score)}<br>Süre: ${Math.floor(gameState.playTime)}s &nbsp;|&nbsp; Hurmalar: ${gameState.dates}`;
    if (lastScoreText !== newText) {
        scoreDisplay.innerHTML = newText;
        lastScoreText = newText;
    }
}

function gameOver() {
    gameState.isPlaying = false;
    gameState.isGameOver = true;

    // Stop background music
    bgMusic.pause();

    // Play "Ah!" sound dynamically without leaking memory
    let dieSound = document.getElementById('ah-sound');
    if (dieSound) {
        dieSound.volume = volumeSlider.value / 100;
        dieSound.currentTime = 0;
        dieSound.play().catch(e => console.log('Audio error:', e));
    }

    finalScore.innerHTML = `Final Skor: ${Math.floor(gameState.score)}`;

    // Wait for 1 second of frozen screen before showing the UI
    setTimeout(() => {
        gameOverScreen.classList.remove('hidden');
    }, 1000);
}

// MAIN GAME LOOP
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    if (gameState.isPlaying && !gameState.isGameOver && !gameState.isPaused) {
        let maxStep = clock.getDelta(); // keep it smooth
        if (maxStep > 0.1) maxStep = 0.1;

        // Frame-Rate Independence: Ensure the game runs the same on 60hz, 144hz, and 240hz screens!
        let dtMultiplier = maxStep * 60;

        // Add delta to active play time tracking
        gameState.playTime += maxStep;

        // Smooth walk cycle accumulator (Prevents jitter that happens when multiplying Date.now() by changing speeds)
        // 12 is the base animation speed multiplier. Modulate it slightly by game speed if desired.
        gameState.runPhase += maxStep * 10 * (gameState.speed / CONSTANTS.baseSpeed);

        // 0. Animate Characters Walking
        let swing = Math.sin(gameState.runPhase) * 0.8; // 0.8 reduces the swinging arc span to look more natural
        
        playerObj.leftLeg.rotation.x = swing;
        playerObj.rightLeg.rotation.x = -swing;

        // Raised to shoulder height (+Math.PI/2.2 points them FORWARD) and swinging opposite to legs!
        playerObj.leftArm.rotation.x = Math.PI / 2.2 - swing;
        playerObj.rightArm.rotation.x = Math.PI / 2.2 + swing;
        // Keep slightly away from the body
        playerObj.leftArm.rotation.z = 0.3;
        playerObj.rightArm.rotation.z = -0.3;

        // Increase speed gradually
        if (gameState.speed < CONSTANTS.maxSpeed) {
            gameState.speed += CONSTANTS.speedIncrease * dtMultiplier;
        }

        // Increase score based on distance
        gameState.score += gameState.speed * 0.06 * dtMultiplier;
        updateScoreUI();

        // 1. Update Player Movement (Z and X axes)
        playerGroup.position.z -= gameState.speed * dtMultiplier;

        let targetX = gameState.lane * CONSTANTS.laneWidth;
        // Smooth frame-independent lane change
        playerGroup.position.x += (targetX - playerGroup.position.x) * (0.15 * dtMultiplier);

        // 2. Update Player Jumping (Y axis)
        if (gameState.isJumping) {
            playerGroup.position.y += gameState.yVelocity * dtMultiplier;
            gameState.yVelocity -= CONSTANTS.gravity * dtMultiplier;

            if (playerGroup.position.y <= 0) {
                playerGroup.position.y = 0;
                gameState.isJumping = false;
                gameState.yVelocity = 0;
            }
        }

        // 4. Camera Follow
        camera.position.z = playerGroup.position.z + CONSTANTS.cameraOffset.z;
        camera.position.x = playerGroup.position.x * 0.5; // Slight camera sway based on lane
        camera.lookAt(playerGroup.position.x, 3, playerGroup.position.z - 10);

        // 5. Update Bounding Boxes for collisions
        playerBox.setFromObject(playerGroup);
        // Make hit box slightly forgiving
        playerBox.expandByScalar(-0.3);

        // 6. Check Obstacle Collisions & Cleanup
        for (let i = activeObstacles.length - 1; i >= 0; i--) {
            let obs = activeObstacles[i];
            if (obs.box.intersectsBox(playerBox)) {
                gameOver();
                break;
            } else if (obs.group.position.z > playerGroup.position.z + 20) {
                // Out of bounds behind camera, clean up
                scene.remove(obs.group);
                activeObstacles.splice(i, 1);
            }
        }

        // 7. Check Collectible Collisions
        for (let i = activeCollectibles.length - 1; i >= 0; i--) {
            let col = activeCollectibles[i];

            // Spin animation Frame independent
            col.mesh.rotation.y += 0.05 * dtMultiplier;

            if (col.box.intersectsBox(playerBox)) {
                if (col.type === 'date') {
                    gameState.dates++;
                    gameState.score += 5; // Adding 5 score per Mecca date
                }

                scene.remove(col.mesh);
                activeCollectibles.splice(i, 1);
                updateScoreUI();
            } else if (col.mesh.position.z > playerGroup.position.z + 20) {
                // Out of bounds behind camera, clean up
                scene.remove(col.mesh);
                activeCollectibles.splice(i, 1);
            }
        }

        // 8. World Generation - Spawn new chunk, remove old one (maintain large 5-chunk buffer ahead)
        if (playerGroup.position.z < chunks[chunks.length - 1].z + 5 * CONSTANTS.chunkLength) {
            chunkOffsetZ -= CONSTANTS.chunkLength;
            chunks.push(createChunk(chunkOffsetZ, false));
        }

        // Cleanup behind slightly delayed so it doesn't pop out
        if (chunks[0].z > playerGroup.position.z + 50) {
            scene.remove(chunks[0].group);
            chunks.shift();
        }
    }

    renderer.render(scene, camera);
}

// Handle resizing
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// START LOOP
animate();
