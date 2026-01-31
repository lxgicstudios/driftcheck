#!/usr/bin/env node

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as readline from 'readline';

const CONFIG_DIR = path.join(os.homedir(), '.driftcheck');
const SESSIONS_FILE = path.join(CONFIG_DIR, 'sessions.json');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

interface CheckIn {
  time: string;
  onTask: boolean;
  note?: string;
}

interface Session {
  id: string;
  task: string;
  started: string;
  ended?: string;
  checkIns: CheckIn[];
  focusScore?: number;
}

interface Config {
  checkInterval: number; // minutes
  soundEnabled: boolean;
  notifyEnabled: boolean;
}

const COLORS = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
};

function ensureConfig(): void {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
  if (!fs.existsSync(SESSIONS_FILE)) {
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify([], null, 2));
  }
  if (!fs.existsSync(CONFIG_FILE)) {
    const defaultConfig: Config = {
      checkInterval: 15,
      soundEnabled: true,
      notifyEnabled: true,
    };
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(defaultConfig, null, 2));
  }
}

function loadSessions(): Session[] {
  ensureConfig();
  return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf-8'));
}

function saveSessions(sessions: Session[]): void {
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
}

function loadConfig(): Config {
  ensureConfig();
  return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
}

function generateId(): string {
  return Date.now().toString(36);
}

function calculateFocusScore(session: Session): number {
  if (session.checkIns.length === 0) return 100;
  const onTaskCount = session.checkIns.filter(c => c.onTask).length;
  return Math.round((onTaskCount / session.checkIns.length) * 100);
}

function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function playSound(): void {
  // macOS system sound
  try {
    require('child_process').execSync('afplay /System/Library/Sounds/Ping.aiff &', { stdio: 'ignore' });
  } catch {
    // Sound not available
  }
}

function sendNotification(title: string, message: string): void {
  try {
    require('child_process').execSync(
      `osascript -e 'display notification "${message}" with title "${title}"'`,
      { stdio: 'ignore' }
    );
  } catch {
    // Notifications not available
  }
}

async function start(task: string, interval?: number): Promise<void> {
  const config = loadConfig();
  const sessions = loadSessions();
  const checkInterval = interval || config.checkInterval;
  
  const session: Session = {
    id: generateId(),
    task,
    started: new Date().toISOString(),
    checkIns: [],
  };
  
  console.log(`\n${COLORS.green}🎯 Focus session started${COLORS.reset}`);
  console.log(`${COLORS.bright}Task:${COLORS.reset} ${task}`);
  console.log(`${COLORS.dim}Check-in every ${checkInterval} minutes. Press Ctrl+C to end.${COLORS.reset}\n`);
  
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  
  let checkCount = 0;
  
  const doCheckIn = (): Promise<void> => {
    return new Promise((resolve) => {
      checkCount++;
      
      if (config.soundEnabled) playSound();
      if (config.notifyEnabled) {
        sendNotification('DriftCheck', `Still working on: ${task}?`);
      }
      
      const elapsed = formatDuration(Date.now() - new Date(session.started).getTime());
      
      console.log(`\n${COLORS.yellow}⏰ Check-in #${checkCount}${COLORS.reset} (${elapsed} elapsed)`);
      console.log(`${COLORS.dim}Task: ${task}${COLORS.reset}`);
      
      rl.question(`Still on task? [${COLORS.green}Y${COLORS.reset}/n/note] `, (answer) => {
        const input = answer.toLowerCase().trim();
        const onTask = input !== 'n' && input !== 'no';
        
        const checkIn: CheckIn = {
          time: new Date().toISOString(),
          onTask,
          note: input.length > 1 && input !== 'y' && input !== 'yes' ? answer : undefined,
        };
        
        session.checkIns.push(checkIn);
        
        if (onTask) {
          console.log(`${COLORS.green}✓ Great! Keep going.${COLORS.reset}`);
        } else {
          console.log(`${COLORS.yellow}↩ Noted. Let's refocus on: ${task}${COLORS.reset}`);
        }
        
        const score = calculateFocusScore(session);
        console.log(`${COLORS.dim}Focus score: ${score}%${COLORS.reset}`);
        
        resolve();
      });
    });
  };
  
  const intervalId = setInterval(async () => {
    await doCheckIn();
  }, checkInterval * 60 * 1000);
  
  // Handle graceful shutdown
  const cleanup = () => {
    clearInterval(intervalId);
    rl.close();
    
    session.ended = new Date().toISOString();
    session.focusScore = calculateFocusScore(session);
    sessions.push(session);
    saveSessions(sessions);
    
    const duration = formatDuration(new Date(session.ended).getTime() - new Date(session.started).getTime());
    
    console.log(`\n\n${COLORS.bright}📊 Session Complete${COLORS.reset}`);
    console.log(`Duration: ${duration}`);
    console.log(`Check-ins: ${session.checkIns.length}`);
    console.log(`Focus score: ${COLORS.bright}${session.focusScore}%${COLORS.reset}`);
    
    const onTask = session.checkIns.filter(c => c.onTask).length;
    const drifted = session.checkIns.length - onTask;
    if (drifted > 0) {
      console.log(`${COLORS.yellow}Drift moments: ${drifted}${COLORS.reset}`);
    }
    
    console.log(`\n${COLORS.dim}Session saved. View history with: drift history${COLORS.reset}\n`);
    process.exit(0);
  };
  
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
  
  // Initial prompt
  console.log(`${COLORS.dim}First check-in in ${checkInterval} minutes...${COLORS.reset}`);
}

function history(days: number = 7): void {
  const sessions = loadSessions();
  const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
  
  const recent = sessions
    .filter(s => new Date(s.started).getTime() > cutoff)
    .sort((a, b) => new Date(b.started).getTime() - new Date(a.started).getTime());
  
  if (recent.length === 0) {
    console.log(`${COLORS.dim}No sessions in the last ${days} days.${COLORS.reset}`);
    console.log(`Start one with: drift start "your task"`);
    return;
  }
  
  console.log(`\n${COLORS.bright}📈 Focus History (last ${days} days)${COLORS.reset}\n`);
  
  recent.forEach(session => {
    const date = new Date(session.started).toLocaleDateString();
    const time = new Date(session.started).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const duration = session.ended 
      ? formatDuration(new Date(session.ended).getTime() - new Date(session.started).getTime())
      : 'ongoing';
    
    const scoreColor = (session.focusScore || 0) >= 80 ? COLORS.green :
                       (session.focusScore || 0) >= 60 ? COLORS.yellow : COLORS.red;
    
    console.log(`${COLORS.dim}${date} ${time}${COLORS.reset}`);
    console.log(`  ${COLORS.bright}${session.task}${COLORS.reset}`);
    console.log(`  ${duration} · ${scoreColor}${session.focusScore || 0}% focus${COLORS.reset} · ${session.checkIns.length} check-ins`);
    console.log();
  });
}

function stats(): void {
  const sessions = loadSessions();
  
  if (sessions.length === 0) {
    console.log(`${COLORS.dim}No sessions yet. Start one with: drift start "your task"${COLORS.reset}`);
    return;
  }
  
  console.log(`\n${COLORS.bright}📊 Focus Statistics${COLORS.reset}\n`);
  
  // Overall stats
  const totalSessions = sessions.length;
  const completedSessions = sessions.filter(s => s.ended).length;
  const avgScore = Math.round(
    sessions.reduce((sum, s) => sum + (s.focusScore || 0), 0) / sessions.length
  );
  
  const totalTime = sessions
    .filter(s => s.ended)
    .reduce((sum, s) => sum + (new Date(s.ended!).getTime() - new Date(s.started).getTime()), 0);
  
  console.log(`Total sessions: ${totalSessions}`);
  console.log(`Total focus time: ${formatDuration(totalTime)}`);
  console.log(`Average focus score: ${COLORS.bright}${avgScore}%${COLORS.reset}`);
  
  // Best session
  const best = sessions.reduce((best, s) => 
    (s.focusScore || 0) > (best.focusScore || 0) ? s : best
  , sessions[0]);
  
  console.log(`\nBest session: ${best.task} (${best.focusScore}%)`);
  
  // This week
  const weekAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
  const thisWeek = sessions.filter(s => new Date(s.started).getTime() > weekAgo);
  const weekTime = thisWeek
    .filter(s => s.ended)
    .reduce((sum, s) => sum + (new Date(s.ended!).getTime() - new Date(s.started).getTime()), 0);
  
  console.log(`\nThis week:`);
  console.log(`  Sessions: ${thisWeek.length}`);
  console.log(`  Focus time: ${formatDuration(weekTime)}`);
  
  if (thisWeek.length > 0) {
    const weekAvg = Math.round(thisWeek.reduce((sum, s) => sum + (s.focusScore || 0), 0) / thisWeek.length);
    console.log(`  Avg score: ${weekAvg}%`);
  }
}

function configure(key?: string, value?: string): void {
  const config = loadConfig();
  
  if (!key) {
    console.log(`\n${COLORS.bright}Current Configuration${COLORS.reset}\n`);
    console.log(`checkInterval: ${config.checkInterval} minutes`);
    console.log(`soundEnabled: ${config.soundEnabled}`);
    console.log(`notifyEnabled: ${config.notifyEnabled}`);
    console.log(`\n${COLORS.dim}Set with: drift config <key> <value>${COLORS.reset}`);
    return;
  }
  
  if (key === 'interval' || key === 'checkInterval') {
    config.checkInterval = parseInt(value || '15', 10);
  } else if (key === 'sound' || key === 'soundEnabled') {
    config.soundEnabled = value === 'true' || value === '1' || value === 'on';
  } else if (key === 'notify' || key === 'notifyEnabled') {
    config.notifyEnabled = value === 'true' || value === '1' || value === 'on';
  } else {
    console.log(`${COLORS.red}Unknown config key: ${key}${COLORS.reset}`);
    return;
  }
  
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
  console.log(`${COLORS.green}✓ Updated ${key}${COLORS.reset}`);
}

function showHelp(): void {
  console.log(`
${COLORS.bright}DriftCheck${COLORS.reset} - Focus drift detector

${COLORS.cyan}USAGE${COLORS.reset}
  drift start "task"            Start a focus session
  drift start "task" -i 20      Custom check-in interval (20 min)
  drift history [days]          View session history
  drift stats                   View focus statistics
  drift config                  View/set configuration
  drift help                    Show this help

${COLORS.cyan}DURING A SESSION${COLORS.reset}
  At each check-in, respond:
    Y or Enter    Still on task
    N             Drifted off task
    [any text]    Note what you're doing

${COLORS.cyan}EXAMPLES${COLORS.reset}
  drift start "Write blog post"
  drift start "Code review" -i 10
  drift history 30
  drift config interval 20

${COLORS.cyan}CONFIGURATION${COLORS.reset}
  checkInterval   Minutes between check-ins (default: 15)
  soundEnabled    Play sound on check-in (default: true)
  notifyEnabled   Show notification (default: true)

${COLORS.dim}Data stored in ~/.driftcheck/${COLORS.reset}
`);
}

// Main CLI
const args = process.argv.slice(2);
const command = args[0];

if (!command || command === 'help' || command === '--help' || command === '-h') {
  showHelp();
} else if (command === 'start' || command === 's') {
  const task = args[1];
  if (!task) {
    console.log(`${COLORS.red}Usage: drift start "your task"${COLORS.reset}`);
    process.exit(1);
  }
  
  let interval: number | undefined;
  const intervalIdx = args.indexOf('-i');
  if (intervalIdx !== -1 && args[intervalIdx + 1]) {
    interval = parseInt(args[intervalIdx + 1], 10);
  }
  
  start(task, interval);
} else if (command === 'history' || command === 'h') {
  history(parseInt(args[1] || '7', 10));
} else if (command === 'stats') {
  stats();
} else if (command === 'config') {
  configure(args[1], args[2]);
} else {
  // Assume it's a task to start
  start(args.join(' '));
}
