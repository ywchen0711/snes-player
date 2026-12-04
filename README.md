# 超任模擬器 · SNES Player

Play Super NES games you own, right in the browser. Pick or drop a `.sfc` / `.smc` file (or a `.zip` holding one) and it starts. The page is in Traditional Chinese and English.

**Play:** https://ywchen0711.github.io/snes-player/

- **Your file stays with you.** The game file is read inside your browser and is never uploaded.
- **No games are included.** Use only games you legally own, such as a backup of your own cartridge, or homebrew that its author shares for free.
- **Controls:** arrow keys; Z / X / A / S for A / B / X / Y; Q / E for L / R; Enter for Start; V for Select. A gamepad works when plugged in, and phones and tablets get on-screen buttons.
- **Pause and fast forward:** P pauses and resumes; Space turns fast forward on and off (the speed is set in the menu, 3× by default).
- **Rewind (Backspace):** goes back 5 seconds; press again to go further, up to 2 minutes. Shift+Backspace (or the Undo button) returns to the moment before the first press, until you play on for a while. A state is kept for every second of play, gzipped in memory. Quick save / load / next slot are 1 / 2 / 3.
- **Translate Japanese (C):** reads the Japanese on screen and shows a translation over the game (Chinese, or English when the page is in English). *Auto translate* does it whenever new text appears and stops changing; *Area* marks the text box, which makes it much more accurate and is remembered per game. Text recognition is [Tesseract.js](https://github.com/naptha/tesseract.js) running in your browser (about 5 MB the first time); translation uses the browser's built-in translator (desktop Chrome 138 or later, which downloads its model on first use). Other browsers show the recognised Japanese with a Google Translate link. On-device translation of all-kana game text is rough.
- **Cheats (金手指):** the Cheats button under the game opens a panel with three tabs.
  - *Cheats for this game:* the game is recognised by the CRC32 of the ROM in the No-Intro list, and its cheat files are read from [libretro-database](https://github.com/libretro/libretro-database) on GitHub. Tick a cheat to switch it on. In Chinese mode the English descriptions can be translated with Chrome's built-in translator.
  - *Value search:* finds where a number lives in the console's 128 KB work RAM ($7E0000–$7FFFFF), read from a save state. Search an exact number (1 or 2 bytes), or take a snapshot and narrow it down with bigger / smaller / unchanged / changed. With 40 or fewer addresses left you can set a value once (written into a save state and loaded back) or lock it (a Pro Action Replay code).
  - *Active:* every code in use, and a box to add Game Genie or Pro Action Replay codes by hand.
  Codes are kept per game in this browser and also show in the emulator's own cheat menu. Some cheats need a game restart to take effect or switch off.
- **Menu:** under the game there is full screen, save and load states, key settings and volume. Saves stay in your browser.

## iPhone and iPad

- Choosing a file opens the Files app with every file shown (iOS does not know the .sfc / .smc types).
- While a game runs on a phone or tablet it fills the screen, with EmulatorJS's on-screen pad (on iPad too) and a small button to change game.
- Sound starts with your first tap. It keeps playing with the ring/silent switch on silent (iOS 17 and later), and comes back after a call, Siri or the lock screen.
- **Add to Home Screen** from Safari's Share menu to play full screen with its own icon.

## Credits

- [EmulatorJS](https://emulatorjs.org/) 4.2.3 (GPL-3.0), loaded from its CDN, with the [Snes9x](https://github.com/snes9xgit/snes9x) core (Snes9x licence: free for non-commercial use).
- [Tesseract.js](https://github.com/naptha/tesseract.js) 5 (Apache-2.0) and its Japanese data, loaded from jsDelivr when you first translate.
- Font: Cubic 11 (俐方體11號); see `fonts/Cubic_11-LICENSE.txt`.

Super Nintendo is a trademark of Nintendo. This page is not affiliated with Nintendo.
