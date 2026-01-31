# DriftCheck

Focus drift detector. Periodic check-ins to keep you on task during deep work sessions.

## Install

```bash
npx @lxgicstudios/driftcheck start "your task"
# or install globally
npm install -g @lxgicstudios/driftcheck
```

## Usage

```bash
# Start a focus session
drift start "Write blog post"
drift start "Code review" -i 10    # Check every 10 minutes

# View history and stats
drift history         # Last 7 days
drift history 30      # Last 30 days
drift stats           # Overall statistics
```

## How It Works

1. Start a session with your task
2. Every N minutes, DriftCheck asks: "Still on task?"
3. Answer Y/N or add a note
4. See your focus score and patterns over time

### During a Session

```
⏰ Check-in #3 (45m elapsed)
Task: Write blog post
Still on task? [Y/n/note] _
```

Responses:
- **Y** or **Enter**: You're still focused
- **N**: You drifted (it happens!)
- **Any text**: Add a note about what you're doing

### Session End

```
📊 Session Complete
Duration: 2h 15m
Check-ins: 9
Focus score: 78%
Drift moments: 2
```

## Focus Score

Your focus score = (on-task check-ins / total check-ins) × 100

- **80%+**: Excellent focus
- **60-79%**: Good, with some drift
- **Below 60%**: High distraction session

## Configuration

```bash
drift config                    # View current config
drift config interval 20        # Check every 20 minutes
drift config sound off          # Disable sound
drift config notify off         # Disable notifications
```

---

**Built by [LXGIC Studios](https://lxgicstudios.com)**

🔗 [GitHub](https://github.com/lxgicstudios/driftcheck) · [Twitter](https://x.com/lxgicstudios)
