# Twitch AI Viewers

AI-powered virtual viewers for Twitch streamers with intelligent, context-aware chat interactions.

## Overview

Twitch AI Viewers is a Node.js/TypeScript application that provides intelligent virtual viewers for Twitch streams. The system captures real-time audio from your stream, transcribes it using AI, and generates natural, context-aware chat messages that feel authentic and engaging.

Perfect for:
- New streamers building initial audiences
- Small streaming communities seeking engagement
- Content creators testing new material
- Language learners practicing in different languages

## Features

### Audio Processing
- Real-time voice capture with FFmpeg
- Automatic format conversion to optimal settings
- Noise reduction and audio enhancement
- Configurable capture duration

### AI Integration
- Smart transcription via Whisper (Groq API)
- Multi-language support
- Context-aware message generation
- Natural conversation flow

### Chat Interaction
- Natural response generation
- Emoji support for expressive messages
- Anti-spam rate limiting
- Multi-bot support for distributed messaging
- Chat history tracking

### Configuration
- Flexible environment-based settings
- Support for single or multiple bot accounts
- Customizable timing and language settings
- Easy setup process

## Prerequisites

- **Node.js** version 14 or higher
- **FFmpeg** installed on your system
- **Twitch Developer Account** for API access
- **Groq API Key** for AI services

### Installing FFmpeg

**macOS:**
```bash
brew install ffmpeg
```

**Ubuntu/Debian:**
```bash
sudo apt update
sudo apt install ffmpeg
```

**Windows:**
Download from [ffmpeg.org](https://ffmpeg.org/download.html) and add to PATH

## Installation

1. Clone the repository:
```bash
git clone https://github.com/gsilvamartin/twitch-ai-viewers.git
cd twitch-ai-viewers
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file based on `.env.example`:
```bash
cp .env.example .env
```

4. Configure your `.env` file with the required credentials (see Configuration section below)

## Configuration

### Required Environment Variables

Edit your `.env` file with the following settings:

```env
# Twitch Configuration
TWITCH_CHANNEL=your_channel_name

# AI Configuration
GROQ_API_KEY=your_groq_api_key_here
ORIGINAL_STREAM_LANGUAGE=en

# Timing Configuration
TRANSCRIPT_DURATION=30
MESSAGE_INTERVAL=5000

# Bot Configuration (choose one option)
```

### Getting Your Credentials

#### Twitch Bot Credentials

1. Go to [Twitch Developer Console](https://dev.twitch.tv/console)
2. Register a new application
3. Get your OAuth token from [Twitch Chat OAuth Password Generator](https://twitchapps.com/tmi/)

#### Groq API Key

1. Sign up at [Groq Console](https://console.groq.com/)
2. Create a new API key
3. Copy the key to your `.env` file

### Bot Configuration Options

**Option 1: Single Bot**
```env
BOT_USERNAME=your_bot_username
BOT_OAUTH_TOKEN=oauth:your_oauth_token_here
```

**Option 2: Multiple Bots** (for distributed messaging)
```env
BOT1_USERNAME=bot1_username
BOT1_OAUTH_TOKEN=oauth:bot1_oauth_token
BOT2_USERNAME=bot2_username
BOT2_OAUTH_TOKEN=oauth:bot2_oauth_token
BOT3_USERNAME=bot3_username
BOT3_OAUTH_TOKEN=oauth:bot3_oauth_token
```

### Configuration Parameters

| Parameter | Default | Description |
|-----------|---------|-------------|
| `TWITCH_CHANNEL` | - | Your Twitch channel name (required) |
| `GROQ_API_KEY` | - | Your Groq API key (required) |
| `ORIGINAL_STREAM_LANGUAGE` | `en` | Stream language code (en, es, fr, etc.) |
| `TRANSCRIPT_DURATION` | `30` | Audio capture duration in seconds |
| `MESSAGE_INTERVAL` | `5000` | Delay between messages in milliseconds |
| `LOG_LEVEL` | `info` | Logging level (debug, info, warn, error) |

## Usage

### Development Mode

Run with auto-reload:
```bash
npm run dev
```

### Production Mode

Build and run:
```bash
npm run build
npm start
```

### Stopping the Application

Press `Ctrl+C` to gracefully shutdown the application.

## How It Works

1. **Audio Capture**: The system connects to your Twitch stream and captures audio segments using FFmpeg
2. **Transcription**: Audio is processed and transcribed to text using Whisper AI via Groq API
3. **Context Analysis**: The AI analyzes the transcribed content along with recent chat history
4. **Message Generation**: Natural, context-aware messages are generated based on the stream content
5. **Chat Delivery**: Messages are sent to Twitch chat through bot accounts with rate limiting

## Project Structure

```
twitch-ai-viewers/
├── src/
│   ├── main.ts      # Application entry point
│   ├── bot.ts       # Twitch bot logic and manager
│   ├── ai.ts        # AI service for transcription and generation
│   └── logger.ts    # Logging utility
├── .env.example     # Environment variables template
├── .gitignore       # Git ignore rules
├── package.json     # Project dependencies
├── tsconfig.json    # TypeScript configuration
└── README.md        # This file
```

## Troubleshooting

### FFmpeg Not Found
```
Error: FFmpeg not found
```
**Solution**: Install FFmpeg and ensure it's in your system PATH

### Bot Connection Failed
```
Error: Failed to connect bot
```
**Solution**: Verify your OAuth token is correct and starts with `oauth:`

### Groq API Error
```
Error: Groq API error: 401
```
**Solution**: Check that your Groq API key is valid and has not expired

### No Audio Captured
**Solution**: Ensure your stream is live and publicly accessible

## API Rate Limits

- **Twitch**: Bots can send ~20 messages per 30 seconds
- **Groq**: Check your plan limits at [Groq Console](https://console.groq.com/)

The application includes built-in rate limiting to stay within these limits.

## Contributing

Contributions are welcome! Here's how:

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Disclaimer

This tool is for educational and testing purposes. Always comply with Twitch's Terms of Service and Community Guidelines. Use responsibly and ensure your bot usage follows platform rules.

## Support

For issues and questions:
- Open an issue on GitHub
- Check existing issues for solutions
- Review the Troubleshooting section above

## Acknowledgments

- Built with [tmi.js](https://github.com/tmijs/tmi.js) for Twitch chat
- Powered by [Groq](https://groq.com/) for AI services
- Audio processing with [FFmpeg](https://ffmpeg.org/)

---

Made with ❤️ for the Twitch streaming community
