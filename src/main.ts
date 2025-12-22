import dotenv from 'dotenv';
import { AIService, AIProvider } from './ai';
import { TwitchBot, BotManager, BotConfig } from './bot';
import logger from './logger';

// Load environment variables
dotenv.config();

interface AppConfig {
  channel: string;
  aiProvider: AIProvider;
  aiApiKey: string;
  transcriptDuration: number;
  messageInterval: number;
  originalLanguage: string;
  bots: BotConfig[];
}

class TwitchAIViewers {
  private config: AppConfig;
  private aiService: AIService;
  private botManager: BotManager;
  private isRunning: boolean = false;
  private mainLoopInterval?: NodeJS.Timeout;

  constructor(config: AppConfig) {
    this.config = config;

    // Initialize AI service
    this.aiService = new AIService({
      provider: config.aiProvider,
      apiKey: config.aiApiKey,
      channelName: config.channel,
      transcriptDuration: config.transcriptDuration,
      originalLanguage: config.originalLanguage,
    });

    // Initialize bot manager
    this.botManager = new BotManager();

    // Add all bots to manager
    config.bots.forEach((botConfig) => {
      const bot = new TwitchBot(botConfig, config.messageInterval);
      this.botManager.addBot(bot);
    });
  }

  /**
   * Start the application
   */
  async start(): Promise<void> {
    try {
      logger.info('='.repeat(60));
      logger.info('Starting Twitch AI Viewers...');
      logger.info('='.repeat(60));
      logger.info(`Channel: ${this.config.channel}`);
      logger.info(`AI Provider: ${this.config.aiProvider.toUpperCase()}`);
      logger.info(`Number of bots: ${this.config.bots.length}`);
      logger.info(`Transcript duration: ${this.config.transcriptDuration}s`);
      logger.info(`Message interval: ${this.config.messageInterval}ms`);
      logger.info('='.repeat(60));

      // Connect all bots
      await this.botManager.connectAll();

      // Wait a bit for connections to stabilize
      await this.sleep(2000);

      // Check if any bots are connected
      const connectedCount = this.botManager.getConnectedCount();
      if (connectedCount === 0) {
        throw new Error('No bots connected successfully');
      }

      logger.info(`${connectedCount} bot(s) connected and ready`);

      // Start main loop
      this.isRunning = true;
      await this.mainLoop();

    } catch (error: any) {
      logger.error(`Failed to start application: ${error.message}`);
      await this.stop();
      process.exit(1);
    }
  }

  /**
   * Main application loop
   */
  private async mainLoop(): Promise<void> {
    logger.info('Starting main loop...');

    const runCycle = async () => {
      if (!this.isRunning) return;

      try {
        logger.info('--- New cycle ---');

        // Get current chat history
        const chatHistory = this.botManager.getChatHistory();

        // Process stream and generate message
        const message = await this.aiService.processStreamAndGenerateMessage(
          chatHistory
        );

        // Send message if generated
        if (message && message.trim().length > 0) {
          await this.botManager.sendMessage(message);
        } else {
          logger.info('No message generated, skipping send');
        }

      } catch (error: any) {
        logger.error(`Error in main loop cycle: ${error.message}`);
        // Continue running despite errors
      }
    };

    // Run first cycle immediately
    await runCycle();

    // Then run on interval
    const cycleInterval = this.config.transcriptDuration * 1000 + this.config.messageInterval + 5000;
    logger.info(`Next cycle in ${cycleInterval / 1000}s`);

    this.mainLoopInterval = setInterval(async () => {
      await runCycle();
      logger.info(`Next cycle in ${cycleInterval / 1000}s`);
    }, cycleInterval);
  }

  /**
   * Stop the application
   */
  async stop(): Promise<void> {
    logger.info('Stopping Twitch AI Viewers...');

    this.isRunning = false;

    if (this.mainLoopInterval) {
      clearInterval(this.mainLoopInterval);
    }

    await this.botManager.disconnectAll();
    logger.info('Application stopped');
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/**
 * Load configuration from environment variables
 */
function loadConfig(): AppConfig {
  // Check for Twitch channel
  if (!process.env.TWITCH_CHANNEL) {
    throw new Error('Missing required environment variable: TWITCH_CHANNEL');
  }

  // Determine AI provider
  const aiProvider = (process.env.AI_PROVIDER || 'groq').toLowerCase() as AIProvider;

  if (aiProvider !== 'groq' && aiProvider !== 'openai') {
    throw new Error(`Invalid AI_PROVIDER: ${aiProvider}. Must be 'groq' or 'openai'`);
  }

  // Get the appropriate API key based on provider
  let aiApiKey: string;
  if (aiProvider === 'groq') {
    if (!process.env.GROQ_API_KEY) {
      throw new Error('GROQ_API_KEY is required when AI_PROVIDER is groq');
    }
    aiApiKey = process.env.GROQ_API_KEY;
  } else {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is required when AI_PROVIDER is openai');
    }
    aiApiKey = process.env.OPENAI_API_KEY;
  }

  // Load bot configurations
  const bots: BotConfig[] = [];

  // Check for single bot or multiple bots
  if (process.env.BOT_USERNAME && process.env.BOT_OAUTH_TOKEN) {
    bots.push({
      username: process.env.BOT_USERNAME,
      oauthToken: process.env.BOT_OAUTH_TOKEN,
      channels: [process.env.TWITCH_CHANNEL!],
    });
  }

  // Check for numbered bots (BOT1_, BOT2_, etc.)
  for (let i = 1; i <= 10; i++) {
    const username = process.env[`BOT${i}_USERNAME`];
    const oauthToken = process.env[`BOT${i}_OAUTH_TOKEN`];

    if (username && oauthToken) {
      bots.push({
        username,
        oauthToken,
        channels: [process.env.TWITCH_CHANNEL!],
      });
    }
  }

  if (bots.length === 0) {
    throw new Error('No bot credentials found. Please set BOT_USERNAME and BOT_OAUTH_TOKEN or BOT1_USERNAME and BOT1_OAUTH_TOKEN');
  }

  return {
    channel: process.env.TWITCH_CHANNEL!,
    aiProvider,
    aiApiKey,
    transcriptDuration: parseInt(process.env.TRANSCRIPT_DURATION || '30'),
    messageInterval: parseInt(process.env.MESSAGE_INTERVAL || '5000'),
    originalLanguage: process.env.ORIGINAL_STREAM_LANGUAGE || 'en',
    bots,
  };
}

/**
 * Main entry point
 */
async function main() {
  try {
    // Load configuration
    const config = loadConfig();

    // Create and start application
    const app = new TwitchAIViewers(config);

    // Handle shutdown signals
    process.on('SIGINT', async () => {
      logger.info('\nReceived SIGINT signal');
      await app.stop();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      logger.info('\nReceived SIGTERM signal');
      await app.stop();
      process.exit(0);
    });

    // Start the application
    await app.start();

  } catch (error: any) {
    logger.error(`Fatal error: ${error.message}`);
    process.exit(1);
  }
}

// Run the application
if (require.main === module) {
  main();
}

export { TwitchAIViewers, loadConfig };
