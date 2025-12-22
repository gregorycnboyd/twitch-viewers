import express from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { TwitchAIViewers } from './main';
import { AIProvider } from './ai';
import { BotConfig } from './bot';
import logger from './logger';

dotenv.config();

const app = express();
const PORT = process.env.UI_PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Global state
let botInstance: TwitchAIViewers | null = null;
let botRunning = false;
let stats = {
  messagesSent: 0,
  startTime: null as Date | null,
  status: 'stopped' as 'stopped' | 'running' | 'error',
  errorMessage: '',
};

// WebSocket clients
const wsClients = new Set<WebSocket>();

// Create HTTP server
const server = app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════╗
║                                                       ║
║   🎮 Twitch AI Viewers Dashboard                     ║
║                                                       ║
║   Dashboard URL: http://localhost:${PORT}               ║
║                                                       ║
║   Open this URL in your web browser!                 ║
║                                                       ║
╚═══════════════════════════════════════════════════════╝
  `);
});

// WebSocket server
const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  wsClients.add(ws);

  // Send current status
  ws.send(JSON.stringify({
    type: 'status',
    data: {
      running: botRunning,
      stats,
      config: getConfigSummary(),
    },
  }));

  ws.on('close', () => {
    wsClients.delete(ws);
  });
});

function broadcast(message: any) {
  const data = JSON.stringify(message);
  wsClients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  });
}

// API Routes

// Get current status
app.get('/api/status', (req, res) => {
  res.json({
    running: botRunning,
    stats,
    config: getConfigSummary(),
  });
});

// Get configuration
app.get('/api/config', (req, res) => {
  const envPath = path.join(__dirname, '../.env');

  if (!fs.existsSync(envPath)) {
    return res.json({ configured: false });
  }

  const config = getConfig();
  res.json({
    configured: true,
    ...config,
  });
});

// Save configuration
app.post('/api/config', (req, res) => {
  try {
    const config = req.body;
    saveConfig(config);
    res.json({ success: true, message: 'Configuration saved!' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Start bot
app.post('/api/start', async (req, res) => {
  if (botRunning) {
    return res.status(400).json({ success: false, message: 'Bot is already running' });
  }

  try {
    const envPath = path.join(__dirname, '../.env');
    if (!fs.existsSync(envPath)) {
      return res.status(400).json({ success: false, message: 'Please configure the bot first' });
    }

    // Reload environment variables
    dotenv.config({ override: true });

    const config = loadBotConfig();
    botInstance = new TwitchAIViewers(config);

    stats.startTime = new Date();
    stats.messagesSent = 0;
    stats.status = 'running';
    stats.errorMessage = '';
    botRunning = true;

    broadcast({ type: 'status', data: { running: true, stats } });

    // Start in background
    botInstance.start().catch((error) => {
      stats.status = 'error';
      stats.errorMessage = error.message;
      botRunning = false;
      broadcast({ type: 'error', data: { message: error.message } });
    });

    res.json({ success: true, message: 'Bot started successfully!' });
  } catch (error: any) {
    stats.status = 'error';
    stats.errorMessage = error.message;
    res.status(500).json({ success: false, message: error.message });
  }
});

// Stop bot
app.post('/api/stop', async (req, res) => {
  if (!botRunning || !botInstance) {
    return res.status(400).json({ success: false, message: 'Bot is not running' });
  }

  try {
    await botInstance.stop();
    botRunning = false;
    stats.status = 'stopped';
    broadcast({ type: 'status', data: { running: false, stats } });
    res.json({ success: true, message: 'Bot stopped successfully!' });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Test API key
app.post('/api/test-key', async (req, res) => {
  const { provider, apiKey } = req.body;

  try {
    if (provider === 'groq') {
      const axios = require('axios');
      await axios.get('https://api.groq.com/openai/v1/models', {
        headers: { 'Authorization': `Bearer ${apiKey}` },
      });
      res.json({ success: true, message: 'Groq API key is valid!' });
    } else if (provider === 'openai') {
      const OpenAI = require('openai').default;
      const openai = new OpenAI({ apiKey });
      await openai.models.list();
      res.json({ success: true, message: 'OpenAI API key is valid!' });
    } else {
      res.status(400).json({ success: false, message: 'Invalid provider' });
    }
  } catch (error: any) {
    res.status(400).json({ success: false, message: 'API key is invalid' });
  }
});

// Helper functions

function getConfig() {
  const envPath = path.join(__dirname, '../.env');
  if (!fs.existsSync(envPath)) {
    return {};
  }

  const envContent = fs.readFileSync(envPath, 'utf-8');
  const config: any = {};

  envContent.split('\n').forEach((line) => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const [key, ...valueParts] = trimmed.split('=');
      const value = valueParts.join('=').trim();
      config[key.trim()] = value;
    }
  });

  return config;
}

function getConfigSummary() {
  const config = getConfig();
  return {
    channel: config.TWITCH_CHANNEL || '',
    aiProvider: config.AI_PROVIDER || 'groq',
    botUsername: config.BOT_USERNAME || '',
    language: config.ORIGINAL_STREAM_LANGUAGE || 'en',
  };
}

function saveConfig(config: any) {
  const envContent = `# Twitch Configuration
TWITCH_CHANNEL=${config.twitchChannel}

# AI Provider Configuration
AI_PROVIDER=${config.aiProvider}

# AI API Keys
${config.aiProvider === 'groq' ? `GROQ_API_KEY=${config.groqApiKey}` : `OPENAI_API_KEY=${config.openaiApiKey}`}

# AI Configuration
ORIGINAL_STREAM_LANGUAGE=${config.language || 'en'}

# Timing Configuration
TRANSCRIPT_DURATION=${config.transcriptDuration || '30'}
MESSAGE_INTERVAL=${config.messageInterval || '5000'}

# Bot Configuration
BOT_USERNAME=${config.botUsername}
BOT_OAUTH_TOKEN=${config.botOauthToken}

# Logging Configuration
LOG_LEVEL=info
`;

  const envPath = path.join(__dirname, '../.env');
  fs.writeFileSync(envPath, envContent);
}

function loadBotConfig() {
  const channel = process.env.TWITCH_CHANNEL;
  const aiProvider = (process.env.AI_PROVIDER || 'groq').toLowerCase() as AIProvider;

  if (!channel) {
    throw new Error('TWITCH_CHANNEL is required');
  }

  let aiApiKey: string;
  if (aiProvider === 'groq') {
    if (!process.env.GROQ_API_KEY) {
      throw new Error('GROQ_API_KEY is required');
    }
    aiApiKey = process.env.GROQ_API_KEY;
  } else {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is required');
    }
    aiApiKey = process.env.OPENAI_API_KEY;
  }

  const bots: BotConfig[] = [];
  if (process.env.BOT_USERNAME && process.env.BOT_OAUTH_TOKEN) {
    bots.push({
      username: process.env.BOT_USERNAME,
      oauthToken: process.env.BOT_OAUTH_TOKEN,
      channels: [channel],
    });
  }

  if (bots.length === 0) {
    throw new Error('No bot credentials found');
  }

  return {
    channel,
    aiProvider,
    aiApiKey,
    transcriptDuration: parseInt(process.env.TRANSCRIPT_DURATION || '30'),
    messageInterval: parseInt(process.env.MESSAGE_INTERVAL || '5000'),
    originalLanguage: process.env.ORIGINAL_STREAM_LANGUAGE || 'en',
    bots,
  };
}

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nShutting down dashboard...');
  if (botInstance && botRunning) {
    await botInstance.stop();
  }
  server.close();
  process.exit(0);
});
