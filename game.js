const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Function to resize canvas to fit window
function resizeCanvas() {
    const oldWidth = canvas.width;
    const oldHeight = canvas.height;
    
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    // Scale player kite position proportionally if canvas was already initialized
    if (oldWidth > 0 && oldHeight > 0) {
        playerKite.x = (playerKite.x / oldWidth) * canvas.width;
        playerKite.y = (playerKite.y / oldHeight) * canvas.height;
    } else {
        playerKite.x = canvas.width / 2;
        playerKite.y = Math.max(canvas.height / 2 - 100, 100);
    }
    
    // Clamp player kite position
    playerKite.x = Math.max(0, Math.min(canvas.width, playerKite.x));
    playerKite.y = Math.max(0, Math.min(canvas.height, playerKite.y));
    
    // Reset mouse position
    mouseX = canvas.width / 2;
    mouseY = canvas.height / 2;
    
    // Reinitialize buildings and trees when canvas resizes
    if (buildings.length > 0 || gameStarted) {
        initializeBuildings();
        initializeTrees();
    }
}

// Game state
let mouseX = 0;
let mouseY = 0;
let mousePressed = false;
let score = 0;
let gameTime = 0;
let windX = 0;
let windY = 0;
let windChangeTimer = 0;
let spawnTimer = 0;
let maxKites = 15; // Maximum number of kites on screen
let gameStarted = false; // Track if game has started
let gameLoopRunning = false; // Track if game loop is running

// Calculate responsive sizes
function getKiteSize(baseSize) {
    const minDimension = Math.min(canvas.width, canvas.height);
    return Math.max(baseSize * (minDimension / 800), baseSize * 0.5); // Scale based on screen size
}

// Player kite
const playerKite = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    threadCut: false,
    falling: false,
    get size() { return getKiteSize(40); } // Responsive size
};

// AI kites
const aiKites = [];
const numAIKites = 10; // Increased from 5 to 10

// Buildings
const buildings = [];
const numBuildings = 8;

// Trees
const trees = [];
const numTrees = 3;

// Spawn a single new AI kite
function spawnNewKite() {
    // Different anchor heights for realistic look (some closer to ground, some further)
    const anchorHeightVariation = Math.random() * Math.min(150, canvas.height * 0.2); // Responsive to screen height
    const anchorY = canvas.height - 50 - anchorHeightVariation;
    
    // Kite position should be relative to anchor height
    const maxKiteHeight = anchorY - 50; // Kite should be above anchor
    const kiteY = Math.random() * (maxKiteHeight * 0.6) + 50; // Distribute kites at different heights
    
    // Spawn from random edge of screen for more interesting entry
    const spawnSide = Math.floor(Math.random() * 4); // 0=top, 1=right, 2=bottom, 3=left
    let spawnX, spawnY;
    const edgeMargin = Math.min(30, canvas.width * 0.02, canvas.height * 0.02); // Responsive margin
    
    switch(spawnSide) {
        case 0: // Top
            spawnX = Math.random() * canvas.width;
            spawnY = edgeMargin;
            break;
        case 1: // Right
            spawnX = canvas.width - edgeMargin;
            spawnY = Math.random() * (canvas.height * 0.7) + 50;
            break;
        case 2: // Bottom
            spawnX = Math.random() * canvas.width;
            spawnY = canvas.height - Math.min(100, canvas.height * 0.15);
            break;
        case 3: // Left
            spawnX = edgeMargin;
            spawnY = Math.random() * (canvas.height * 0.7) + 50;
            break;
    }
    
    const baseSize = 25 + Math.random() * 10;
    aiKites.push({
        x: spawnX,
        y: spawnY,
        vx: (Math.random() - 0.5) * 3, // Faster initial velocity
        vy: (Math.random() - 0.5) * 3,
        anchorX: Math.random() * canvas.width,
        anchorY: anchorY, // Different heights for each kite
        angle: 0,
        threadCut: false,
        falling: false,
        get size() { return getKiteSize(baseSize); }, // Responsive size
        color: `hsl(${Math.random() * 360}, 70%, 60%)`,
        aggression: 0.3 + Math.random() * 0.4, // Aggression level (0-1)
        targetTimer: Math.random() * 60 // Timer for aggressive targeting
    });
}

// Initialize AI kites
function initializeAIKites() {
    aiKites.length = 0; // Clear existing kites
    for (let i = 0; i < numAIKites; i++) {
        spawnNewKite();
    }
}

// Mouse event listeners
canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
});

canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) { // Left mouse button
        mousePressed = true;
    }
});

canvas.addEventListener('mouseup', (e) => {
    if (e.button === 0) {
        mousePressed = false;
    }
});

canvas.addEventListener('mouseleave', () => {
    mousePressed = false;
});

// Touch event listeners for mobile
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    mouseX = touch.clientX - rect.left;
    mouseY = touch.clientY - rect.top;
    mousePressed = true;
});

canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    mouseX = touch.clientX - rect.left;
    mouseY = touch.clientY - rect.top;
});

canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    mousePressed = false;
});

canvas.addEventListener('touchcancel', (e) => {
    e.preventDefault();
    mousePressed = false;
});

// Line intersection function
function lineIntersection(x1, y1, x2, y2, x3, y3, x4, y4) {
    const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(denom) < 0.001) return null; // Lines are parallel
    
    const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
    const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
    
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        return {
            x: x1 + t * (x2 - x1),
            y: y1 + t * (y2 - y1)
        };
    }
    return null;
}

// Check thread collisions
function checkThreadCollisions() {
    // Only player vs AI kites - no AI vs AI collisions
    if (!playerKite.threadCut) {
        const playerThreadStart = { x: mouseX, y: mouseY };
        const playerThreadEnd = { x: playerKite.x, y: playerKite.y };
        
        for (let aiKite of aiKites) {
            if (aiKite.threadCut) continue;
            
            const aiThreadStart = { x: aiKite.anchorX, y: aiKite.anchorY };
            const aiThreadEnd = { x: aiKite.x, y: aiKite.y };
            
            const intersection = lineIntersection(
                playerThreadStart.x, playerThreadStart.y,
                playerThreadEnd.x, playerThreadEnd.y,
                aiThreadStart.x, aiThreadStart.y,
                aiThreadEnd.x, aiThreadEnd.y
            );
            
            if (intersection) {
                if (mousePressed) {
                    // Player cuts AI kite
                    if (!aiKite.threadCut) {
                        aiKite.threadCut = true;
                        aiKite.falling = true;
                        score++;
                        document.getElementById('score').textContent = score;
                    }
                } else {
                    // Player kite gets cut
                    if (!playerKite.threadCut) {
                        playerKite.threadCut = true;
                        playerKite.falling = true;
                    }
                }
            }
        }
    }
}

// Update player kite
function updatePlayerKite() {
    if (playerKite.threadCut) {
        // Falling physics
        playerKite.vy += 0.3; // Gravity
        playerKite.vx *= 0.98; // Air resistance
        playerKite.vy *= 0.98;
        
        playerKite.x += playerKite.vx;
        playerKite.y += playerKite.vy;
        
        // Rotation when falling
        playerKite.angle += 0.1;
        
        // Stop at ground
        if (playerKite.y > canvas.height - 20) {
            playerKite.y = canvas.height - 20;
            playerKite.vy = 0;
            playerKite.vx *= 0.9;
        }
    } else if (playerKite.stuck) {
        // Kite is stuck in a tree - don't move
        playerKite.vx = 0;
        playerKite.vy = 0;
    } else {
        // Follow mouse with smooth movement (with inertia for challenge)
        const dx = mouseX - playerKite.x;
        const dy = mouseY - playerKite.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Avoid division by zero
        if (distance > 0.1) {
            // Reduced responsiveness for more challenge (inertia)
            const speed = Math.min(distance * 0.08, 7); // Slightly slower and less responsive
            const targetVx = (dx / distance) * speed;
            const targetVy = (dy / distance) * speed;
            
            // Apply inertia (gradual acceleration)
            playerKite.vx += (targetVx - playerKite.vx) * 0.15;
            playerKite.vy += (targetVy - playerKite.vy) * 0.15;
            
            // Apply wind effect
            playerKite.vx += windX * 0.3;
            playerKite.vy += windY * 0.3;
            
            playerKite.x += playerKite.vx;
            playerKite.y += playerKite.vy;
            
            // Calculate angle
            playerKite.angle = Math.atan2(dy, dx);
        } else {
            // If very close, apply wind and damping
            playerKite.vx += windX * 0.2;
            playerKite.vy += windY * 0.2;
            playerKite.vx *= 0.92;
            playerKite.vy *= 0.92;
            playerKite.x += playerKite.vx;
            playerKite.y += playerKite.vy;
        }
    }
}

// Remove fallen kites that are off screen or stuck on ground
function cleanupFallenKites() {
    for (let i = aiKites.length - 1; i >= 0; i--) {
        const kite = aiKites[i];
        // Remove kites that are off screen or have been on ground for too long
        if (kite.threadCut && (kite.y > canvas.height - 25 || kite.x < -100 || kite.x > canvas.width + 100)) {
            aiKites.splice(i, 1);
        }
    }
}

// Update AI kites
function updateAIKites() {
    for (let aiKite of aiKites) {
        if (aiKite.threadCut) {
            // Falling physics
            aiKite.vy += 0.3; // Gravity
            aiKite.vx *= 0.98; // Air resistance
            aiKite.vy *= 0.98;
            
            aiKite.x += aiKite.vx;
            aiKite.y += aiKite.vy;
            
            // Rotation when falling
            aiKite.angle += 0.1;
            
            // Stop at ground
            if (aiKite.y > canvas.height - 20) {
                aiKite.y = canvas.height - 20;
                aiKite.vy = 0;
                aiKite.vx *= 0.9;
            }
        } else {
            // Aggressive AI behavior - try to cut player's thread
            aiKite.targetTimer--;
            if (aiKite.targetTimer <= 0 && !playerKite.threadCut) {
                // Calculate direction to player's thread
                const playerThreadMidX = (mouseX + playerKite.x) / 2;
                const playerThreadMidY = (mouseY + playerKite.y) / 2;
                const dxToThread = playerThreadMidX - aiKite.x;
                const dyToThread = playerThreadMidY - aiKite.y;
                const distToThread = Math.sqrt(dxToThread * dxToThread + dyToThread * dyToThread);
                
                if (distToThread > 0) {
                    // Move towards player's thread with aggression level
                    const aggressionForce = aiKite.aggression * 0.15;
                    aiKite.vx += (dxToThread / distToThread) * aggressionForce;
                    aiKite.vy += (dyToThread / distToThread) * aggressionForce;
                }
                
                aiKite.targetTimer = 30 + Math.random() * 60; // Reset timer
            }
            
            // Random wind-like movement (more aggressive)
            aiKite.vx += (Math.random() - 0.5) * 0.3;
            aiKite.vy += (Math.random() - 0.5) * 0.3;
            
            // Apply wind effect
            aiKite.vx += windX * 0.4;
            aiKite.vy += windY * 0.4;
            
            // Constraint to thread length (responsive to screen size)
            const dx = aiKite.x - aiKite.anchorX;
            const dy = aiKite.y - aiKite.anchorY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            const maxDistance = Math.min(300, Math.min(canvas.width, canvas.height) * 0.4);
            
            if (distance > maxDistance) {
                aiKite.x = aiKite.anchorX + (dx / distance) * maxDistance;
                aiKite.y = aiKite.anchorY + (dy / distance) * maxDistance;
            }
            
            // Apply velocity
            aiKite.x += aiKite.vx;
            aiKite.y += aiKite.vy;
            
            // Boundary constraints
            if (aiKite.x < 50) {
                aiKite.x = 50;
                aiKite.vx *= -0.5;
            }
            if (aiKite.x > canvas.width - 50) {
                aiKite.x = canvas.width - 50;
                aiKite.vx *= -0.5;
            }
            if (aiKite.y < 50) {
                aiKite.y = 50;
                aiKite.vy *= -0.5;
            }
            if (aiKite.y > canvas.height - 100) {
                aiKite.y = canvas.height - 100;
                aiKite.vy *= -0.5;
            }
            
            // Less damping for faster movement
            aiKite.vx *= 0.97;
            aiKite.vy *= 0.97;
            
            // Calculate angle
            aiKite.angle = Math.atan2(dy, dx);
        }
    }
}

// Draw kite
function drawKite(x, y, angle, size, color, isFalling) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    
    // Kite body (diamond shape)
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.6, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-size * 0.6, 0);
    ctx.closePath();
    
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.stroke();
    
    // Add cross pattern for visibility
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(0, size);
    ctx.moveTo(-size * 0.6, 0);
    ctx.lineTo(size * 0.6, 0);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    
    // Kite tail
    if (!isFalling) {
        ctx.beginPath();
        ctx.moveTo(0, size);
        ctx.lineTo(0, size + 30);
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.stroke();
    }
    
    ctx.restore();
}

// Draw thread
function drawThread(x1, y1, x2, y2, isCut) {
    if (isCut) return;
    
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = '#666';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
}

// Initialize buildings
function initializeBuildings() {
    buildings.length = 0;
    const buildingWidth = canvas.width / numBuildings;
    
    for (let i = 0; i < numBuildings; i++) {
        const x = i * buildingWidth + Math.random() * (buildingWidth * 0.3);
        const width = buildingWidth * 0.6 + Math.random() * (buildingWidth * 0.3);
        const height = 40 + Math.random() * 80; // Varying heights
        const y = canvas.height - 20 - height;
        
        // Random building colors
        const colors = [
            '#708090', // Slate gray
            '#696969', // Dim gray
            '#778899', // Light slate gray
            '#2F4F4F', // Dark slate gray
            '#4682B4', // Steel blue
            '#556B2F', // Dark olive green
            '#8B4513', // Saddle brown
            '#654321'  // Dark brown
        ];
        
        buildings.push({
            x: x,
            y: y,
            width: width,
            height: height,
            color: colors[Math.floor(Math.random() * colors.length)],
            windows: Math.floor(Math.random() * 3) + 1, // 1-3 windows per building
            hasPeople: Math.random() > 0.5, // 50% chance of having people
            numPeople: Math.floor(Math.random() * 3) + 1 // 1-3 people per building
        });
    }
}

// Initialize trees
function initializeTrees() {
    trees.length = 0;
    
    if (canvas.width === 0 || canvas.height === 0) return; // Don't initialize if canvas not ready
    
    // Place trees between buildings
    const buildingWidth = canvas.width / numBuildings;
    
    for (let i = 0; i < numTrees; i++) {
        // Position trees in gaps between buildings - ensure they're visible
        const gapIndex = Math.floor(Math.random() * (numBuildings - 1));
        const gapStart = (gapIndex + 1) * buildingWidth - buildingWidth * 0.1;
        const gapEnd = (gapIndex + 1) * buildingWidth + buildingWidth * 0.1;
        const treeX = gapStart + Math.random() * (gapEnd - gapStart);
        
        // Ensure tree is within canvas bounds
        const treeXClamped = Math.max(20, Math.min(canvas.width - 20, treeX));
        
        const treeHeight = 60 + Math.random() * 40; // Tree height varies (60-100) - make them taller
        const trunkHeight = treeHeight * 0.5; // Trunk is 50% of tree height
        const crownSize = 25 + Math.random() * 20; // Crown size varies (25-45) - make them bigger
        const trunkWidth = 10 + Math.random() * 6; // Trunk width (10-16)
        
        // Calculate positions from ground up
        const groundLevel = canvas.height - 20;
        const trunkTopY = groundLevel - trunkHeight;
        const crownY = trunkTopY - crownSize * 0.5; // Crown center positioned above trunk
        
        trees.push({
            x: treeXClamped,
            y: crownY, // Store crown Y for reference
            trunkWidth: trunkWidth,
            trunkHeight: trunkHeight,
            crownSize: crownSize,
            crownY: crownY
        });
    }
    
    console.log('Trees initialized:', trees.length); // Debug log
}

// Draw buildings
function drawBuildings() {
    for (let building of buildings) {
        // Draw building body
        ctx.fillStyle = building.color;
        ctx.fillRect(building.x, building.y, building.width, building.height);
        
        // Draw building outline
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 2;
        ctx.strokeRect(building.x, building.y, building.width, building.height);
        
        // Draw windows
        ctx.fillStyle = '#FFD700'; // Gold/yellow for lit windows
        const windowSize = Math.min(building.width / 4, 8);
        const windowSpacing = building.width / (building.windows + 1);
        
        for (let i = 1; i <= building.windows; i++) {
            const windowX = building.x + (windowSpacing * i) - windowSize / 2;
            const windowY = building.y + building.height * 0.3;
            ctx.fillRect(windowX, windowY, windowSize, windowSize * 1.5);
            
            // Draw second row of windows if building is tall enough
            if (building.height > 60) {
                ctx.fillRect(windowX, windowY + building.height * 0.4, windowSize, windowSize * 1.5);
            }
        }
        
        // Draw flat rooftop
        const roofThickness = 4;
        const roofY = building.y - roofThickness;
        
        // Rooftop surface (flat)
        ctx.fillStyle = '#654321'; // Dark brown
        ctx.fillRect(building.x - 2, roofY, building.width + 4, roofThickness);
        
        // Rooftop outline
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 2;
        ctx.strokeRect(building.x - 2, roofY, building.width + 4, roofThickness);
        
        // Rooftop railing/edge (optional decorative element)
        ctx.strokeStyle = '#555';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(building.x, roofY);
        ctx.lineTo(building.x + building.width, roofY);
        ctx.stroke();
        
        // Draw people on flat rooftop
        if (building.hasPeople) {
            const personSpacing = building.width / (building.numPeople + 1);
            const personY = roofY - 2; // Position on flat rooftop surface
            
            for (let i = 1; i <= building.numPeople; i++) {
                const personX = building.x + (personSpacing * i);
                drawPerson(personX, personY);
            }
        }
    }
}

// Draw a person on the rooftop
function drawPerson(x, y) {
    ctx.save();
    ctx.translate(x, y);
    
    // Person colors (random)
    const colors = ['#4169E1', '#FF6347', '#32CD32', '#FFD700', '#FF1493', '#00CED1'];
    const personColor = colors[Math.floor(Math.random() * colors.length)];
    
    // Head (small circle)
    ctx.fillStyle = '#FFDBAC'; // Skin tone
    ctx.beginPath();
    ctx.arc(0, -8, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;
    ctx.stroke();
    
    // Body (rectangle)
    ctx.fillStyle = personColor;
    ctx.fillRect(-2, -5, 4, 6);
    ctx.strokeRect(-2, -5, 4, 6);
    
    // Arms (simple lines)
    ctx.strokeStyle = '#FFDBAC';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-2, -3);
    ctx.lineTo(-4, -1);
    ctx.moveTo(2, -3);
    ctx.lineTo(4, -1);
    ctx.stroke();
    
    // Legs (simple lines)
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-1, 1);
    ctx.lineTo(-1, 4);
    ctx.moveTo(1, 1);
    ctx.lineTo(1, 4);
    ctx.stroke();
    
    ctx.restore();
}

// Draw trees
function drawTrees() {
    if (trees.length === 0) return; // Don't draw if no trees
    
    for (let tree of trees) {
        // Draw trunk (from ground up)
        const groundLevel = canvas.height - 20;
        const trunkBottomY = groundLevel;
        const trunkTopY = trunkBottomY - tree.trunkHeight;
        
        // Draw trunk
        ctx.fillStyle = '#8B4513'; // Brown trunk
        ctx.fillRect(
            tree.x - tree.trunkWidth / 2,
            trunkTopY,
            tree.trunkWidth,
            tree.trunkHeight
        );
        
        // Draw trunk outline
        ctx.strokeStyle = '#654321';
        ctx.lineWidth = 2;
        ctx.strokeRect(
            tree.x - tree.trunkWidth / 2,
            trunkTopY,
            tree.trunkWidth,
            tree.trunkHeight
        );
        
        // Draw crown (leaves) - circular
        ctx.fillStyle = '#228B22'; // Forest green
        ctx.beginPath();
        ctx.arc(tree.x, tree.crownY, tree.crownSize, 0, Math.PI * 2);
        ctx.fill();
        
        // Draw crown outline
        ctx.strokeStyle = '#006400';
        ctx.lineWidth = 3;
        ctx.stroke();
        
        // Add some texture to the crown
        ctx.fillStyle = '#32CD32'; // Lime green highlights
        ctx.beginPath();
        ctx.arc(tree.x - tree.crownSize * 0.3, tree.crownY - tree.crownSize * 0.2, tree.crownSize * 0.4, 0, Math.PI * 2);
        ctx.fill();
    }
}

// Check if kite collides with trees
function checkTreeCollision() {
    if (playerKite.threadCut || playerKite.stuck) return; // Don't check if already cut or stuck
    
    for (let tree of trees) {
        // Calculate distance from kite to tree center
        const dx = playerKite.x - tree.x;
        const dy = playerKite.y - tree.crownY;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Check if kite is within tree crown radius
        if (distance < tree.crownSize + playerKite.size) {
            // Kite is stuck in the tree
            playerKite.stuck = true;
            playerKite.vx = 0;
            playerKite.vy = 0;
            return;
        }
    }
}

// Draw ground
function drawGround() {
    ctx.fillStyle = '#8B4513';
    ctx.fillRect(0, canvas.height - 20, canvas.width, 20);
    
    ctx.fillStyle = '#228B22';
    ctx.fillRect(0, canvas.height - 20, canvas.width, 5);
}

// Update wind effects
function updateWind() {
    windChangeTimer--;
    if (windChangeTimer <= 0) {
        // Change wind direction and strength
        windX = (Math.random() - 0.5) * 2;
        windY = (Math.random() - 0.5) * 1.5;
        windChangeTimer = 120 + Math.random() * 180; // Change every 2-5 seconds
    }
}

// Update kite spawning
function updateSpawning() {
    if (playerKite.threadCut) return; // Don't spawn if player is dead
    
    // Count active (non-fallen) kites
    const activeKites = aiKites.filter(kite => !kite.threadCut).length;
    
    // Spawn new kites if we're below max and timer is up
    if (activeKites < maxKites) {
        spawnTimer--;
        
        // Spawn rate increases with time (gets faster as game progresses)
        const baseSpawnRate = 180; // 3 seconds at 60fps
        const difficultyMultiplier = Math.min(1 + (gameTime / 3600), 3); // Up to 3x faster
        const currentSpawnRate = baseSpawnRate / difficultyMultiplier;
        
        if (spawnTimer <= 0) {
            spawnNewKite();
            spawnTimer = currentSpawnRate + Math.random() * 60; // Add some randomness
        }
    } else {
        // Reset timer if at max
        spawnTimer = 60;
    }
}

// Main game loop
function gameLoop() {
    gameLoopRunning = true;
    
    // Always draw background
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw sky gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#87CEEB');
    gradient.addColorStop(0.5, '#E0F6FF');
    gradient.addColorStop(1, '#87CEEB');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw clouds
    drawClouds();
    
    // Only update and draw game elements if game has started
    if (gameStarted) {
        // Update game time
        gameTime++;
        
        // Update wind
        updateWind();
        
        // Update spawning
        updateSpawning();
        
        // Clean up fallen kites
        cleanupFallenKites();
        
        // Draw wind indicator
        drawWindIndicator();
        
        // Update game objects
        updatePlayerKite();
        updateAIKites();
        checkThreadCollisions();
        checkTreeCollision();
        
        // Draw threads first (behind kites)
        if (!playerKite.threadCut) {
            drawThread(mouseX, mouseY, playerKite.x, playerKite.y, false);
        }
        
        for (let aiKite of aiKites) {
            if (!aiKite.threadCut) {
                drawThread(aiKite.anchorX, aiKite.anchorY, aiKite.x, aiKite.y, false);
            }
        }
        
        // Draw ground
        drawGround();
        
        // Draw trees (behind buildings)
        drawTrees();
        
        // Draw buildings
        drawBuildings();
        
        // Draw kites
        for (let aiKite of aiKites) {
            drawKite(aiKite.x, aiKite.y, aiKite.angle, aiKite.size, aiKite.color, aiKite.falling);
        }
        
        drawKite(playerKite.x, playerKite.y, playerKite.angle, playerKite.size, '#FF6B6B', playerKite.falling);
        
        // Draw mouse indicator
        if (!playerKite.threadCut) {
            ctx.fillStyle = mousePressed ? '#e74c3c' : '#4a90e2';
            ctx.beginPath();
            ctx.arc(mouseX, mouseY, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        
        // Update survival time display
        if (!playerKite.threadCut) {
            const seconds = Math.floor(gameTime / 60);
            document.getElementById('time').textContent = seconds;
        }
    } else {
        // Draw ground, buildings, and trees even when game hasn't started
        drawGround();
        drawBuildings();
        drawTrees();
    }
    
    requestAnimationFrame(gameLoop);
}

// Draw decorative clouds
function drawClouds() {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    for (let i = 0; i < 3; i++) {
        const x = (Date.now() * 0.01 + i * 400) % (canvas.width + 200) - 100;
        const y = 50 + i * 80;
        drawCloud(x, y);
    }
}

function drawCloud(x, y) {
    ctx.beginPath();
    ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.arc(x + 25, y, 35, 0, Math.PI * 2);
    ctx.arc(x + 50, y, 30, 0, Math.PI * 2);
    ctx.arc(x + 25, y - 20, 25, 0, Math.PI * 2);
    ctx.fill();
}

// Draw wind indicator
function drawWindIndicator() {
    const windStrength = Math.sqrt(windX * windX + windY * windY);
    if (windStrength > 0.3) {
        // Draw wind arrows
        for (let i = 0; i < 5; i++) {
            const x = (gameTime * 0.5 + i * 200) % (canvas.width + 100) - 50;
            const y = 100 + Math.sin(gameTime * 0.02 + i) * 30;
            
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(Math.atan2(windY, windX));
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-10, 0);
            ctx.lineTo(10, 0);
            ctx.lineTo(5, -5);
            ctx.moveTo(10, 0);
            ctx.lineTo(5, 5);
            ctx.stroke();
            ctx.restore();
        }
    }
}

// Start or reset game function
function startOrResetGame() {
    // Resize canvas first
    resizeCanvas();
    
    // Reset player kite
    playerKite.x = canvas.width / 2;
    playerKite.y = Math.max(canvas.height / 2 - 100, 100);
    playerKite.vx = 0;
    playerKite.vy = 0;
    playerKite.angle = 0;
    playerKite.threadCut = false;
    playerKite.falling = false;
    playerKite.stuck = false; // Reset stuck state
    
    // Reset mouse position
    mouseX = canvas.width / 2;
    mouseY = canvas.height / 2;
    mousePressed = false;
    
    // Reset score and time
    score = 0;
    gameTime = 0;
    document.getElementById('score').textContent = score;
    
    // Reset wind
    windX = 0;
    windY = 0;
    windChangeTimer = 120;
    
    // Reset spawn timer
    spawnTimer = 180;
    
    // Initialize AI kites
    initializeAIKites();
    
    // Initialize buildings
    initializeBuildings();
    
    // Initialize trees
    initializeTrees();
    
    // Start the game
    gameStarted = true;
    
    // Hide main title
    const mainTitle = document.getElementById('mainTitle');
    if (mainTitle) {
        mainTitle.classList.add('hidden');
    }
    
    // Show stats box
    document.getElementById('statsBox').style.display = 'block';
    
    // Change button text to "Play Again"
    const playBtn = document.getElementById('playAgainBtn');
    playBtn.textContent = 'Play Again';
}

// Play Again / Start to Play button event listener
document.getElementById('playAgainBtn').addEventListener('click', startOrResetGame);

// Instructions button event listeners
const instructionsBtn = document.getElementById('instructionsBtn');
const instructionsModal = document.getElementById('instructionsModal');
const closeInstructions = document.getElementById('closeInstructions');

instructionsBtn.addEventListener('click', () => {
    instructionsModal.classList.add('show');
});

closeInstructions.addEventListener('click', () => {
    instructionsModal.classList.remove('show');
});

// Close modal when clicking outside
instructionsModal.addEventListener('click', (e) => {
    if (e.target === instructionsModal) {
        instructionsModal.classList.remove('show');
    }
});

// Initialize everything after canvas is ready
function initializeGame() {
    // Make sure canvas is resized
    resizeCanvas();
    
    // Initialize mouse position to center
    mouseX = canvas.width / 2;
    mouseY = canvas.height / 2;
    
    // Initialize buildings (visible even before game starts)
    initializeBuildings();
    
    // Don't initialize kites or start game yet - wait for "Start to Play" button
    // Game starts when user clicks "Start to Play"
    
    // Start game loop (but don't update game objects until gameStarted is true)
    gameLoop();
}

// Wait for DOM to be fully loaded and ensure canvas is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        setTimeout(initializeGame, 10); // Small delay to ensure canvas is ready
    });
} else {
    // DOM is already loaded
    setTimeout(initializeGame, 10); // Small delay to ensure canvas is ready
}

