#!/usr/bin/env node

const readline = require('readline');
const fs = require('fs');
const { execSync } = require('child_process');
const path = require('path');

// Colors for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
};

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

// Promisify readline question
function question(query) {
  return new Promise((resolve) => rl.question(query, resolve));
}

// Print colored message
function print(message, color = 'reset') {
  console.log(colors[color] + message + colors.reset);
}

// Print header
function printHeader(text) {
  const line = '='.repeat(60);
  print('\n' + line, 'cyan');
  print(text, 'bright');
  print(line, 'cyan');
  console.log();
}

// Check if command exists
function commandExists(command) {
  try {
    execSync(`${command} --version`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

// Main setup function
async function setup() {
  print('\n🎮 Welcome to Twitch AI Viewers Setup Wizard! 🎮\n', 'bright');
  print('This wizard will help you set up everything automatically.\n', 'cyan');
  print('Press Ctrl+C at any time to cancel.\n', 'yellow');

  await question('Press Enter to start... ');

  const config = {};

  // Step 1: Check prerequisites
  printHeader('Step 1: Checking Prerequisites');

  print('Checking Node.js... ', 'blue');
  if (commandExists('node')) {
    const nodeVersion = execSync('node --version').toString().trim();
    print(`✓ Node.js ${nodeVersion} found!`, 'green');
  } else {
    print('✗ Node.js not found!', 'red');
    print('\nPlease install Node.js from https://nodejs.org first.', 'yellow');
    process.exit(1);
  }

  print('\nChecking FFmpeg... ', 'blue');
  if (commandExists('ffmpeg')) {
    print('✓ FFmpeg found!', 'green');
  } else {
    print('⚠ FFmpeg not found!', 'yellow');
    print('\nFFmpeg is required for audio capture.', 'yellow');
    print('Installation instructions:', 'cyan');
    print('  macOS: brew install ffmpeg', 'white');
    print('  Ubuntu: sudo apt install ffmpeg', 'white');
    print('  Windows: Download from ffmpeg.org\n', 'white');

    const continueAnyway = await question('Continue anyway? (y/n): ');
    if (continueAnyway.toLowerCase() !== 'y') {
      print('\nSetup cancelled. Please install FFmpeg and try again.', 'yellow');
      rl.close();
      return;
    }
  }

  // Step 2: Twitch Configuration
  printHeader('Step 2: Twitch Configuration');

  print('Enter your Twitch channel name (the channel you stream on):', 'cyan');
  print('Example: If your stream is twitch.tv/coolstreamer, enter: coolstreamer\n', 'yellow');
  config.TWITCH_CHANNEL = await question('Channel name: ');

  // Step 3: AI Provider Selection
  printHeader('Step 3: Choose Your AI Provider');

  print('Choose your AI provider:', 'cyan');
  print('1. Groq (FREE, recommended for beginners)', 'green');
  print('2. OpenAI (Paid, uses ChatGPT)\n', 'blue');

  let providerChoice = await question('Enter 1 or 2: ');
  while (providerChoice !== '1' && providerChoice !== '2') {
    print('Please enter 1 or 2', 'red');
    providerChoice = await question('Enter 1 or 2: ');
  }

  if (providerChoice === '1') {
    config.AI_PROVIDER = 'groq';
    printHeader('Step 4: Get Your Groq API Key');

    print('Let\'s get your FREE Groq API key!\n', 'cyan');
    print('1. Open your browser and go to: console.groq.com', 'yellow');
    print('2. Sign up for a free account', 'yellow');
    print('3. Click "API Keys" on the left sidebar', 'yellow');
    print('4. Click "Create API Key"', 'yellow');
    print('5. Copy the key and paste it below\n', 'yellow');

    const openBrowser = await question('Want me to open the browser for you? (y/n): ');
    if (openBrowser.toLowerCase() === 'y') {
      try {
        const open = require('open');
        await open('https://console.groq.com/');
        print('✓ Browser opened!', 'green');
      } catch {
        const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
        try {
          execSync(`${command} https://console.groq.com/`);
          print('✓ Browser opened!', 'green');
        } catch {
          print('Could not open browser automatically. Please open it manually.', 'yellow');
        }
      }
    }

    print('\nPaste your Groq API key here:', 'cyan');
    config.GROQ_API_KEY = await question('API Key: ');
    while (!config.GROQ_API_KEY || config.GROQ_API_KEY.trim().length < 10) {
      print('API key seems too short. Please try again.', 'red');
      config.GROQ_API_KEY = await question('API Key: ');
    }
  } else {
    config.AI_PROVIDER = 'openai';
    printHeader('Step 4: Get Your OpenAI API Key');

    print('Let\'s get your OpenAI API key!\n', 'cyan');
    print('1. Open your browser and go to: platform.openai.com', 'yellow');
    print('2. Sign up and add billing/credits to your account', 'yellow');
    print('3. Go to "API Keys" section', 'yellow');
    print('4. Click "Create new secret key"', 'yellow');
    print('5. Copy the key and paste it below\n', 'yellow');

    const openBrowser = await question('Want me to open the browser for you? (y/n): ');
    if (openBrowser.toLowerCase() === 'y') {
      try {
        const open = require('open');
        await open('https://platform.openai.com/api-keys');
        print('✓ Browser opened!', 'green');
      } catch {
        const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
        try {
          execSync(`${command} https://platform.openai.com/api-keys`);
          print('✓ Browser opened!', 'green');
        } catch {
          print('Could not open browser automatically. Please open it manually.', 'yellow');
        }
      }
    }

    print('\nPaste your OpenAI API key here:', 'cyan');
    config.OPENAI_API_KEY = await question('API Key: ');
    while (!config.OPENAI_API_KEY || config.OPENAI_API_KEY.trim().length < 10) {
      print('API key seems too short. Please try again.', 'red');
      config.OPENAI_API_KEY = await question('API Key: ');
    }
  }

  // Step 5: Bot Configuration
  printHeader('Step 5: Twitch Bot Account');

  print('Now let\'s set up your Twitch bot account.\n', 'cyan');
  print('If you haven\'t created a bot account yet:', 'yellow');
  print('1. Go to twitch.tv and create a NEW account', 'yellow');
  print('2. Give it a name like "YourNameBot" or "ChatHelper123"\n', 'yellow');

  print('Enter your bot\'s Twitch username:', 'cyan');
  config.BOT_USERNAME = await question('Bot username: ');

  printHeader('Step 6: Get Bot OAuth Token');

  print('Now we need to get your bot\'s OAuth token.\n', 'cyan');
  print('1. Open your browser and go to: twitchapps.com/tmi', 'yellow');
  print('2. Click "Connect"', 'yellow');
  print('3. LOG IN WITH YOUR BOT ACCOUNT (not your main account!)', 'yellow');
  print('4. Copy the OAuth token (starts with "oauth:")\n', 'yellow');

  const openOAuth = await question('Want me to open the browser for you? (y/n): ');
  if (openOAuth.toLowerCase() === 'y') {
    try {
      const open = require('open');
      await open('https://twitchapps.com/tmi/');
      print('✓ Browser opened!', 'green');
    } catch {
      const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
      try {
        execSync(`${command} https://twitchapps.com/tmi/`);
        print('✓ Browser opened!', 'green');
      } catch {
        print('Could not open browser automatically. Please open it manually.', 'yellow');
      }
    }
  }

  print('\nPaste your OAuth token here:', 'cyan');
  config.BOT_OAUTH_TOKEN = await question('OAuth token: ');
  while (!config.BOT_OAUTH_TOKEN || !config.BOT_OAUTH_TOKEN.startsWith('oauth:')) {
    print('OAuth token should start with "oauth:". Please try again.', 'red');
    config.BOT_OAUTH_TOKEN = await question('OAuth token: ');
  }

  // Step 7: Optional Settings
  printHeader('Step 7: Optional Settings');

  print('Stream language (default: en for English):', 'cyan');
  print('Common codes: en, es, fr, de, pt, ja, ko, zh\n', 'yellow');
  const lang = await question('Language code (press Enter for "en"): ');
  config.ORIGINAL_STREAM_LANGUAGE = lang || 'en';

  print('\nHow many seconds of audio to capture at a time? (default: 30)', 'cyan');
  const duration = await question('Seconds (press Enter for 30): ');
  config.TRANSCRIPT_DURATION = duration || '30';

  print('\nHow many milliseconds between messages? (default: 5000 = 5 seconds)', 'cyan');
  const interval = await question('Milliseconds (press Enter for 5000): ');
  config.MESSAGE_INTERVAL = interval || '5000';

  config.LOG_LEVEL = 'info';

  // Step 8: Create .env file
  printHeader('Step 8: Creating Configuration File');

  const envContent = `# Twitch Configuration
TWITCH_CHANNEL=${config.TWITCH_CHANNEL}

# AI Provider Configuration
AI_PROVIDER=${config.AI_PROVIDER}

# AI API Keys
${config.AI_PROVIDER === 'groq' ? `GROQ_API_KEY=${config.GROQ_API_KEY}` : `OPENAI_API_KEY=${config.OPENAI_API_KEY}`}

# AI Configuration
ORIGINAL_STREAM_LANGUAGE=${config.ORIGINAL_STREAM_LANGUAGE}

# Timing Configuration
TRANSCRIPT_DURATION=${config.TRANSCRIPT_DURATION}
MESSAGE_INTERVAL=${config.MESSAGE_INTERVAL}

# Bot Configuration
BOT_USERNAME=${config.BOT_USERNAME}
BOT_OAUTH_TOKEN=${config.BOT_OAUTH_TOKEN}

# Logging Configuration
LOG_LEVEL=${config.LOG_LEVEL}
`;

  fs.writeFileSync('.env', envContent);
  print('✓ Configuration file created successfully!', 'green');

  // Step 9: Install dependencies
  printHeader('Step 9: Install Dependencies');

  print('Do you want to install the required packages now?', 'cyan');
  print('(This will run "npm install")\n', 'yellow');
  const install = await question('Install now? (y/n): ');

  if (install.toLowerCase() === 'y') {
    print('\nInstalling packages... This may take a few minutes.\n', 'blue');
    try {
      execSync('npm install', { stdio: 'inherit' });
      print('\n✓ Packages installed successfully!', 'green');
    } catch (error) {
      print('\n✗ Installation failed. You can try running "npm install" manually later.', 'red');
    }
  } else {
    print('\nSkipped. Remember to run "npm install" before starting the app!', 'yellow');
  }

  // Step 10: Build
  printHeader('Step 10: Build Project');

  print('Do you want to build the project now?', 'cyan');
  print('(This will run "npm run build")\n', 'yellow');
  const build = await question('Build now? (y/n): ');

  if (build.toLowerCase() === 'y') {
    print('\nBuilding project...\n', 'blue');
    try {
      execSync('npm run build', { stdio: 'inherit' });
      print('\n✓ Project built successfully!', 'green');
    } catch (error) {
      print('\n✗ Build failed. You can try running "npm run build" manually later.', 'red');
    }
  }

  // Final step: Summary
  printHeader('🎉 Setup Complete! 🎉');

  print('Your Twitch AI Viewers is ready to go!\n', 'green');
  print('Configuration Summary:', 'cyan');
  print(`  Channel: ${config.TWITCH_CHANNEL}`, 'white');
  print(`  AI Provider: ${config.AI_PROVIDER.toUpperCase()}`, 'white');
  print(`  Bot Username: ${config.BOT_USERNAME}`, 'white');
  print(`  Language: ${config.ORIGINAL_STREAM_LANGUAGE}`, 'white');

  print('\n📝 Next Steps:', 'cyan');
  print('  1. Start your Twitch stream', 'yellow');
  print('  2. Run: npm start', 'yellow');
  print('  3. Watch your bot chat in your stream!', 'yellow');
  print('  4. Press Ctrl+C to stop the bot when done\n', 'yellow');

  print('To start the bot now, run:', 'cyan');
  print('  npm start\n', 'bright');

  print('Need help? Check the README.md file or visit the GitHub repo!\n', 'blue');

  rl.close();
}

// Run setup
setup().catch((error) => {
  print('\n✗ Setup failed: ' + error.message, 'red');
  rl.close();
  process.exit(1);
});
