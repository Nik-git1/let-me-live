# Let Me Live • Owner guide

## Start here

Open Terminal on your Mac and run these two lines, one at a time.

    cd ~/Desktop/workspace/let-me-live
    npm run owner -- --remote

Look for “LIVE garden” before changing anything. Your Wrangler login needs D1 write access.
If you see “Local garden”, you are editing a separate test database. Type quit to leave.
For a practice run with dummy comments, open simulator.html and click Owner.

Once the menu opens, type one command at a time and press Return. Do not type the #.
For example, if you see #2 Pip round 1 water "aise hi", type featured 2 to make
that comment float above Pip. Use the actual number shown in your menu.

## See what players see

    status          Read current settings and saved picks without changing them.
    refresh         Discard the cached lists for both pots. Keeps votes and settings.
    next            Browse 20 older comments.
    back            Return to newer comments.
    help            Read this guide without leaving the menu.
    quit            Exit. Your changes stay saved.

The top of the menu shows the current round and cached highlights for each plant.
The numbered list below is a history of comments. Only the current round can appear
in Garden notes. An unlabelled history row can still be a Garden pick above.

## Choose the highlights

    auto on         Fill free slots automatically for both plants.
    auto off        Keep only manual highlights. Recent comments still appear.
    featured 2      Give #2 the floating spot, replacing the previous feature.
    top 2           Reserve a spot for #2 in Garden notes.
    hidden 2        Hide the comment. The player's vote still counts.
    clear 2         Remove the manual choice. Auto can pick the comment again.

There are three spots per plant. Featured comes first, then the newest owner picks,
then automatic picks. The floating comment alternates with plant dialogue every
eight seconds. Without a featured comment, the first automatic pick floats.
A top pick alone stays in Garden notes. To stop showing a comment, use hidden.

## Auto is on but the board is empty

1. Check the pot and round. A vote with no written reason cannot be picked.
2. Check the text. Auto considers the 12 newest unmoderated comments from this
   round, prefers different actions and accepts 3–100 characters with at least
   one letter. Duplicates, likely links, long digit strings, repeated characters
   and some profanity are filtered. Manual picks still pass the safety filter.
3. Type refresh, reload the actual game in your browser, then type status.
   Look for [auto] in the menu and Garden pick in the game's Garden notes.
   If you wrote the comment, it appears once at the top of your vote panel.
4. To choose a particular comment yourself, type featured followed by its number.

A new comment appears immediately for its author. Everyone else sees a cached
list of up to three highlights and five recent comments. The list is rebuilt on
the first request after 20 minutes. Manual changes invalidate the list early.
Open tabs check every five minutes. Reload the game to see changes sooner.
No redeployment is needed.

## Post a message

    announce Pip needs a little sunshine!
    unannounce

The first command replaces the banner for both pots. Use up to 160 characters.
The second removes it. Players can dismiss a banner. Publishing again shows it
again. The sample banner in the simulator never reaches the live garden.

## Adjust vote totals

    threshold 10    Publish totals after ten new votes per pot and round.
    threshold 5     Restore the default.
    threshold 1     Publish on the next read after each vote.

Choose 1–10000. A read also publishes pending votes after five minutes.
Players see their own accepted vote immediately. The threshold has no effect
on comment timing or which votes count when a round ends.

## Restart only when you want a new game

Type reset and confirm with RESET BOTH to archive both pots, votes and picks.
Any other answer cancels. Save the archive IDs printed in Terminal for recovery.
The next visit starts Pip on Day 1. Reload open tabs. The announcement, automatic
mode and vote threshold persist. Use refresh instead to update comments only.
