import axios from 'axios';
import OpenAI from 'openai';
import ffmpeg from 'fluent-ffmpeg';
import { createWriteStream, unlinkSync, existsSync, readFileSync, createReadStream } from 'fs';
import { join } from 'path';
import logger from './logger';

export type AIProvider = 'groq' | 'openai';

export interface TranscriptionResult {
  text: string;
  language: string;
}

export interface MessageGenerationContext {
  transcript: string;
  chatHistory: string[];
  channelName: string;
  gameName?: string;
}

export interface AIServiceConfig {
  provider: AIProvider;
  apiKey: string;
  channelName: string;
  transcriptDuration?: number;
  originalLanguage?: string;
}

export class AIService {
  private provider: AIProvider;
  private apiKey: string;
  private groqApiUrl = 'https://api.groq.com/openai/v1';
  private openaiClient?: OpenAI;
  private streamUrl: string;
  private transcriptDuration: number;
  private originalLanguage: string;

  constructor(config: AIServiceConfig) {
    this.provider = config.provider;
    this.apiKey = config.apiKey;
    this.streamUrl = `https://twitch.tv/${config.channelName}`;
    this.transcriptDuration = config.transcriptDuration || 30;
    this.originalLanguage = config.originalLanguage || 'en';

    // Initialize OpenAI client if using OpenAI
    if (this.provider === 'openai') {
      this.openaiClient = new OpenAI({
        apiKey: this.apiKey,
      });
    }

    logger.info(`AI Service initialized with provider: ${this.provider}`);
  }

  /**
   * Captures audio from Twitch stream and saves it as MP3
   */
  async captureStreamAudio(outputPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      logger.info(`Capturing ${this.transcriptDuration}s of audio from stream...`);

      const audioStream = createWriteStream(outputPath);

      ffmpeg(this.streamUrl)
        .inputOptions([
          '-analyzeduration', '10M',
          '-probesize', '10M',
          '-thread_queue_size', '512'
        ])
        .outputOptions([
          '-vn', // No video
          '-acodec', 'libmp3lame', // MP3 codec
          '-ar', '16000', // 16kHz sample rate (optimal for speech)
          '-ac', '1', // Mono audio
          '-b:a', '64k', // 64kbps bitrate
          '-af', 'highpass=f=200,lowpass=f=3000,volume=2.0' // Noise reduction
        ])
        .format('mp3')
        .duration(this.transcriptDuration)
        .on('start', (commandLine) => {
          logger.debug(`FFmpeg command: ${commandLine}`);
        })
        .on('progress', (progress) => {
          if (progress.percent) {
            logger.debug(`Processing: ${progress.percent.toFixed(1)}% done`);
          }
        })
        .on('end', () => {
          logger.info('Audio capture completed');
          audioStream.end();
          resolve();
        })
        .on('error', (err) => {
          logger.error(`FFmpeg error: ${err.message}`);
          audioStream.end();
          reject(err);
        })
        .pipe(audioStream);
    });
  }

  /**
   * Transcribes audio file using Groq's Whisper API
   */
  private async transcribeAudioGroq(audioPath: string): Promise<TranscriptionResult> {
    try {
      if (!existsSync(audioPath)) {
        throw new Error(`Audio file not found: ${audioPath}`);
      }

      logger.info('Transcribing audio with Groq...');

      const audioBuffer = readFileSync(audioPath);
      const FormData = require('form-data');
      const formData = new FormData();

      formData.append('file', audioBuffer, {
        filename: 'audio.mp3',
        contentType: 'audio/mpeg',
      });
      formData.append('model', 'whisper-large-v3');
      formData.append('language', this.originalLanguage);
      formData.append('response_format', 'json');

      const response = await axios.post(
        `${this.groqApiUrl}/audio/transcriptions`,
        formData,
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            ...formData.getHeaders(),
          },
        }
      );

      const transcription = response.data.text || '';
      logger.info(`Transcription: "${transcription}"`);

      return {
        text: transcription,
        language: response.data.language || this.originalLanguage,
      };
    } catch (error: any) {
      if (error.response) {
        logger.error(`Groq API error: ${error.response.status} - ${JSON.stringify(error.response.data)}`);
      } else {
        logger.error(`Transcription error: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Transcribes audio file using OpenAI's Whisper API
   */
  private async transcribeAudioOpenAI(audioPath: string): Promise<TranscriptionResult> {
    try {
      if (!existsSync(audioPath)) {
        throw new Error(`Audio file not found: ${audioPath}`);
      }

      if (!this.openaiClient) {
        throw new Error('OpenAI client not initialized');
      }

      logger.info('Transcribing audio with OpenAI...');

      const transcription = await this.openaiClient.audio.transcriptions.create({
        file: createReadStream(audioPath),
        model: 'whisper-1',
        language: this.originalLanguage,
        response_format: 'json',
      });

      const text = transcription.text || '';
      logger.info(`Transcription: "${text}"`);

      return {
        text: text,
        language: this.originalLanguage,
      };
    } catch (error: any) {
      logger.error(`OpenAI transcription error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Transcribes audio file using the configured provider
   */
  async transcribeAudio(audioPath: string): Promise<TranscriptionResult> {
    if (this.provider === 'groq') {
      return this.transcribeAudioGroq(audioPath);
    } else {
      return this.transcribeAudioOpenAI(audioPath);
    }
  }

  /**
   * Generates contextual chat messages using Groq
   */
  private async generateMessageGroq(context: MessageGenerationContext): Promise<string> {
    try {
      const { transcript, chatHistory, channelName, gameName } = context;

      if (!transcript || transcript.trim().length === 0) {
        logger.warn('Empty transcript, skipping message generation');
        return '';
      }

      const systemPrompt = `You are an engaged viewer watching ${channelName}'s Twitch stream${gameName ? ` playing ${gameName}` : ''}.
Your goal is to generate natural, context-aware chat messages that feel authentic.

Guidelines:
- Keep messages brief (10-40 characters typically)
- React naturally to what's happening in the stream
- Use casual language and appropriate emojis occasionally
- Don't be overly repetitive
- Be supportive and positive
- Match the energy of the stream
- Don't always ask questions; sometimes just react or comment
- Avoid being too formal or robotic

Recent chat context:
${chatHistory.slice(-5).join('\n') || 'No recent chat history'}

Current stream content: "${transcript}"`;

      const response = await axios.post(
        `${this.groqApiUrl}/chat/completions`,
        {
          model: 'mixtral-8x7b-32768',
          messages: [
            {
              role: 'system',
              content: systemPrompt,
            },
            {
              role: 'user',
              content: 'Generate a single, natural chat message based on what you just heard.',
            },
          ],
          temperature: 0.9,
          max_tokens: 100,
          top_p: 1,
          stream: false,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );

      const message = response.data.choices[0]?.message?.content?.trim() || '';

      // Remove quotes if the AI wrapped the message in them
      const cleanedMessage = message.replace(/^["']|["']$/g, '');

      logger.info(`Generated message (Groq): "${cleanedMessage}"`);
      return cleanedMessage;
    } catch (error: any) {
      if (error.response) {
        logger.error(`Groq API error: ${error.response.status} - ${JSON.stringify(error.response.data)}`);
      } else {
        logger.error(`Message generation error: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Generates contextual chat messages using OpenAI
   */
  private async generateMessageOpenAI(context: MessageGenerationContext): Promise<string> {
    try {
      const { transcript, chatHistory, channelName, gameName } = context;

      if (!transcript || transcript.trim().length === 0) {
        logger.warn('Empty transcript, skipping message generation');
        return '';
      }

      if (!this.openaiClient) {
        throw new Error('OpenAI client not initialized');
      }

      const systemPrompt = `You are an engaged viewer watching ${channelName}'s Twitch stream${gameName ? ` playing ${gameName}` : ''}.
Your goal is to generate natural, context-aware chat messages that feel authentic.

Guidelines:
- Keep messages brief (10-40 characters typically)
- React naturally to what's happening in the stream
- Use casual language and appropriate emojis occasionally
- Don't be overly repetitive
- Be supportive and positive
- Match the energy of the stream
- Don't always ask questions; sometimes just react or comment
- Avoid being too formal or robotic

Recent chat context:
${chatHistory.slice(-5).join('\n') || 'No recent chat history'}

Current stream content: "${transcript}"`;

      const completion = await this.openaiClient.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: systemPrompt,
          },
          {
            role: 'user',
            content: 'Generate a single, natural chat message based on what you just heard.',
          },
        ],
        temperature: 0.9,
        max_tokens: 100,
        top_p: 1,
      });

      const message = completion.choices[0]?.message?.content?.trim() || '';

      // Remove quotes if the AI wrapped the message in them
      const cleanedMessage = message.replace(/^["']|["']$/g, '');

      logger.info(`Generated message (OpenAI): "${cleanedMessage}"`);
      return cleanedMessage;
    } catch (error: any) {
      logger.error(`OpenAI message generation error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Generates contextual chat messages based on transcript and context
   */
  async generateMessage(context: MessageGenerationContext): Promise<string> {
    if (this.provider === 'groq') {
      return this.generateMessageGroq(context);
    } else {
      return this.generateMessageOpenAI(context);
    }
  }

  /**
   * Full workflow: capture audio, transcribe, and generate message
   */
  async processStreamAndGenerateMessage(
    chatHistory: string[],
    gameName?: string
  ): Promise<string> {
    const audioPath = join(process.cwd(), `audio_${Date.now()}.mp3`);

    try {
      // Capture audio
      await this.captureStreamAudio(audioPath);

      // Transcribe
      const transcription = await this.transcribeAudio(audioPath);

      // Generate message
      const message = await this.generateMessage({
        transcript: transcription.text,
        chatHistory,
        channelName: this.streamUrl.split('/').pop() || '',
        gameName,
      });

      return message;
    } catch (error: any) {
      logger.error(`Stream processing error: ${error.message}`);
      throw error;
    } finally {
      // Cleanup audio file
      if (existsSync(audioPath)) {
        try {
          unlinkSync(audioPath);
          logger.debug(`Cleaned up audio file: ${audioPath}`);
        } catch (err: any) {
          logger.warn(`Failed to delete audio file: ${err.message}`);
        }
      }
    }
  }
}

export default AIService;
