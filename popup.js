// popup.js - Contains all game logic for the Money Clicker Tycoon Extension

const STORAGE_KEY = 'moneyClickerTycoonState';
const SAVE_INTERVAL_MS = 10000;
const AUTO_CLICK_INTERVAL_MS = 1000;

// --- Upgrade Definitions (NEW and Expanded) ---
const UPGRADES_LIST = {
    // Click Power (PC) Upgrades - UNIQUE (only 1 purchase allowed)
    ledLights: { count: 0, baseCost: 200, costMultiplier: 1.4, value: 1, name: "LED Lights", type: "click", effect: "+1 PC" },
    phone: { count: 0, baseCost: 1200, costMultiplier: 1.5, value: 1, name: "New Phone", type: "click", effect: "+1 PC (Better market access)" },
    car: { count: 0, baseCost: 1000, costMultiplier: 1.6, value: 3, name: "Used Car", type: "click", effect: "+3 PC (Faster delivery)" },
    shack: { count: 0, baseCost: 9000, costMultiplier: 1.55, value: 5, name: "Shack", type: "click", effect: "+5 PC (Home Office)" },
    waterTruck: { count: 0, baseCost: 12000, costMultiplier: 1.7, value: 3, name: "Water Truck", type: "click", effect: "+3 PC (Resource transport)" },
    truck: { count: 0, baseCost: 12200, costMultiplier: 1.75, value: 2, name: "Delivery Truck", type: "click", effect: "+2 PC (Large scale logistics)" },
    aiStartup: { count: 0, baseCost: 500000, costMultiplier: 2.0, value: 100, name: "AI Startup Equity", type: "click", effect: "+100 PC (Digital investment)" },

    // Passive Income (PI) Upgrades - STACKABLE (multiple purchases allowed)
    lemonadeStand: { count: 0, baseCost: 14000, costMultiplier: 1.8, value: 2, name: "Lemonade Stand", type: "passive", effect: "+2 PI" },
    stockMarket: { count: 0, baseCost: 25000, costMultiplier: 1.75, value: 10, name: "Stock Market Bot", type: "passive", effect: "+10 PI" },
    lumberMill: { count: 0, baseCost: 40000, costMultiplier: 1.85, value: 20, name: "Lumber Mill", type: "passive", effect: "+20 PI" },
    factory: { count: 0, baseCost: 100000, costMultiplier: 1.9, value: 50, name: "Small Factory", type: "passive", effect: "+50 PI" },
    
    // Luck Multiplier Upgrades - UNIQUE (only 1 purchase allowed)
    clover: { count: 0, baseCost: 650, costMultiplier: 1.5, value: 0.10, name: "Lucky Clover", type: "luck", effect: "+10% Luck" },
    cats: { count: 0, baseCost: 2000, costMultiplier: 1.8, value: 0.20, name: "Cats", type: "luck", effect: "+20% Luck (They're just lucky)" },
};

let state = {
    money: 0,
    clickPower: 1,
    prestigeLevel: 0,
    prestigeMultiplier: 1.0,
    luckMultiplier: 1.0, // Base luck multiplier (1.0 = no bonus)
    upgrades: JSON.parse(JSON.stringify(UPGRADES_LIST)) // Deep copy of definitions
};

let currentView = 'main';
let resetConfirmTimeout = null;
let isSpinning = false; // Prevents spamming slots

// --- DOM Elements (Declared here, assigned in init) ---
let moneyDisplay, prestigeLevelDisplay, mpsDisplay, earnButton, clickPowerDisplay, upgradesList, prestigeMultiplierDisplay, luckMultiplierDisplay;
let navMain, navUpgrades, navCasino, navCredits;
let casinoBetInput, spinButton, casinoMessage;
let prestigeCostDisplay, prestigeBonusDisplay, prestigeButton, resetButton;
let reel1, reel2, reel3;
let creditsLink, infoModal, closeModalButton; // MODAL ELEMENTS

// --- Utility Functions ---
const formatNumber = (num) => {
    if (num < 1000000) {
        return Math.floor(num).toLocaleString();
    }
    return num.toPrecision(3).replace(/\.?0+$/, "");
};

const calculateCost = (upgrade) => {
    // If the upgrade is new and missing from a loaded state, use the base definition
    const definition = UPGRADES_LIST[upgrade.key];
    const costMultiplier = definition ? definition.costMultiplier : 1.5;
    const baseCost = definition ? definition.baseCost : 100;

    return Math.floor(baseCost * Math.pow(costMultiplier, upgrade.count));
};

const calculatePassiveIncome = () => {
    let passiveValue = 0;
    Object.values(state.upgrades).forEach(upg => {
        if (upg.type === 'passive') {
            passiveValue += upg.count * upg.value;
        }
    });
    // Passive income is boosted by the prestige multiplier
    return passiveValue * state.prestigeMultiplier;
};

const calculateClickPower = () => {
    let clickValue = 1; // Base click power
    Object.values(state.upgrades).forEach(upg => {
        if (upg.type === 'click') {
            clickValue += upg.count * upg.value;
        }
    });
    return clickValue;
};

const calculateLuck = () => {
    let totalLuckBonus = 0;
    Object.values(state.upgrades).forEach(upg => {
        if (upg.type === 'luck') {
            totalLuckBonus += upg.count * upg.value;
        }
    });
    // Base 1.0 + acquired bonuses (e.g., 1.0 + 0.3 = 1.3x luck)
    return 1.0 + totalLuckBonus;
};


const getNextPrestigeCost = () => {
    return 1000000 * Math.pow(10, state.prestigeLevel);
};

const getPrestigeBonus = (level) => {
    return 1.0 + (level * 0.10);
};

const getNextPrestigeBonusPercentage = () => {
    return (state.prestigeLevel + 1) * 0.10;
};

// --- Core Game Functions ---

function switchView(viewId) {
    // Hide all views
    document.getElementById('main-view').style.display = 'none';
    document.getElementById('upgrades-view').style.display = 'none';
    document.getElementById('casino-view').style.display = 'none';
    document.getElementById('credits-view').style.display = 'none';
    
    // Show the selected view
    document.getElementById(viewId).style.display = 'block';
    currentView = viewId.replace('-view', '');
    
    // Update navigation button styles
    [navMain, navUpgrades, navCasino, navCredits].forEach(btn => {
        const isCurrent = `nav-${currentView}` === btn.id;
        btn.classList.toggle('active', isCurrent);
    });
    // Clear casino message when switching away
    if (viewId !== 'casino-view' && casinoMessage) {
         casinoMessage.textContent = '';
    }
}


function updateUI() {
    // Recalculate dynamic stats
    state.clickPower = calculateClickPower();
    state.luckMultiplier = calculateLuck();

    // 1. Update Global Money/Stats
    moneyDisplay.textContent = formatNumber(state.money);
    prestigeMultiplierDisplay.textContent = `${state.prestigeMultiplier.toFixed(2)}x`;
    luckMultiplierDisplay.textContent = `${state.luckMultiplier.toFixed(2)}x`;
    prestigeLevelDisplay.textContent = state.prestigeLevel;
    mpsDisplay.textContent = formatNumber(calculatePassiveIncome());
    clickPowerDisplay.textContent = formatNumber(state.clickPower * state.prestigeMultiplier);

    // 2. Update Upgrades
    Object.keys(state.upgrades).forEach(key => {
        const upgrade = state.upgrades[key];
        const button = document.getElementById(`buy-${key}-button`);
        const countSpan = document.getElementById(`${key}-count`);
        
        // Determine if the upgrade is unique and purchased
        const isUnique = upgrade.type !== 'passive';
        const isPurchased = isUnique && upgrade.count >= 1;
        
        if (countSpan) countSpan.textContent = upgrade.count;

        if (button) {
            if (isPurchased) {
                // If unique and purchased, show "Sold Out"
                button.textContent = `SOLD OUT`;
                button.disabled = true;
                button.style.backgroundColor = '#9ca3af'; // Grayed out style
            } else {
                // Otherwise, calculate cost and check funds
                const cost = calculateCost({ key: key, count: upgrade.count });
                button.textContent = `Buy ($${formatNumber(cost)})`;
                button.disabled = state.money < cost;
                // Ensure the button color reverts if funds become available
                button.style.backgroundColor = state.money >= cost ? 'var(--primary-light)' : '#9ca3af';
            }
        }
    });

    // 3. Update Prestige Section
    const prestigeCost = getNextPrestigeCost();
    const nextBonusPercentage = getNextPrestigeBonusPercentage();
    prestigeCostDisplay.textContent = formatNumber(prestigeCost);
    prestigeBonusDisplay.textContent = `Next Multiplier: +${(nextBonusPercentage * 100).toFixed(0)}%`;
    
    prestigeButton.disabled = state.money < prestigeCost;
    prestigeButton.classList.toggle('active-prestige', state.money >= prestigeCost);
}

function saveState() {
    try {
        // Only save countable and scalar properties
        const savableState = {
            money: state.money,
            prestigeLevel: state.prestigeLevel,
            upgrades: {}
        };
        
        Object.keys(state.upgrades).forEach(key => {
            savableState.upgrades[key] = { count: state.upgrades[key].count };
        });

        localStorage.setItem(STORAGE_KEY, JSON.stringify(savableState));
    } catch (e) {
        console.error("Could not save game state to localStorage:", e);
    }
}

function loadState() {
    try {
        const savedState = localStorage.getItem(STORAGE_KEY);
        if (savedState) {
            const loadedState = JSON.parse(savedState);
            
            // Reinitialize upgrades using base definitions but override count
            Object.keys(state.upgrades).forEach(key => {
                if (loadedState.upgrades[key]) {
                    state.upgrades[key].count = loadedState.upgrades[key].count;
                }
            });
            
            state.money = loadedState.money || 0;
            state.prestigeLevel = loadedState.prestigeLevel || 0;
            
            // Recalculate dynamic stats based on loaded counts
            state.prestigeMultiplier = getPrestigeBonus(state.prestigeLevel);
            state.clickPower = calculateClickPower();
            state.luckMultiplier = calculateLuck();
        }
    } catch (e) {
        console.warn("Could not load game state, starting new game.", e);
    }
    updateUI();
}
        
// --- Event Handlers ---

function handleManualClick(event) {
    // Apply prestige multiplier to base click power
    const moneyEarned = state.clickPower * state.prestigeMultiplier;
    state.money += moneyEarned;
    
    // Create floating text feedback
    const clickFeedback = document.createElement('span');
    clickFeedback.textContent = `+$${formatNumber(moneyEarned)}`;
    
    // Calculate position relative to the button click or center
    const earnRect = earnButton.getBoundingClientRect();
    let x = event.clientX ? event.clientX - earnRect.left - 20 : earnRect.width / 2;
    let y = event.clientY ? event.clientY - earnRect.top - 10 : earnRect.height / 2;

    clickFeedback.style.cssText = `
        position: absolute;
        color: var(--money-green); 
        font-weight: 700; 
        font-size: 1.125rem; 
        pointer-events: none;
        transition: all 0.5s ease-out;
        opacity: 0;
        transform: translateY(0);
        left: ${x}px;
        top: ${y}px;
    `;
    
    earnButton.appendChild(clickFeedback);

    requestAnimationFrame(() => {
        clickFeedback.style.transform = 'translateY(-30px)';
        clickFeedback.style.opacity = '0.9';
    });
    
    setTimeout(() => {
        clickFeedback.style.opacity = '0';
        clickFeedback.style.transform = 'translateY(-50px)';
        setTimeout(() => clickFeedback.remove(), 500);
    }, 50);

    updateUI();
}

function buyUpgrade(key) {
    const upgrade = state.upgrades[key];
    
    // --- Check if the upgrade is unique and already purchased (count >= 1) ---
    const isUnique = upgrade.type !== 'passive';
    if (isUnique && upgrade.count >= 1) {
        // Cannot purchase unique upgrades more than once
        return;
    }
    // --- END Check ---

    const cost = calculateCost({ key: key, count: upgrade.count });

    if (state.money >= cost) {
        state.money -= cost;
        upgrade.count += 1;
        
        updateUI(); // Recalculates all derived stats (click, luck)
        saveState();
    }
}

// --- Slot Machine Logic ---
function getSlotSymbol() {
    // Symbols: Cherry (high), Money (mid), Star (mid-low), 7 (low), 8 (jackpot)
    const symbols = ['🍒', '💰', '⭐', '7️⃣', '8️⃣'];
    
    // Base weights (sums to ~100): 
    let weights = [45, 30, 15, 7, 3]; 

    // Adjust weights based on total luck multiplier (stacks linearly from 1.0)
    const luckBonus = state.luckMultiplier - 1.0; 

    // Reduce common symbol weight, increase jackpot weight
    if (luckBonus > 0) {
        const reduction = luckBonus * 10; // 10 point reduction per 1.0 luck bonus
        weights[0] = Math.max(5, weights[0] - reduction * 2); 
        weights[1] = Math.max(5, weights[1] - reduction * 1);
        weights[2] = Math.max(5, weights[2] - reduction * 0.5); 
        
        // Calculate the amount removed from common symbols
        const totalRemoved = (45+30+15) - (weights[0] + weights[1] + weights[2]);
        
        // Distribute the removed weight as a boost to 7 and 8
        weights[3] += totalRemoved * 0.7; // Boost 7's more
        weights[4] += totalRemoved * 0.3; // Boost 8's less
    }
    
    // Re-normalize total weight for accurate probability calculation
    const totalWeight = weights.reduce((a, b) => a + b, 0);

    let rand = Math.random() * totalWeight;
    
    for (let i = 0; i < weights.length; i++) {
        rand -= weights[i];
        if (rand < 0) {
            return symbols[i];
        }
    }
    return symbols[0]; // Fallback (Cherry)
}

function spinSlots() {
    if (isSpinning) return;
    
    const betAmount = parseInt(casinoBetInput.value);
    if (isNaN(betAmount) || betAmount <= 0) {
        casinoMessage.textContent = "Enter a valid bet amount.";
        casinoMessage.style.color = 'var(--casino-red)';
        return;
    }
    if (state.money < betAmount) {
        casinoMessage.textContent = "Not enough cash to spin!";
        casinoMessage.style.color = 'var(--casino-red)';
        return;
    }
    
    // Start spin process
    state.money -= betAmount;
    spinButton.disabled = true;
    isSpinning = true;
    casinoMessage.textContent = "Spinning...";
    casinoMessage.style.color = 'var(--text-dark)';
    updateUI(); // Reflect bet deduction immediately

    // Simulate spinning effect (wait 1 second before showing result)
    setTimeout(() => {
        const result = [getSlotSymbol(), getSlotSymbol(), getSlotSymbol()];
        reel1.textContent = result[0];
        reel2.textContent = result[1];
        reel3.textContent = result[2];

        let winnings = 0;
        let message = '';
        let color = 'var(--casino-red)'; // Default loss color

        // Check for wins
        const uniqueSymbols = new Set(result);

        // 1. Check for Jackpot 888 (40X)
        if (result[0] === '8️⃣' && result[1] === '8️⃣' && result[2] === '8️⃣') {
            winnings = betAmount * 40;
            message = `🔥 MEGA JACKPOT! 888! You won $${formatNumber(winnings)}!`;
            color = 'var(--prestige-purple)';
        }
        // 2. Check for Jackpot 777 (12X)
        else if (result[0] === '7️⃣' && result[1] === '7️⃣' && result[2] === '7️⃣') {
            winnings = betAmount * 12;
            message = `⭐ JACKPOT! 777! You won $${formatNumber(winnings)}!`;
            color = 'var(--money-green)';
        }
        // 3. Check for 3 of a kind (6X)
        else if (uniqueSymbols.size === 1) {
            winnings = betAmount * 6;
            message = `TRIPLE MATCH! (${result[0]}${result[1]}${result[2]}) You won $${formatNumber(winnings)}!`;
            color = 'var(--money-green)';
        }
        // 4. Check for 2 of a kind (3X) - covers 00X, X00, 0X0
        else if (result[0] === result[1] || result[1] === result[2] || result[0] === result[2]) {
            winnings = betAmount * 3;
            message = `DOUBLE MATCH! You won $${formatNumber(winnings)}!`;
            color = '#3b82f6';
        }
        // 5. Loss
        else {
            message = `LOSE! Better luck next time.`;
        }
        
        state.money += winnings;
        casinoMessage.textContent = message;
        casinoMessage.style.color = color;
        
        isSpinning = false;
        spinButton.disabled = false;
        updateUI();
        saveState();

    }, 1000); // Spin duration
}


function handlePrestige() {
    const prestigeCost = getNextPrestigeCost();
    if (state.money >= prestigeCost) {

        state.prestigeLevel += 1;
        state.prestigeMultiplier = getPrestigeBonus(state.prestigeLevel);

        // Reset game state, keeping prestige and luck multipliers
        state.money = 0;
        state.clickPower = 1;

        Object.keys(state.upgrades).forEach(key => {
            state.upgrades[key].count = 0;
        });

        const level = state.prestigeLevel;
        const multiplier = state.prestigeMultiplier.toFixed(2);

        // Display success message
        const tempMessage = document.getElementById('casino-message');
        if(tempMessage) {
            tempMessage.textContent = `PRESTIGE SUCCESS! Level ${level} unlocked (${multiplier}x Click/PI Multiplier)!`;
            tempMessage.style.color = 'var(--prestige-purple)';
            setTimeout(() => tempMessage.textContent = '', 3000);
        }

        switchView('main-view');

        updateUI();
        saveState();
    }
}

function hardResetGame() {
    if (resetButton.dataset.confirm === 'true') {
        clearTimeout(resetConfirmTimeout);
        localStorage.removeItem(STORAGE_KEY);
        window.location.reload(); 
    } else {
        resetButton.textContent = "ARE YOU SURE? Click again to wipe data!";
        resetButton.dataset.confirm = 'true';
        // Apply temporary confirmation styles
        resetButton.style.textDecoration = 'none';
        resetButton.style.fontWeight = '700';
        resetButton.style.color = 'var(--white)';
        resetButton.style.backgroundColor = 'var(--casino-red)';
        
        resetConfirmTimeout = setTimeout(() => {
            resetButton.textContent = "Hard Reset Game Data";
            resetButton.dataset.confirm = 'false';
            // Revert styles
            resetButton.style.textDecoration = 'underline';
            resetButton.style.fontWeight = '400';
            resetButton.style.color = '#ef4444';
            resetButton.style.backgroundColor = 'transparent';
        }, 3000);
    }
}

// --- Modal Functions ---
function showModal() {
    // Show the modal overlay
    infoModal.style.display = 'flex';
}

function hideModal() {
    // Hide the modal overlay
    infoModal.style.display = 'none';
}
        
// --- Initialization ---

function assignDOMElements() {
    moneyDisplay = document.getElementById('money-display');
    prestigeLevelDisplay = document.getElementById('prestige-level');
    mpsDisplay = document.getElementById('mps');
    earnButton = document.getElementById('earn-button');
    clickPowerDisplay = document.getElementById('click-power-display');
    upgradesList = document.getElementById('upgrades-list');
    prestigeMultiplierDisplay = document.getElementById('prestige-multiplier');
    luckMultiplierDisplay = document.getElementById('luck-multiplier');

    navMain = document.getElementById('nav-main');
    navUpgrades = document.getElementById('nav-upgrades');
    navCasino = document.getElementById('nav-casino');
    navCredits = document.getElementById('nav-credits'); 

    casinoBetInput = document.getElementById('casino-bet');
    spinButton = document.getElementById('spin-button'); 
    casinoMessage = document.getElementById('casino-message');
    reel1 = document.getElementById('reel-1'); 
    reel2 = document.getElementById('reel-2'); 
    reel3 = document.getElementById('reel-3'); 

    prestigeCostDisplay = document.getElementById('prestige-cost');
    prestigeBonusDisplay = document.getElementById('prestige-bonus');
    prestigeButton = document.getElementById('prestige-button');
    resetButton = document.getElementById('reset-game-button');
    
    // Modal Elements
    creditsLink = document.getElementById('credits-link');
    infoModal = document.getElementById('info-modal');
    closeModalButton = document.getElementById('close-modal-button');
}

function setupEventListeners() {
    assignDOMElements(); // Ensure elements are found before attaching listeners

    // Setup core event listeners
    earnButton.addEventListener('click', handleManualClick);
    spinButton.addEventListener('click', spinSlots);
    prestigeButton.addEventListener('click', handlePrestige);
    resetButton.addEventListener('click', hardResetGame);

    navMain.addEventListener('click', () => switchView('main-view'));
    navUpgrades.addEventListener('click', () => switchView('upgrades-view'));
    navCasino.addEventListener('click', () => switchView('casino-view'));
    navCredits.addEventListener('click', () => switchView('credits-view')); 

    // Modal Listeners
    creditsLink.addEventListener('click', showModal);
    closeModalButton.addEventListener('click', hideModal);
    // Allow clicking the overlay to close the modal
    infoModal.addEventListener('click', (e) => {
        if (e.target.id === 'info-modal') {
            hideModal();
        }
    });

    // Global listener for Spacebar click
    document.addEventListener('keydown', (e) => {
        // Only trigger on Spacebar, if not typing, AND if modal is NOT open
        if (e.code === 'Space' && e.target.tagName !== 'INPUT' && infoModal.style.display !== 'flex') {
            e.preventDefault(); // Stop page scrolling
            handleManualClick({ 
                clientX: window.innerWidth / 2, 
                clientY: window.innerHeight / 2 
            });
            // Brief visual feedback on button
            earnButton.classList.add('active-click');
            setTimeout(() => earnButton.classList.remove('active-click'), 100);
        }
    });

    // Dynamically create upgrade elements and attach listeners
    upgradesList.innerHTML = ''; 
    Object.entries(UPGRADES_LIST).forEach(([key, definition]) => {
        const upgrade = state.upgrades[key];
        const effectText = definition.effect;
        
        // --- NEW LOGIC FOR UNIQUE ITEMS ---
        const isUnique = definition.type !== 'passive';
        const isPurchased = isUnique && upgrade.count >= 1;

        let buttonText;
        let isDisabled;

        if (isPurchased) {
            buttonText = 'SOLD OUT';
            isDisabled = true;
        } else {
            const cost = calculateCost({ key: key, count: upgrade.count });
            buttonText = `Buy ($${formatNumber(cost)})`;
            isDisabled = false; // Initial state, will be checked again by updateUI
        }
        // --- END NEW LOGIC ---
        
        const item = document.createElement('div');
        item.className = 'upgrade-item';
        item.innerHTML = `
            <div class="upgrade-item-info">
                <span>${definition.name} (${definition.type.toUpperCase()})</span>
                <span>
                    Count: <span id="${key}-count">${upgrade.count}</span> | 
                    Effect: ${effectText}
                </span>
            </div>
            <button id="buy-${key}-button" data-upgrade-key="${key}" class="buy-button" ${isDisabled ? 'disabled' : ''}>
                ${buttonText}
            </button>
        `;
        upgradesList.appendChild(item);
        
        document.getElementById(`buy-${key}-button`).addEventListener('click', () => buyUpgrade(key));

        // Set initial button color for sold out items
        if (isPurchased) {
            document.getElementById(`buy-${key}-button`).style.backgroundColor = '#9ca3af';
        }
    });
}

function startAutoSave() {
    setInterval(saveState, SAVE_INTERVAL_MS);
}

function startPassiveIncome() {
    setInterval(() => {
        const income = calculatePassiveIncome();
        if (income > 0) {
            state.money += income;
            updateUI(); 
        }
    }, AUTO_CLICK_INTERVAL_MS);
}

function init() {
    setupEventListeners();
    loadState();
    startAutoSave();
    startPassiveIncome();
    switchView('main-view');
}

document.addEventListener('DOMContentLoaded', init);
