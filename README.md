# Twitch AI Viewers

AI-powered virtual viewers for Twitch streamers with intelligent, context-aware chat interactions.

## Overview

Twitch AI Viewers is a Node.js/TypeScript application that provides intelligent virtual viewers for Twitch streams. The system captures real-time audio from your stream, transcribes it using AI, and generates natural, context-aware chat messages that feel authentic and engaging.

Perfect for:
- New streamers building initial audiences
- Small streaming communities seeking engagement
- Content creators testing new material
- Language learners practicing in different languages

## 🖥️ Web Dashboard (Easiest Way!)

**NEW!** We now have a beautiful web dashboard that makes everything super easy!

```bash
# Clone and install
git clone https://github.com/gregorycnboyd/twitch-viewers.git
cd twitch-viewers
npm install

# Start the web dashboard
npm run ui
```

Then open **http://localhost:3000** in your browser!

The dashboard lets you:
- ✅ Configure everything through an easy web form
- ✅ Start/stop the bot with one click
- ✅ See real-time stats and activity logs
- ✅ Test your API keys instantly
- ✅ No command line knowledge needed!

**This is the recommended way for beginners!**

---

## 🚀 Quick Start (Command Line Setup)

**Want to skip the manual setup? Use our automated wizard!**

```bash
# Clone the repository
git clone https://github.com/gregorycnboyd/twitch-viewers.git
cd twitch-viewers

# Install dependencies
npm install

# Run the setup wizard (it will guide you through everything!)
npm run setup

# Once setup is complete, start the bot
npm start
```

The setup wizard will:
- ✅ Check if you have everything installed
- ✅ Guide you to get your API keys
- ✅ Help you set up your Twitch bot account
- ✅ Create your configuration file automatically
- ✅ Offer to install and build everything for you

**That's it!** Just answer the questions and you're ready to go!

---

## Features

### Audio Processing
- Real-time voice capture with FFmpeg
- Automatic format conversion to optimal settings
- Noise reduction and audio enhancement
- Configurable capture duration

### AI Integration
- **Dual AI Provider Support**: Choose between Groq or OpenAI (ChatGPT)
- Smart transcription via Whisper API
- Multi-language support
- Context-aware message generation with GPT models
- Natural conversation flow

### Chat Interaction
- Natural response generation
- Emoji support for expressive messages
- Anti-spam rate limiting
- Multi-bot support for distributed messaging
- Chat history tracking

### Configuration
- Flexible environment-based settings
- Choice of AI provider (Groq or OpenAI)
- Support for single or multiple bot accounts
- Customizable timing and language settings
- Easy setup process

## Prerequisites

- **Node.js** version 14 or higher
- **FFmpeg** installed on your system
- **Twitch Developer Account** for API access
- **AI API Key** - Choose one:
  - **Groq API Key** (recommended - free tier available, faster)
  - **OpenAI API Key** (ChatGPT - requires paid account)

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

### Choosing Your AI Provider

The application supports two AI providers:

**Groq (Recommended for beginners)**
- Free tier available with generous limits
- Fast inference speeds
- Uses Whisper for transcription and Mixtral for chat
- Great for testing and development

**OpenAI (ChatGPT)**
- Requires paid OpenAI account
- Uses Whisper-1 for transcription and GPT-4o-mini for chat
- High-quality, natural responses
- More expensive but excellent quality

### Required Environment Variables

Edit your `.env` file with the following settings:

```env
# Twitch Configuration
TWITCH_CHANNEL=your_channel_name

# AI Provider (choose 'groq' or 'openai')
AI_PROVIDER=groq

# AI API Keys (set the one matching your provider)
GROQ_API_KEY=your_groq_api_key_here
# OPENAI_API_KEY=your_openai_api_key_here

# AI Configuration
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

#### Groq API Key (Option 1)

1. Sign up at [Groq Console](https://console.groq.com/)
2. Create a new API key
3. Set `AI_PROVIDER=groq` in your `.env` file
4. Add your key as `GROQ_API_KEY` in `.env`

#### OpenAI API Key (Option 2)

1. Sign up at [OpenAI Platform](https://platform.openai.com/)
2. Add credits to your account (required for API usage)
3. Create a new API key
4. Set `AI_PROVIDER=openai` in your `.env` file
5. Add your key as `OPENAI_API_KEY` in `.env`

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
| `AI_PROVIDER` | `groq` | AI provider to use: `groq` or `openai` |
| `GROQ_API_KEY` | - | Your Groq API key (required if using Groq) |
| `OPENAI_API_KEY` | - | Your OpenAI API key (required if using OpenAI) |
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
2. **Transcription**: Audio is processed and transcribed to text using Whisper AI (via Groq or OpenAI)
3. **Context Analysis**: The AI analyzes the transcribed content along with recent chat history
4. **Message Generation**: Natural, context-aware messages are generated using AI (Mixtral for Groq, GPT-4o-mini for OpenAI)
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

### AI API Error
```
Error: Groq API error: 401
Error: OpenAI API error
```
**Solution**: Check that your API key is valid and has not expired. Ensure you're using the correct key for your configured `AI_PROVIDER`

### No Audio Captured
**Solution**: Ensure your stream is live and publicly accessible

## API Rate Limits

- **Twitch**: Bots can send ~20 messages per 30 seconds
- **Groq**: Check your plan limits at [Groq Console](https://console.groq.com/)
- **OpenAI**: Check your usage and limits at [OpenAI Platform](https://platform.openai.com/usage)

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
- AI powered by [Groq](https://groq.com/) and [OpenAI](https://openai.com/)
- Audio processing with [FFmpeg](https://ffmpeg.org/)
- TypeScript and Node.js runtime

---

Made with ❤️ for the Twitch streaming community
