import tmi from 'tmi.js';
import logger from './logger';

export interface BotConfig {
  username: string;
  oauthToken: string;
  channels: string[];
}

export interface BotMessage {
  username: string;
  message: string;
  timestamp: Date;
}

export class TwitchBot {
  private client: tmi.Client;
  private channel: string;
  private chatHistory: BotMessage[] = [];
  private maxHistorySize: number = 50;
  private messageQueue: string[] = [];
  private isProcessingQueue: boolean = false;
  private messageInterval: number;

  constructor(config: BotConfig, messageInterval: number = 5000) {
    this.channel = config.channels[0];
    this.messageInterval = messageInterval;

    this.client = new tmi.Client({
      options: { debug: false },
      identity: {
        username: config.username,
        password: config.oauthToken,
      },
      channels: config.channels,
    });

    this.setupEventHandlers();
  }

  /**
   * Set up event handlers for the bot
   */
  private setupEventHandlers(): void {
    this.client.on('connected', (address, port) => {
      logger.info(`Bot ${this.client.getUsername()} connected to ${address}:${port}`);
    });

    this.client.on('disconnected', (reason) => {
      logger.warn(`Bot ${this.client.getUsername()} disconnected: ${reason}`);
    });

    this.client.on('message', (channel, tags, message, self) => {
      // Don't log our own messages
      if (self) return;

      // Add to chat history
      this.addToChatHistory({
        username: tags.username || 'anonymous',
        message: message,
        timestamp: new Date(),
      });
    });

    this.client.on('error' as any, (err: any) => {
      logger.error(`Bot error: ${err.message}`);
    });
  }

  /**
   * Connect the bot to Twitch
   */
  async connect(): Promise<void> {
    try {
      await this.client.connect();
      logger.info(`Bot ${this.client.getUsername()} successfully connected to channel: ${this.channel}`);
    } catch (error: any) {
      logger.error(`Failed to connect bot: ${error.message}`);
      throw error;
    }
  }

  /**
   * Disconnect the bot from Twitch
   */
  async disconnect(): Promise<void> {
    try {
      await this.client.disconnect();
      logger.info(`Bot ${this.client.getUsername()} disconnected`);
    } catch (error: any) {
      logger.error(`Failed to disconnect bot: ${error.message}`);
    }
  }

  /**
   * Add message to chat history
   */
  private addToChatHistory(botMessage: BotMessage): void {
    this.chatHistory.push(botMessage);

    // Keep history size manageable
    if (this.chatHistory.length > this.maxHistorySize) {
      this.chatHistory.shift();
    }
  }

  /**
   * Get recent chat history as strings
   */
  getChatHistory(): string[] {
    return this.chatHistory.map(
      (msg) => `${msg.username}: ${msg.message}`
    );
  }

  /**
   * Send a message to the channel
   */
  async sendMessage(message: string): Promise<void> {
    if (!message || message.trim().length === 0) {
      logger.warn('Attempted to send empty message, skipping');
      return;
    }

    this.messageQueue.push(message);
    this.processMessageQueue();
  }

  /**
   * Process message queue with rate limiting
   */
  private async processMessageQueue(): Promise<void> {
    if (this.isProcessingQueue || this.messageQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;

    while (this.messageQueue.length > 0) {
      const message = this.messageQueue.shift();
      if (!message) continue;

      try {
        await this.client.say(this.channel, message);
        logger.info(`[${this.client.getUsername()}] Sent: "${message}"`);

        // Add our own message to history
        this.addToChatHistory({
          username: this.client.getUsername() || 'bot',
          message: message,
          timestamp: new Date(),
        });

        // Wait before sending next message (rate limiting)
        if (this.messageQueue.length > 0) {
          await this.sleep(this.messageInterval);
        }
      } catch (error: any) {
        logger.error(`Failed to send message: ${error.message}`);
      }
    }

    this.isProcessingQueue = false;
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Get the bot username
   */
  getUsername(): string | null {
    return this.client.getUsername();
  }

  /**
   * Check if bot is connected
   */
  isConnected(): boolean {
    return this.client.readyState() === 'OPEN';
  }
}

export class BotManager {
  private bots: TwitchBot[] = [];
  private currentBotIndex: number = 0;

  /**
   * Add a bot to the manager
   */
  addBot(bot: TwitchBot): void {
    this.bots.push(bot);
    logger.info(`Added bot to manager. Total bots: ${this.bots.length}`);
  }

  /**
   * Connect all bots
   */
  async connectAll(): Promise<void> {
    logger.info(`Connecting ${this.bots.length} bot(s)...`);

    const connectionPromises = this.bots.map((bot, index) =>
      bot.connect().catch((err) => {
        logger.error(`Failed to connect bot ${index + 1}: ${err.message}`);
      })
    );

    await Promise.all(connectionPromises);
    logger.info('All bots connected');
  }

  /**
   * Disconnect all bots
   */
  async disconnectAll(): Promise<void> {
    logger.info('Disconnecting all bots...');

    const disconnectionPromises = this.bots.map((bot) =>
      bot.disconnect().catch((err) => {
        logger.error(`Failed to disconnect bot: ${err.message}`);
      })
    );

    await Promise.all(disconnectionPromises);
    logger.info('All bots disconnected');
  }

  /**
   * Get the next bot in rotation
   */
  getNextBot(): TwitchBot | null {
    if (this.bots.length === 0) {
      logger.error('No bots available');
      return null;
    }

    const bot = this.bots[this.currentBotIndex];
    this.currentBotIndex = (this.currentBotIndex + 1) % this.bots.length;

    return bot;
  }

  /**
   * Send a message using the next bot in rotation
   */
  async sendMessage(message: string): Promise<void> {
    const bot = this.getNextBot();
    if (bot) {
      await bot.sendMessage(message);
    }
  }

  /**
   * Get aggregated chat history from all bots
   */
  getChatHistory(): string[] {
    // Get history from the first bot (they all listen to the same channel)
    if (this.bots.length > 0) {
      return this.bots[0].getChatHistory();
    }
    return [];
  }

  /**
   * Get number of connected bots
   */
  getConnectedCount(): number {
    return this.bots.filter((bot) => bot.isConnected()).length;
  }

  /**
   * Get all bots
   */
  getBots(): TwitchBot[] {
    return this.bots;
  }
}

export default { TwitchBot, BotManager };
