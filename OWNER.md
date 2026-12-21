# Garden owner guide

Open Terminal on your Mac and run these two lines.

    cd ~/Desktop/workspace/let-me-live
    npm run owner -- --remote

Check for “LIVE garden”. For local testing use `npm run db:migrate` and then
`npm run owner` without the remote flag. Use migration 0010 or later.
To preview offline, open simulator.html and click Owner.

## Choose a number and press Return

**1 · Plant message**
Type a line in the plant’s voice, up to 80 characters. Try “I’m one sip away
from greatness.” Type `auto` to go back to messages chosen by each plant’s
condition. The custom line applies to both plants until you clear it.
The automatic lines live in public/messages.js.

**2 · Owner announcement**
Type a notice of up to 160 characters. It appears in a separate banner above
the garden. Type `clear` to remove it. Players can dismiss the current notice.

**3 · Wipe the entire garden**

This permanently removes both plants, all votes, comments, growth history,
old archives, cached totals, reminders, announcements and plant overrides.
Automatic messages and the default vote threshold of 1 return. There is no
in-game undo. The database, table structure and Cloudflare configuration stay.

Close game tabs first. Choose 3, then type `WIPE LIVE GARDEN` for production
or `WIPE LOCAL GARDEN` for local testing. Any other answer cancels.
The first person to open the game starts Day 1. Opening it yourself starts
the clock too. Reload any old tabs before voting.

Press Return on an empty message to cancel. Type `quit` to exit.
Reload the game after a change or wait for the next update.

## Comments and advanced settings

Up to three recent comments float around the plant automatically. The game
filters spam, duplicates and common abusive messages in English, Hindi and
Romanized Hindi. Rules can miss abuse or flag innocent text. Your accepted
comment appears locally first. The icon beside each name shows the action chosen.

Type these commands at the main prompt. No deployment is needed.

- `speed fast` is the default. Visible tabs check about every five seconds.
  Each vote counts on the next read and a new comment refreshes the picks.
- `speed slow` checks every five minutes, publishes after five votes or
  five minutes, and caches comments for 20 minutes. Use it for heavier traffic.
- `threshold 10` overrides the vote threshold until the next speed change
  or reset. Valid values are 1–10000. Round settlement uses every vote.
- `refresh` expires the comment list. `status` reads the settings again.

Existing tabs pick up a speed change on their next check. Reload to switch sooner.
