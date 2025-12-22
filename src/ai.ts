import axios from 'axios';
import ffmpeg from 'fluent-ffmpeg';
import { createWriteStream, unlinkSync, existsSync, readFileSync } from 'fs';
import { join } from 'path';
import logger from './logger';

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

export class AIService {
  private groqApiKey: string;
  private groqApiUrl = 'https://api.groq.com/openai/v1';
  private streamUrl: string;
  private transcriptDuration: number;
  private originalLanguage: string;

  constructor(
    groqApiKey: string,
    channelName: string,
    transcriptDuration: number = 30,
    originalLanguage: string = 'en'
  ) {
    this.groqApiKey = groqApiKey;
    this.streamUrl = `https://twitch.tv/${channelName}`;
    this.transcriptDuration = transcriptDuration;
    this.originalLanguage = originalLanguage;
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
  async transcribeAudio(audioPath: string): Promise<TranscriptionResult> {
    try {
      if (!existsSync(audioPath)) {
        throw new Error(`Audio file not found: ${audioPath}`);
      }

      logger.info('Transcribing audio...');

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
            'Authorization': `Bearer ${this.groqApiKey}`,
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
   * Generates contextual chat messages based on transcript and context
   */
  async generateMessage(context: MessageGenerationContext): Promise<string> {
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
            'Authorization': `Bearer ${this.groqApiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );

      const message = response.data.choices[0]?.message?.content?.trim() || '';

      // Remove quotes if the AI wrapped the message in them
      const cleanedMessage = message.replace(/^["']|["']$/g, '');

      logger.info(`Generated message: "${cleanedMessage}"`);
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
