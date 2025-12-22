// API Base URL
const API_URL = window.location.origin;

// WebSocket connection
let ws = null;
let reconnectInterval = null;

// Elements
const setupSection = document.getElementById('setupSection');
const dashboardSection = document.getElementById('dashboardSection');
const setupForm = document.getElementById('setupForm');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const settingsBtn = document.getElementById('settingsBtn');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const activityLog = document.getElementById('activityLog');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
    setupEventListeners();
    connectWebSocket();
});

async function initializeApp() {
    try {
        const response = await fetch(`${API_URL}/api/config`);
        const data = await response.json();

        if (data.configured) {
            showDashboard();
            updateStats(data);
        } else {
            showSetup();
        }
    } catch (error) {
        showToast('Failed to load configuration', 'error');
        showSetup();
    }
}

function setupEventListeners() {
    // AI Provider change
    document.getElementById('aiProvider').addEventListener('change', (e) => {
        const groqGroup = document.getElementById('groqKeyGroup');
        const openaiGroup = document.getElementById('openaiKeyGroup');

        if (e.target.value === 'groq') {
            groqGroup.classList.remove('hidden');
            openaiGroup.classList.add('hidden');
        } else {
            groqGroup.classList.add('hidden');
            openaiGroup.classList.remove('hidden');
        }
    });

    // Setup form submit
    setupForm.addEventListener('submit', handleSetupSubmit);

    // Control buttons
    startBtn.addEventListener('click', startBot);
    stopBtn.addEventListener('click', stopBot);
    settingsBtn.addEventListener('click', () => {
        showSetup();
        loadCurrentConfig();
    });
}

async function handleSetupSubmit(e) {
    e.preventDefault();

    const aiProvider = document.getElementById('aiProvider').value;
    const config = {
        twitchChannel: document.getElementById('twitchChannel').value,
        aiProvider,
        groqApiKey: document.getElementById('groqApiKey').value,
        openaiApiKey: document.getElementById('openaiApiKey').value,
        botUsername: document.getElementById('botUsername').value,
        botOauthToken: document.getElementById('botOauthToken').value,
        language: document.getElementById('language').value,
        transcriptDuration: document.getElementById('transcriptDuration').value,
        messageInterval: document.getElementById('messageInterval').value,
    };

    // Validate API key
    const apiKey = aiProvider === 'groq' ? config.groqApiKey : config.openaiApiKey;
    if (!apiKey) {
        showToast('Please enter an API key', 'error');
        return;
    }

    try {
        // Test API key
        showToast('Testing API key...', 'info');
        const testResponse = await fetch(`${API_URL}/api/test-key`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider: aiProvider, apiKey }),
        });

        const testData = await testResponse.json();
        if (!testData.success) {
            showToast(testData.message, 'error');
            return;
        }

        // Save configuration
        const saveResponse = await fetch(`${API_URL}/api/config`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config),
        });

        const saveData = await saveResponse.json();
        if (saveData.success) {
            showToast('Configuration saved successfully!', 'success');
            setTimeout(() => {
                showDashboard();
                initializeApp();
            }, 1000);
        } else {
            showToast(saveData.message, 'error');
        }
    } catch (error) {
        showToast('Failed to save configuration', 'error');
    }
}

async function loadCurrentConfig() {
    try {
        const response = await fetch(`${API_URL}/api/config`);
        const data = await response.json();

        if (data.configured) {
            document.getElementById('twitchChannel').value = data.TWITCH_CHANNEL || '';
            document.getElementById('aiProvider').value = data.AI_PROVIDER || 'groq';
            document.getElementById('botUsername').value = data.BOT_USERNAME || '';
            document.getElementById('language').value = data.ORIGINAL_STREAM_LANGUAGE || 'en';
            document.getElementById('transcriptDuration').value = data.TRANSCRIPT_DURATION || '30';
            document.getElementById('messageInterval').value = data.MESSAGE_INTERVAL || '5000';

            // Trigger provider change event
            document.getElementById('aiProvider').dispatchEvent(new Event('change'));
        }
    } catch (error) {
        console.error('Failed to load config:', error);
    }
}

async function startBot() {
    try {
        startBtn.disabled = true;
        showToast('Starting bot...', 'info');

        const response = await fetch(`${API_URL}/api/start`, {
            method: 'POST',
        });

        const data = await response.json();
        if (data.success) {
            showToast(data.message, 'success');
            updateStatus(true);
            addLogEntry('Bot started successfully', 'success');
        } else {
            showToast(data.message, 'error');
            startBtn.disabled = false;
        }
    } catch (error) {
        showToast('Failed to start bot', 'error');
        startBtn.disabled = false;
    }
}

async function stopBot() {
    try {
        stopBtn.disabled = true;
        showToast('Stopping bot...', 'info');

        const response = await fetch(`${API_URL}/api/stop`, {
            method: 'POST',
        });

        const data = await response.json();
        if (data.success) {
            showToast(data.message, 'success');
            updateStatus(false);
            addLogEntry('Bot stopped', 'info');
        } else {
            showToast(data.message, 'error');
            stopBtn.disabled = false;
        }
    } catch (error) {
        showToast('Failed to stop bot', 'error');
        stopBtn.disabled = false;
    }
}

function connectWebSocket() {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${wsProtocol}//${window.location.host}`;

    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        console.log('WebSocket connected');
        if (reconnectInterval) {
            clearInterval(reconnectInterval);
            reconnectInterval = null;
        }
    };

    ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        handleWebSocketMessage(message);
    };

    ws.onclose = () => {
        console.log('WebSocket disconnected');
        if (!reconnectInterval) {
            reconnectInterval = setInterval(() => {
                console.log('Attempting to reconnect...');
                connectWebSocket();
            }, 5000);
        }
    };

    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
    };
}

function handleWebSocketMessage(message) {
    switch (message.type) {
        case 'status':
            updateStatus(message.data.running);
            if (message.data.stats) {
                updateStats(message.data);
            }
            break;
        case 'log':
            addLogEntry(message.data.message, message.data.level);
            break;
        case 'error':
            showToast(message.data.message, 'error');
            updateStatus(false, message.data.message);
            break;
    }
}

function updateStatus(running, errorMessage = '') {
    statusDot.className = 'status-dot ' + (running ? 'running' : (errorMessage ? 'error' : ''));
    statusText.textContent = running ? 'Running' : (errorMessage ? 'Error' : 'Stopped');

    if (running) {
        startBtn.disabled = true;
        stopBtn.disabled = false;
        statusDot.classList.add('running');
    } else {
        startBtn.disabled = false;
        stopBtn.disabled = true;
        statusDot.classList.remove('running');
    }
}

function updateStats(data) {
    if (data.config) {
        document.getElementById('statChannel').textContent = data.config.channel || '-';
        document.getElementById('statProvider').textContent = (data.config.aiProvider || 'groq').toUpperCase();
    }

    if (data.stats) {
        document.getElementById('statMessages').textContent = data.stats.messagesSent || 0;

        if (data.stats.startTime) {
            updateUptime(new Date(data.stats.startTime));
        } else {
            document.getElementById('statUptime').textContent = '-';
        }
    }
}

function updateUptime(startTime) {
    setInterval(() => {
        const now = new Date();
        const diff = now - startTime;
        const hours = Math.floor(diff / 3600000);
        const minutes = Math.floor((diff % 3600000) / 60000);
        const seconds = Math.floor((diff % 60000) / 1000);

        document.getElementById('statUptime').textContent =
            `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }, 1000);
}

function addLogEntry(message, level = 'info') {
    const entry = document.createElement('div');
    entry.className = `log-entry log-${level}`;

    const time = new Date().toLocaleTimeString();
    entry.innerHTML = `<span class="log-time">[${time}]</span><span class="log-message">${message}</span>`;

    activityLog.appendChild(entry);
    activityLog.scrollTop = activityLog.scrollHeight;

    // Keep only last 100 entries
    while (activityLog.children.length > 100) {
        activityLog.removeChild(activityLog.firstChild);
    }
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.classList.remove('hidden');

    setTimeout(() => {
        toast.classList.add('hidden');
    }, 4000);
}

function showSetup() {
    setupSection.classList.remove('hidden');
    dashboardSection.classList.add('hidden');
}

function showDashboard() {
    setupSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
}
