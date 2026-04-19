// --- Sound Effects Synthesizer ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function playSound(type) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    const now = audioCtx.currentTime;
    
    if (type === 'step') { // tiny bump
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(80, now);
        gainNode.gain.setValueAtTime(0.01, now);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.05);
    } else if (type === 'open') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.setValueAtTime(600, now + 0.1);
        gainNode.gain.setValueAtTime(0.05, now);
        gainNode.gain.linearRampToValueAtTime(0, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
    } else if (type === 'finish') {
        osc.type = 'square';
        gainNode.gain.setValueAtTime(0.05, now);
        gainNode.gain.linearRampToValueAtTime(0, now + 0.5);
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(554.37, now + 0.1);
        osc.frequency.setValueAtTime(659.25, now + 0.2);
        osc.frequency.setValueAtTime(880, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.5);
    }
}

// --- State Management ---
const defaultState = { 
    level: 1, xp: 0, health: 50, study: 50, discipline: 50, 
    unlockedAuras: ['none'], selectedAura: 'none',
    coins: 0, quests: [], furniture: { mat: false, arcade: false, trophy: false },
    history: {} // { 'YYYY-MM-DD': { completed: [], missed: [] } }
};
let gameState = JSON.parse(localStorage.getItem('lifexp_rpg_state')) || { ...defaultState };
if(!gameState.unlockedAuras) gameState.unlockedAuras = ['none'];
if(!gameState.selectedAura) gameState.selectedAura = 'none';
if(gameState.coins === undefined) gameState.coins = 0;
if(!gameState.quests) gameState.quests = [];
if(!gameState.history) gameState.history = {};
if(!gameState.furniture) gameState.furniture = { mat: false, arcade: false, trophy: false };

checkMissedQuests();

function checkMissedQuests() {
    let td = new Date().toISOString().split('T')[0];
    if(!gameState.history[td]) gameState.history[td] = { completed: [], missed: [] };
    
    let active = [];
    gameState.quests.forEach(q => {
        if(q.date && q.date !== td) {
            if(!gameState.history[q.date]) gameState.history[q.date] = { completed: [], missed: [] };
            if(!gameState.history[q.date].missed) gameState.history[q.date].missed = [];
            gameState.history[q.date].missed.push(q);
        } else { active.push(q); }
    });
    gameState.quests = active;
}

function saveState() { localStorage.setItem('lifexp_rpg_state', JSON.stringify(gameState)); }
function getMaxXP() { return gameState.level * 100; }
function clamp(val, min, max) { return Math.min(Math.max(val, min), max); }

const AURA_DB = [
    { id: 'none', label: 'None', xp: 0, color: null },
    { id: 'copper', label: 'Copper Aura', xp: 100, color: 'rgba(184, 115, 51, 0.5)' },
    { id: 'silver', label: 'Silver Aura', xp: 250, color: 'rgba(192, 192, 192, 0.5)' },
    { id: 'gold', label: 'Golden Aura', xp: 500, color: 'rgba(255, 215, 0, 0.5)' }
];

const FURNITURE_DB = [
    { id: 'mat', label: 'Neon Yoga Mat', cost: 20 },
    { id: 'arcade', label: 'Arcade Cabinet', cost: 100 },
    { id: 'trophy', label: 'Golden Trophy', cost: 250 }
];

// --- DOM References ---
const ui = {
    level: document.getElementById('level-display'),
    xpCurrent: document.getElementById('xp-current'),
    xpMax: document.getElementById('xp-max'),
    xpFill: document.getElementById('xp-fill'),
    health: document.getElementById('health-val'),
    study: document.getElementById('study-val'),
    discipline: document.getElementById('discipline-val'),
    hint: document.getElementById('interaction-hint'),
    floatingLayer: document.getElementById('floating-text-container')
};
const modal = document.getElementById('modal-overlay');
const setupDiv = document.getElementById('timer-setup');
const activeDiv = document.getElementById('timer-active');
const timeInput = document.getElementById('time-input');
const countdownDisplay = document.getElementById('countdown-display');
const mTitle = document.getElementById('modal-title');
const mDesc = document.getElementById('modal-desc');

// Shop DOM
const btnShop = document.getElementById('btn-shop');
const shopOverlay = document.getElementById('shop-overlay');
const shopList = document.getElementById('shop-list');
const furnitureList = document.getElementById('furniture-list');
const btnCloseShop = document.getElementById('btn-close-shop');

// Quests DOM
const btnQuests = document.getElementById('btn-quests');
const questsOverlay = document.getElementById('quests-overlay');
const btnCloseQuests = document.getElementById('btn-close-quests');
const questInput = document.getElementById('quest-input');
const btnAddQuest = document.getElementById('btn-add-quest');
const questList = document.getElementById('quest-list');
const uiCoins = document.getElementById('coins-val');

// Calendar DOM
const btnCalendar = document.getElementById('btn-calendar');
const calendarOverlay = document.getElementById('calendar-overlay');
const btnCloseCalendar = document.getElementById('btn-close-calendar');
const calendarGrid = document.getElementById('calendar-grid');
const calendarDetail = document.getElementById('calendar-detail');

// --- Canvas Setup ---
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
// Graphics
const bgImage = new Image();
// Load the generated AI Map artifact
bgImage.src = 'file:///C:/Users/GURU/.gemini/antigravity/brain/92eaa692-e0cc-4c6c-94b9-6f179ded1bf9/rpg_map_interior_1776579279748.png';

const charImage = new Image();
// Standard 128x128 4-dir walking sprite sheet (32x32 frames)
charImage.src = 'https://raw.githubusercontent.com/mozdevs/gamedev-js-tiles/master/sprites/character.png';

// Fallback background rendering in case image fails
function drawBackupMap() {
    ctx.fillStyle = '#0d2836'; ctx.fillRect(0, 0, 256, 256); // Study
    ctx.fillStyle = '#401010'; ctx.fillRect(256, 0, 256, 256); // Gym
    ctx.fillStyle = '#3d1b4d'; ctx.fillRect(0, 256, 256, 256); // Fun
    ctx.fillStyle = '#1a3320'; ctx.fillRect(256, 256, 256, 256); // Rest
    
    ctx.fillStyle = '#000';
    ctx.fillRect(80, 80, 60, 40); // Desk
    ctx.fillRect(360, 80, 80, 40); // Gym prop
    ctx.fillRect(80, 360, 60, 60); // TV
    ctx.fillRect(360, 360, 60, 80); // Bed
}

// Map Hitboxes
const zones = [
    { id: 'rest', name: 'Resting Bed', x: 20, y: 20, w: 200, h: 200, msg: "Sleep! Restores Discipline safely." }, // Top-Left
    { id: 'study', name: 'Study Desk', x: 300, y: 20, w: 200, h: 200, msg: "Focus hard! Gains Study, consumes Discipline." }, // Top-Right 
    { id: 'gym', name: 'Gym Zone', x: 20, y: 300, w: 200, h: 200, msg: "Pump iron! Gains Health, consumes Discipline." }, // Bottom-Left
    { id: 'fun', name: 'Video Games', x: 300, y: 300, w: 200, h: 200, msg: "Play games! Drains Discipline and Study but fast +XP." } // Bottom-Right
];

function isColliding(px, py, rx, ry, rw, rh) {
    return (px > rx && px < rx + rw && py > ry && py < ry + rh);
}

// --- Player Engine Variables ---
let player = { x: 256, y: 256, speed: 2.5, width: 32, height: 32 };
let dir = 0; // 0=down, 1=left, 2=right, 3=up
let frame = 0;
let walking = false;
let animTimer = 0;
const keys = { w:false, a:false, s:false, d:false, space:false };

let isModalOpen = false;
let currentInteractTarget = null;
let spaceJustPressed = false;
let timerInterval = null;
let timeRemaining = 0;
let initialMinutes = 0;
let isActivityRunning = false;

// Shop Logic
function openShop() {
    keys.w=keys.a=keys.s=keys.d=false; walking=false;
    shopOverlay.classList.remove('hidden');
    renderShop();
}
function renderShop() {
    shopList.innerHTML = '';
    AURA_DB.forEach(aura => {
        const item = document.createElement('div');
        item.style.display = 'flex'; item.style.justifyContent = 'space-between'; item.style.alignItems = 'center';
        item.style.padding = '10px'; item.style.border = '2px solid #555'; item.style.background = '#000';
        
        let isUnlocked = gameState.unlockedAuras.includes(aura.id);
        let isSelected = gameState.selectedAura === aura.id;
        
        const labelStr = isUnlocked ? aura.label : `🔒 ${aura.label}`;
        const lbl = document.createElement('span');
        lbl.style.fontSize = '8px'; lbl.style.color = isUnlocked ? '#fff' : '#666';
        lbl.textContent = labelStr;
        item.appendChild(lbl);
        
        const btn = document.createElement('button');
        btn.style.fontFamily = "'Press Start 2P'"; btn.style.fontSize = '8px'; btn.style.padding = '5px 10px';
        btn.style.cursor = 'pointer'; btn.style.border = '2px solid #fff';

        if (isSelected) {
            btn.textContent = 'EQUIPPED'; btn.style.background = 'var(--study-color)'; btn.style.color = '#fff';
        } else if (isUnlocked) {
            btn.textContent = 'EQUIP'; btn.style.background = '#222'; btn.style.color = '#fff';
            btn.onclick = () => { gameState.selectedAura = aura.id; saveState(); renderShop(); updateUI(); };
        } else {
            btn.textContent = `Buy (${aura.xp}XP)`; btn.style.background = 'var(--health-color)'; btn.style.color = '#fff';
            if (gameState.xp >= aura.xp) {
                btn.onclick = () => {
                    gameState.xp -= aura.xp; gameState.unlockedAuras.push(aura.id);
                    saveState(); renderShop(); updateUI();
                };
            } else { btn.style.opacity = '0.5'; btn.style.cursor = 'not-allowed'; }
        }
        item.appendChild(btn);
        shopList.appendChild(item);
    });

    furnitureList.innerHTML = '';
    FURNITURE_DB.forEach(furn => {
        const item = document.createElement('div');
        item.style.display = 'flex'; item.style.justifyContent = 'space-between'; item.style.alignItems = 'center';
        item.style.padding = '10px'; item.style.border = '2px solid #555'; item.style.background = '#000';
        
        let isUnlocked = gameState.furniture[furn.id];
        const lbl = document.createElement('span');
        lbl.style.fontSize = '8px'; lbl.style.color = isUnlocked ? '#fff' : '#666';
        lbl.textContent = isUnlocked ? furn.label : `🔒 ${furn.label}`;
        item.appendChild(lbl);

        const btn = document.createElement('button');
        btn.style.fontFamily = "'Press Start 2P'"; btn.style.fontSize = '8px'; btn.style.padding = '5px 10px';
        btn.style.cursor = 'pointer'; btn.style.border = '2px solid #fff';

        if(isUnlocked) {
            btn.textContent = 'OWNED'; btn.style.background = 'var(--study-color)'; btn.style.color = '#fff';
        } else {
            btn.textContent = `Buy (${furn.cost}🪙)`; btn.style.background = '#ffb703'; btn.style.color = '#000';
            if(gameState.coins >= furn.cost) {
                btn.onclick = () => {
                    gameState.coins -= furn.cost; gameState.furniture[furn.id] = true;
                    saveState(); renderShop(); updateUI();
                };
            } else { btn.style.opacity = '0.5'; btn.style.cursor = 'not-allowed'; }
        }
        item.appendChild(btn);
        furnitureList.appendChild(item);
    });
}
btnShop.addEventListener('click', openShop);
btnCloseShop.addEventListener('click', () => shopOverlay.classList.add('hidden'));

// Quests Logic
btnQuests.addEventListener('click', () => { keys.w=keys.a=keys.s=keys.d=false; walking=false; questsOverlay.classList.remove('hidden'); renderQuests(); });
btnCloseQuests.addEventListener('click', () => questsOverlay.classList.add('hidden'));

function renderQuests() {
    questList.innerHTML = '';
    if(gameState.quests.length === 0) {
        questList.innerHTML = '<span style="color:#666; font-size:8px;">No active quests. Add one above!</span>';
    }
    gameState.quests.forEach((q, idx) => {
        const item = document.createElement('div');
        item.style.display = 'flex'; item.style.justifyContent = 'space-between'; item.style.alignItems = 'center';
        item.style.padding = '10px'; item.style.border = '1px solid #333'; item.style.background = '#111';
        
        const lbl = document.createElement('span'); lbl.style.fontSize = '8px'; lbl.style.color = '#fff'; lbl.textContent = q.text;
        
        const btn = document.createElement('button');
        btn.textContent = '✔️ Done'; btn.style.fontFamily = "'Press Start 2P'"; btn.style.fontSize = '6px'; 
        btn.style.padding='5px'; btn.style.background='var(--health-color)'; btn.style.color='#fff'; btn.style.cursor='pointer';
        
        btn.onclick = () => {
            playSound('finish');
            let completedQuest = gameState.quests.splice(idx, 1)[0];
            
            // Log to Calendar History
            let td = new Date().toISOString().split('T')[0];
            if(!gameState.history[td].completed) gameState.history[td].completed = [];
            gameState.history[td].completed.push(completedQuest);

            // Give Juice Rewards
            spawnParticles(player.x, player.y, 20); // EXPLODING COINS!

            let xpGained = 20; let currentLvl = gameState.level;
            gameState.xp += xpGained; gameState.coins += 5;
            spawnText('+20 XP', 'var(--xp-color)'); spawnText('+5 Coins', '#ffb703');
            if(gameState.xp >= getMaxXP()) { 
                gameState.xp -= getMaxXP(); gameState.level++; 
                spawnText('LEVEL UP!', 'var(--xp-color)');
                screenShake = 30; // violently shake screen
                spawnParticles(player.x, player.y, 50, '#ff00fc');
            }
            saveState(); renderQuests(); updateUI();
        };
        
        item.appendChild(lbl); item.appendChild(btn); questList.appendChild(item);
    });
}

btnAddQuest.addEventListener('click', () => {
    let txt = questInput.value.trim();
    if(txt.length > 0) { 
        let td = new Date().toISOString().split('T')[0];
        gameState.quests.push({text: txt, date: td}); 
        questInput.value = ''; saveState(); renderQuests(); 
    }
});

// Calendar Logic
btnCalendar.addEventListener('click', () => {
    keys.w=keys.a=keys.s=keys.d=false; walking=false;
    calendarOverlay.classList.remove('hidden');
    renderCalendar();
});
btnCloseCalendar.addEventListener('click', () => { calendarOverlay.classList.add('hidden'); calendarDetail.style.display = 'none'; });

function renderCalendar() {
    calendarGrid.innerHTML = '';
    const today = new Date();
    for (let i = 27; i >= 0; i--) {
        let d = new Date(); d.setDate(today.getDate() - i);
        let dateStr = d.toISOString().split('T')[0];
        let shortDate = `${d.getMonth() + 1}/${d.getDate()}`;
        
        let cell = document.createElement('div');
        cell.style.padding = '8px 2px'; cell.style.border = '2px solid #333';
        cell.style.cursor = 'pointer'; cell.style.fontSize = '8px'; cell.style.background = '#000';
        cell.textContent = shortDate;
        
        let data = gameState.history[dateStr];
        if (data && data.completed && data.completed.length > 0) {
            cell.style.borderColor = 'var(--health-color)';
            cell.style.color = 'var(--health-color)';
        }
        
        cell.onclick = () => {
            calendarDetail.style.display = 'block';
            document.getElementById('cal-date-title').textContent = dateStr;
            const compDiv = document.getElementById('cal-completed');
            const missDiv = document.getElementById('cal-missed');
            compDiv.innerHTML = '<strong style="color:#fff">Completed:</strong> <br/>';
            missDiv.innerHTML = '<strong style="color:#fff">Missed:</strong> <br/>';
            if(data) {
                if(data.completed && data.completed.length > 0) data.completed.forEach(t => compDiv.innerHTML += `- ${t.text}<br/>`);
                else compDiv.innerHTML += 'None<br/>';
                if(data.missed && data.missed.length > 0) data.missed.forEach(t => missDiv.innerHTML += `- ${t.text}<br/>`);
                else missDiv.innerHTML += 'None<br/>';
            } else { compDiv.innerHTML += 'None<br/>'; missDiv.innerHTML += 'None<br/>'; }
        };
        calendarGrid.appendChild(cell);
    }
}

// Update UI
function updateUI() {
    ui.level.textContent = gameState.level;
    ui.xpCurrent.textContent = Math.floor(gameState.xp);
    ui.xpMax.textContent = getMaxXP();
    ui.xpFill.style.width = `${(gameState.xp / getMaxXP()) * 100}%`;
    ui.health.textContent = Math.floor(gameState.health);
    ui.study.textContent = Math.floor(gameState.study);
    ui.discipline.textContent = Math.floor(gameState.discipline);
    uiCoins.textContent = Math.floor(gameState.coins);
}

function spawnText(text, color) {
    const el = document.createElement('div');
    el.className = 'floating-text'; el.textContent = text; el.style.color = color;
    // Map canvas coordinates to browser dom relative approx
    const cRect = canvas.getBoundingClientRect();
    el.style.left = `${cRect.left + (player.x * (cRect.width/512))}px`;
    el.style.top = `${cRect.top + (player.y * (cRect.height/512))}px`;
    ui.floatingLayer.appendChild(el);
    setTimeout(() => el.remove(), 1500);
}

// --- Input Handling ---
window.addEventListener('keydown', e => {
    if(isModalOpen) return;
    const k = e.key.toLowerCase();
    if(keys.hasOwnProperty(k)) keys[k] = true;
    if(k === 'arrowup') keys.w = true;
    if(k === 'arrowdown') keys.s = true;
    if(k === 'arrowleft') keys.a = true;
    if(k === 'arrowright') keys.d = true;
    if(e.code === 'Space' && !spaceJustPressed) {
        keys.space = true; spaceJustPressed = true;
        if(currentInteractTarget) openModal(currentInteractTarget);
    }
});
window.addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    if(keys.hasOwnProperty(k)) keys[k] = false;
    if(k === 'arrowup') keys.w = false;
    if(k === 'arrowdown') keys.s = false;
    if(k === 'arrowleft') keys.a = false;
    if(k === 'arrowright') keys.d = false;
    if(e.code === 'Space') { keys.space = false; spaceJustPressed = false; }
});

// --- Mobile Touch Logic ---
if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
    document.getElementById('mobile-controls').classList.remove('hidden');
    document.getElementById('mobile-controls').style.display = 'flex';
}
const bindTouch = (id, keyChar) => {
    const el = document.getElementById(id);
    el.addEventListener('touchstart', (e) => { e.preventDefault(); if(isModalOpen) return; keys[keyChar] = true; });
    el.addEventListener('touchend', (e) => { e.preventDefault(); keys[keyChar] = false; });
};
bindTouch('m-up', 'w'); bindTouch('m-left', 'a'); bindTouch('m-down', 's'); bindTouch('m-right', 'd');
document.getElementById('m-act').addEventListener('touchstart', (e) => {
    e.preventDefault();
    if(!isModalOpen && currentInteractTarget) openModal(currentInteractTarget);
});

// --- Modal & Timer Logic ---
// --- Timer Modal Draggable Logic ---
const dragModal = document.getElementById('modal-overlay');
let isDragging = false;
let dragOffsetX = 0;
let dragOffsetY = 0;

dragModal.addEventListener('mousedown', (e) => {
    // Don't drag if clicking input or button!
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;
    
    isDragging = true;
    dragOffsetX = e.clientX - dragModal.offsetLeft;
    dragOffsetY = e.clientY - dragModal.offsetTop;
    dragModal.style.cursor = 'grabbing';
});

window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    dragModal.style.left = `${e.clientX - dragOffsetX}px`;
    dragModal.style.top = `${e.clientY - dragOffsetY}px`;
    dragModal.style.right = 'auto'; // override CSS right placement
    dragModal.style.bottom = 'auto';
});

window.addEventListener('mouseup', () => {
    isDragging = false;
    dragModal.style.cursor = 'grab';
});

function openModal(target) {
    isModalOpen = true; playSound('open'); keys.w=keys.a=keys.s=keys.d=false; walking=false;
    modal.classList.remove('hidden'); setupDiv.classList.remove('hidden'); activeDiv.classList.add('hidden');
    dragModal.style.cursor = 'grab';
    mTitle.textContent = target.name; mDesc.textContent = target.msg;
    timeInput.value = target.id === 'rest' ? 60 : 15;
}
function closeModal() {
    isModalOpen = false; modal.classList.add('hidden'); clearInterval(timerInterval);
    player.x = 256; player.y = 256; dir = 0; frame = 0; // return center
    isActivityRunning = false;
}
function formatTime(secs) {
    return `${Math.floor(secs/60).toString().padStart(2,'0')}:${(secs%60).toString().padStart(2,'0')}`;
}
document.getElementById('btn-cancel').onclick = closeModal;
document.getElementById('btn-start').onclick = () => {
    let mins = parseFloat(timeInput.value);
    if(isNaN(mins) || mins <= 0) mins = 1;
    initialMinutes = mins; timeRemaining = mins * 60; 
    setupDiv.classList.add('hidden'); activeDiv.classList.remove('hidden');
    countdownDisplay.textContent = formatTime(timeRemaining);
    isActivityRunning = true;
    
    // Positional Snapping to Room Furniture Matches
    if (currentInteractTarget) {
        if (currentInteractTarget.id === 'rest') { player.x = 80; player.y = 120; dir = 0; } // Align with pillow
        if (currentInteractTarget.id === 'study') { player.x = 400; player.y = 135; dir = 3; } // Sit in the chair
        if (currentInteractTarget.id === 'gym') { player.x = 80; player.y = 400; dir = 0; }
        if (currentInteractTarget.id === 'fun') { player.x = 256; player.y = 440; dir = 3; } // Sit on the couch
    }

    timerInterval = setInterval(() => {
        timeRemaining--;
        if(timeRemaining <= 0) { clearInterval(timerInterval); finishActivity(); }
        else { countdownDisplay.textContent = formatTime(timeRemaining); }
    }, 1000);
};
document.getElementById('btn-stop').onclick = finishActivity;

function finishActivity() {
    playSound('finish');
    const actualMins = Math.max(((initialMinutes * 60) - timeRemaining) / 60, 0.1); 
    const tId = currentInteractTarget.id;
    let xpGain = 0; let coinsGain = 0;
    const discReduction = Math.max(0.1, 1 - (gameState.level * 0.05));
    
    if(tId === 'study') {
        let gain = actualMins * 2; let p = actualMins * 1.5 * discReduction;
        gameState.study += gain; gameState.discipline -= p; xpGain = actualMins * 5; coinsGain = actualMins * 2;
        spawnText(`+${Math.floor(gain)} Study`, 'var(--study-color)');
        spawnText(`-${Math.floor(p)} Discipline`, 'var(--discipline-color)');
    } 
    else if(tId === 'gym') {
        let gain = actualMins * 2.5; let p = actualMins * 1.5 * discReduction;
        gameState.health += gain; gameState.discipline -= p; xpGain = actualMins * 5; coinsGain = actualMins * 1;
        spawnText(`+${Math.floor(gain)} Health`, 'var(--health-color)');
        spawnText(`-${Math.floor(p)} Discipline`, 'var(--discipline-color)');
    }
    else if(tId === 'fun') {
        let p = actualMins * 3; gameState.discipline -= p; gameState.study -= actualMins * 0.5; xpGain = actualMins * 1;
        spawnText(`-${Math.floor(p)} Discipline`, 'var(--discipline-color)');
    }
    else if(tId === 'rest') {
        let gain = actualMins * 4; gameState.discipline += gain; xpGain = actualMins * 2;
        spawnText(`+${Math.floor(gain)} Discipline`, 'var(--discipline-color)');
    }
    
    gameState.health = clamp(gameState.health, 0, 100);
    gameState.study = clamp(gameState.study, 0, 100);
    gameState.discipline = clamp(gameState.discipline, 0, 100);
    
    if (xpGain > 0) {
        setTimeout(() => spawnText(`+${Math.floor(xpGain)} XP`, 'var(--xp-color)'), 400);    
        gameState.xp += xpGain;
        if(coinsGain > 0) {
            gameState.coins += coinsGain;
            setTimeout(() => spawnText(`+${Math.floor(coinsGain)} Coins`, '#ffb703'), 600);
        }
        if(gameState.xp >= getMaxXP()) {
            gameState.xp -= getMaxXP(); gameState.level++;
            setTimeout(() => spawnText(`LEVEL UP!`, 'var(--xp-color)'), 800);
        }
    }
    saveState(); updateUI(); closeModal();
}

// --- Rendering Loop ---
let stepTimer = 0;
// --- Pet Engine ---
let pet = { x: 256, y: 256, tx: 256, ty: 256, speed: 0.8, timer: 0, state: 'idle' };

// --- Juice Engine (Particles & Weather) ---
let particles = [];
let screenShake = 0;
let weather = { type: 'clear', timer: 500 }; 

function spawnParticles(px, py, count, customCol = null) {
    for(let i=0; i<count; i++) {
        particles.push({
            x: px, y: py,
            vx: (Math.random()-0.5)*8, vy: (Math.random()-1)*8,
            life: 60 + Math.random()*20, col: customCol ? customCol : '#ffb703'
        });
    }
}

function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Process Screen Shake
    ctx.save();
    screenShake = Math.max(0, screenShake - 1);
    if (screenShake > 0) {
        let sx = (Math.random()-0.5)*15; let sy = (Math.random()-0.5)*15;
        ctx.translate(sx, sy);
    }
    
    // Draw Map background
    if(bgImage.complete && bgImage.naturalWidth > 0) {
        ctx.drawImage(bgImage, 0, 0, 512, 512);
    } else { drawBackupMap(); }

    // Draw Purchased Furniture
    if(gameState.furniture.mat) {
        ctx.fillStyle = '#00f5d4';
        ctx.fillRect(150, 400, 30, 80); // Unrolled yoga mat in the bottom left
        ctx.fillStyle = '#01a28d';
        ctx.fillRect(150, 405, 30, 4); // Strip detailing
        ctx.fillRect(150, 470, 30, 4);
    }
    if(gameState.furniture.arcade) {
        // Arcade cabinet placed in the Fun area (bottom right) against the right structural wall
        ctx.fillStyle = '#8b0000'; // Dark red cabinet case
        ctx.fillRect(450, 310, 40, 70); 
        ctx.fillStyle = '#111';
        ctx.fillRect(455, 320, 30, 25); // Cabinet Screen bounds
        let time = Date.now();
        ctx.fillStyle = (time % 1000 < 500) ? '#1ee1ff' : '#ff00fc'; // Flashing neon RGB screen
        ctx.fillRect(458, 323, 24, 19); 
        ctx.fillStyle = '#222';
        // Control panel extension shelf
        ctx.beginPath(); ctx.moveTo(450, 345); ctx.lineTo(490, 345); ctx.lineTo(495, 355); ctx.lineTo(445, 355); ctx.fill(); 
        ctx.fillStyle = 'yellow'; ctx.beginPath(); ctx.arc(460, 350, 3, 0, Math.PI*2); ctx.fill(); // Yellow Joystick
    }
    if(gameState.furniture.trophy) {
        // Golden trophy placed on the Study desk (top right)
        ctx.fillStyle = '#ffd700';
        ctx.beginPath(); ctx.arc(430, 95, 12, 0, Math.PI, false); ctx.fill(); // Trophy Bowl half-circle
        ctx.fillRect(426, 95, 8, 12); // Stem
        ctx.fillRect(415, 107, 30, 6); // Base structure
        // Tiny white shine reflection
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.beginPath(); ctx.moveTo(422, 90); ctx.lineTo(426, 95); ctx.lineTo(424, 90); ctx.fill();
    }

    // Process Weather
    weather.timer--;
    if (weather.timer <= 0) {
        weather.type = (Math.random() < 0.3) ? 'rain' : 'clear';
        weather.timer = 1000 + Math.random()*2000;
    }
    if (weather.type === 'rain') {
        // Diagonal streaks
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.beginPath();
        for(let i=0; i<50; i++) {
            let rx = (Date.now()/2 + i*23) % 600;
            let ry = (Date.now()*1.5 + i*37) % 600;
            ctx.moveTo(rx, ry); ctx.lineTo(rx-10, ry+20);
        }
        ctx.stroke();
    }

    // Fast moving shadow clouds
    let cloudOffset = (Date.now()/30) % 800;
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(cloudOffset - 200, 50, 150, 80);
    ctx.fillRect(cloudOffset + 100, 300, 200, 100);

    // Process Movement
    if(!isModalOpen) {
        let dx = 0; let dy = 0;
        if(keys.w) { dy -= player.speed; dir = 3; }
        if(keys.s) { dy += player.speed; dir = 0; }
        if(keys.a) { dx -= player.speed; dir = 1; }
        if(keys.d) { dx += player.speed; dir = 2; }
        
        walking = (dx !== 0 || dy !== 0);
        if(walking) {
            player.x = clamp(player.x + dx, 16, 512 - 16);
            player.y = clamp(player.y + dy, 32, 512 - 16);
            
            animTimer++;
            if(animTimer > 8) { frame = (frame + 1) % 4; animTimer = 0; }
            stepTimer++;
            if(stepTimer > 20) { playSound('step'); stepTimer = 0; }
        } else {
            frame = 0; // standing still
        }

        // Interaction Check
        let found = null;
        for(let z of zones) {
            if(isColliding(player.x, player.y, z.x, z.y, z.w, z.h)) { found = z; break; }
        }
        if(found !== currentInteractTarget) {
            currentInteractTarget = found;
            if(currentInteractTarget) ui.hint.classList.remove('hidden');
            else ui.hint.classList.add('hidden');
        }
    }

    // Draw Character Aura
    const selectedAuraObj = AURA_DB.find(a => a.id === gameState.selectedAura);
    if(selectedAuraObj && selectedAuraObj.color) {
        ctx.beginPath();
        let pulse = Math.sin(Date.now() / 200) * 2;
        ctx.arc(player.x, player.y + 12, 16 + pulse, 0, 2 * Math.PI);
        ctx.fillStyle = selectedAuraObj.color;
        ctx.fill();
        
        // Outer ring
        ctx.beginPath();
        ctx.arc(player.x, player.y + 12, 20 + pulse, 0, 2 * Math.PI);
        ctx.strokeStyle = selectedAuraObj.color;
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    // Procedural Player Drawing (No external images needed!)
    function drawPlayerBody(px, py, d, f) {
        const time = Date.now();
        let isResting = (isActivityRunning && currentInteractTarget && currentInteractTarget.id === 'rest');
        let isSitting = (isActivityRunning && currentInteractTarget && (currentInteractTarget.id === 'study' || currentInteractTarget.id === 'fun'));
        let isLifting = (isActivityRunning && currentInteractTarget && currentInteractTarget.id === 'gym');

        ctx.save();
        ctx.translate(px, py);
        
        // Shadow under player
        if (!isResting) {
            ctx.fillStyle = 'rgba(0,0,0,0.4)';
            ctx.beginPath(); ctx.ellipse(0, 16, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
        }

        // Bounce logic for walking frames
        let bounce = (!isActivityRunning && (f === 1 || f === 3)) ? -2 : 0;
        ctx.translate(0, bounce);

        // Legs (Pants)
        if (!isSitting && !isResting) {
            ctx.fillStyle = '#1d3557'; 
            let leftLegY = (f === 1) ? -4 : 0; // step left
            let rightLegY = (f === 3) ? -4 : 0; // step right
            if (f === 0 || f === 2) { leftLegY = 0; rightLegY = 0; } // idle
            
            ctx.fillRect(-8, 8 + leftLegY, 6, 8); // left leg
            ctx.fillRect(2, 8 + rightLegY, 6, 8); // right leg
        }

        // Body (Shirt)
        ctx.fillStyle = '#3a86ff'; 
        ctx.beginPath(); ctx.roundRect(-10, -6, 20, 16, 4); ctx.fill(); // Torso
        
        // Head Skin
        ctx.fillStyle = '#f5b087'; 
        ctx.beginPath(); ctx.arc(0, -12, 10, 0, Math.PI*2); ctx.fill(); 

        // Hair (Brown)
        ctx.fillStyle = '#6b4226'; 
        ctx.beginPath(); ctx.arc(0, -14, 10, 0, Math.PI, true); ctx.fill();
        ctx.fillRect(-10, -14, 20, 4);

        // Face details based on direction
        ctx.fillStyle = '#000'; // Eyes
        if (d === 0) { // Down
            ctx.fillRect(-4, -14, 2, 3);
            ctx.fillRect(2, -14, 2, 3);
        } else if (d === 1) { // Left
            ctx.fillRect(-6, -14, 2, 3);
        } else if (d === 2) { // Right
            ctx.fillRect(4, -14, 2, 3);
        } // d===3 is Up (back of head, no face)

        // --- Activity Visuals ---
        if (isActivityRunning && currentInteractTarget) {
            let actOffset = Math.sin(time/200)*3;
            
            if (isLifting) {
                // Barbell holding up (render dumbbels on top)
                ctx.fillStyle = '#333';
                ctx.fillRect(-20, -16 + actOffset, 40, 3); // bar
                ctx.fillStyle = '#111';
                ctx.fillRect(-22, -22 + actOffset, 8, 15); // right weight plate
                ctx.fillRect(14, -22 + actOffset, 8, 15); // left weight plate
            } else if (currentInteractTarget.id === 'study') {
                // Floating book/ideas
                ctx.fillStyle = '#fff';
                ctx.fillRect(-8, -25 + (Math.sin(time/300)*2), 16, 10); 
                ctx.fillStyle = '#4da6ff';
                ctx.fillRect(-6, -23 + (Math.sin(time/300)*2), 12, 2); 
                ctx.fillRect(-6, -19 + (Math.sin(time/300)*2), 8, 2); 
            } else if (isResting) {
                // The physical Blanket! Vertical covering lower half to tuck into bed
                ctx.fillStyle = '#e63946'; // Red blanket
                ctx.fillRect(-15, 0, 30, 20); 

                // Zzz floating above head correctly
                ctx.fillStyle = '#fff'; ctx.font = '8px "Press Start 2P"';
                let zOffset1 = -(time % 1000) / 30; 
                let zOffset2 = -((time + 500) % 1000) / 30;
                ctx.fillText("Z", 10, -20 + zOffset1);
                ctx.fillText("z", 18, -25 + zOffset2);

            } else if (currentInteractTarget.id === 'fun') {
                // Controller in hands (Wait, they are facing UP, so controller is barely visible / in front of them)
                // We'll just draw the ambient screen reflection glow
                let r = Math.floor(Math.abs(Math.sin(time/100)) * 255);
                let g = Math.floor(Math.abs(Math.cos(time/150)) * 255);
                ctx.fillStyle = `rgba(${r}, ${g}, 255, 0.3)`;
                ctx.fillRect(-20, -20, 40, 40); 
            }
        }

        ctx.restore();
    }

    // Call the procedural drawer
    drawPlayerBody(player.x, player.y, isActivityRunning ? 3 : dir, walking ? frame : 0);

    // Update & Draw Pet
    if (!isModalOpen) {
        pet.timer++;
        if(pet.state === 'idle' && pet.timer > 100) {
            if(Math.random() < 0.2) { pet.state = 'sleep'; pet.timer = 0; }
            else {
                pet.tx = clamp(player.x + (Math.random()*150 - 75), 32, 480);
                pet.ty = clamp(player.y + (Math.random()*150 - 75), 32, 480);
                pet.state = 'walk'; pet.timer = 0;
            }
        } else if (pet.state === 'sleep' && pet.timer > 300) {
            pet.state = 'idle'; pet.timer = 0;
        } else if (pet.state === 'walk') {
            let dx = pet.tx - pet.x; let dy = pet.ty - pet.y;
            let dist = Math.sqrt(dx*dx + dy*dy);
            if(dist < 2) { pet.state = 'idle'; pet.timer = 0; }
            else { pet.x += (dx/dist) * pet.speed; pet.y += (dy/dist) * pet.speed; }
        }
    }
    
    // Draw Kitty
    ctx.save();
    ctx.translate(pet.x, pet.y);
    ctx.fillStyle = '#eb5e28'; // Orange Cat
    if(pet.state === 'sleep') {
        ctx.fillRect(-6, -2, 12, 6); // Ball shape
        ctx.fillStyle = '#fff'; ctx.font = '6px "Press Start 2P"';
        if(Date.now()%1000<500) ctx.fillText("z", 6, -4);
    } else {
        let pBounce = (pet.state === 'walk' && Date.now()%200 < 100) ? -2 : 0;
        ctx.translate(0, pBounce);
        ctx.fillRect(-6, -6, 12, 8); // Body
        ctx.fillRect(-6, -10, 3, 4); // Ear L
        ctx.fillRect(3, -10, 3, 4);  // Ear R
        ctx.fillStyle = '#000';
        ctx.fillRect(-4, -6, 2, 2);  // Eye L
        ctx.fillRect(2, -6, 2, 2);   // Eye R
    }
    ctx.restore();

    // --- Day/Night Lighting Engine ---
    let h = new Date().getHours();
    if(h >= 19 || h < 6) {
        ctx.save();
        // 1. Draw a dark blue wash over EVERYTHING
        ctx.fillStyle = 'rgba(5, 5, 25, 0.5)';
        ctx.fillRect(0, 0, 512, 512);

        // 2. Punch out holes where lights are
        ctx.globalCompositeOperation = 'destination-out';
        
        let time = Date.now();
        // TV glow (bottom right coordinate ~300, 300 quad)
        let tvGlow = ctx.createRadialGradient(400, 400, 10, 400, 400, 100 + Math.sin(time/200)*5);
        tvGlow.addColorStop(0, 'rgba(255,255,255,1)'); tvGlow.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = tvGlow;
        ctx.beginPath(); ctx.arc(400, 400, 150, 0, Math.PI*2); ctx.fill();

        // Check if Arcade is purchased!
        if (gameState.furniture.arcade) {
            let arcadeGlow = ctx.createRadialGradient(470, 330, 5, 470, 330, 70);
            arcadeGlow.addColorStop(0, 'rgba(255,255,255,1)'); arcadeGlow.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = arcadeGlow;
            ctx.beginPath(); ctx.arc(470, 330, 80, 0, Math.PI*2); ctx.fill();
        }

        ctx.restore();
    }

    // Process & Draw Particles
    particles = particles.filter(p => p.life > 0);
    particles.forEach(p => {
        p.life--;
        p.x += p.vx; p.y += p.vy; p.vy += 0.4; // gravity
        if (p.vy > 0 && p.y > player.y + 15) p.vy *= -0.5; // floor bounce
        ctx.fillStyle = p.col;
        ctx.fillRect(p.x, p.y, Math.random()*4+2, Math.random()*4+2);
    });

    // End Shake Translation
    ctx.restore();

    requestAnimationFrame(render);
}

// Init
updateUI();
requestAnimationFrame(render);
