# 懷舊模擬器 · Retro Player

Play Super NES, Game Boy / Game Boy Color and Nintendo DS games you own, right in the browser. Pick or drop a `.sfc` / `.smc`, `.gb` / `.gbc` or `.nds` file (or a `.zip` holding one) and it starts; the system is chosen from the file type. The page is in Traditional Chinese and English. (The address still says snes-player, from when it played only SNES games.)

**Play:** https://ywchen0711.github.io/snes-player/

- **Your file stays with you.** The game file is read inside your browser and is never uploaded.
- **No games are included.** Use only games you legally own, such as a backup of your own cartridge, or homebrew that its author shares for free.
- **Controls:** arrow keys; Z / X / A / S for A / B / X / Y; Q / E for L / R; Enter for Start; V for Select (the Game Boy uses only A and B). A gamepad works when plugged in, and phones and tablets get on-screen buttons.
- **DS touch screen:** click the lower screen where you want to touch, or tap it on a phone or tablet (melonDS's Touch mode; the mouse is not locked into the game).
- **Pause and fast forward:** P pauses and resumes; Space turns fast forward on and off (the speed is set in the menu, 3× by default).
- **Rewind (Backspace):** goes back 5 seconds; press again to go further, up to 2 minutes. Shift+Backspace (or the Undo button) returns to the moment before the first press, until you play on for a while. A state is kept for every second of play (every two seconds on the DS), gzipped in memory. Quick save / load / next slot are 1 / 2 / 3.
- **Translate Japanese (C):** reads the Japanese on screen and shows a translation over the game (Chinese, or English when the page is in English). *Auto translate* does it whenever new text appears and stops changing; *Area* marks the text box, which makes it much more accurate and is remembered per game. Text recognition is [Tesseract.js](https://github.com/naptha/tesseract.js) running in your browser (about 5 MB the first time); translation uses the browser's built-in translator (desktop Chrome 138 or later, which downloads its model on first use). Other browsers show the recognised Japanese with a Google Translate link. On-device translation of all-kana game text is rough.
- **Cheats (金手指):** the Cheats button under the game opens a panel with three tabs.
  - *Cheats for this game:* the game is recognised by the CRC32 of the ROM in that system's No-Intro list, and its cheat files are read from [libretro-database](https://github.com/libretro/libretro-database) on GitHub. Tick a cheat to switch it on. In Chinese mode the English descriptions can be translated with Chrome's built-in translator.
  - *Value search (SNES and Game Boy):* finds where a number lives in the console's work RAM, read from a save state (SNES: 128 KB at $7E0000; Game Boy: 8 KB at $C000). The DS is not searched: its 4 MB of RAM is too big for this. Search an exact number (1 or 2 bytes), or take a snapshot and narrow it down with bigger / smaller / unchanged / changed. With 40 or fewer addresses left you can set a value once (written into a save state and loaded back) or lock it (a Pro Action Replay code on the SNES, GameShark on the Game Boy).
  - *Active:* every code in use, and a box to add codes by hand: Game Genie or Pro Action Replay (SNES), Game Genie or GameShark (Game Boy), Action Replay (DS).
  Codes are kept per game in this browser and also show in the emulator's own cheat menu. Some cheats need a game restart to take effect or switch off.
- **Menu:** under the game there is full screen, save and load states, key settings and volume. Saves stay in your browser.

## iPhone and iPad

- Choosing a file opens the Files app with every file shown (iOS does not know the .sfc / .smc types).
- While a game runs on a phone or tablet it fills the screen, with EmulatorJS's on-screen pad (on iPad too) and a small button to change game.
- Sound starts with your first tap. It keeps playing with the ring/silent switch on silent (iOS 17 and later), and comes back after a call, Siri or the lock screen.
- **Add to Home Screen** from Safari's Share menu to play full screen with its own icon.

## Credits

- [EmulatorJS](https://emulatorjs.org/) 4.2.3 (GPL-3.0), loaded from its CDN, with the [Snes9x](https://github.com/snes9xgit/snes9x) (SNES; Snes9x licence: free for non-commercial use), [Gambatte](https://github.com/libretro/gambatte-libretro) (Game Boy, GPL-2.0) and [melonDS](https://github.com/libretro/melonDS) (Nintendo DS, GPL-3.0) cores.
- [Tesseract.js](https://github.com/naptha/tesseract.js) 5 (Apache-2.0) and its Japanese data, loaded from jsDelivr when you first translate.
- Font: Cubic 11 (俐方體11號); see `fonts/Cubic_11-LICENSE.txt`.

Super Nintendo, Game Boy and Nintendo DS are trademarks of Nintendo. This page is not affiliated with Nintendo.
