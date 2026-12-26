# Review: December 25, 2026

Everything here is on the branch `review/hardening-dec25`. Nothing was pushed. The live website is unchanged.

See all of it with `git diff main...review/hardening-dec25`, or one step at a time with `git log -p main..review/hardening-dec25`.

## Afterwards: a new look

The list further down was made first. Later that day the design changed again, so points 59, 61, 67 and 69 describe a page that is gone.

- One idea carries the design: above a line is their trade, below it is yours, with black and yellow swapped. The top of the website, the logo, the tab icon, the share picture and the picture of a trade all use it.
- The night scene with the moon, the long scroll story and the row of demo characters are gone. The characters are still in the "wait until more of them agree" part and in the demo.
- Practice and live are the last thing on the page, as two halves.
- Yellow is kept for the main button, for what is yours and for switches. Filters and presets you picked have a light border instead.
- In the scanner the whole row opens a coin, so the column of "open" buttons is gone. It works from a keyboard too.
- Copying a wallet and finding traders stand side by side on the first screen of the app.

The tests, accessibility, scrolling, security policy, broken data, wrong passwords, wrong connections, offline and notes were checked again on this version, and autopilot copied five real wallets with pretend money. The pretend wallet, the trader finder and the bot were not tried again.

## Evening: a second look at the code that touches money

These came after the 100 things below.

- **A wrong price of SOL could break your limit.** The limit is in dollars, and one service said what a SOL costs. If it had said $1, a $5 buy would have asked for 5 SOL. Now two services have to agree within 5%, and the higher price counts.
- **Missed sales.** koda reads the newest 10 transactions of a trader. After a longer pause, their sale could be further back, and koda kept the coin. Now it checks whether they still have it.
- **A long list of real trades could forget a coin you own.** Only the newest 500 were kept. Coins you still own and trades without an answer now always stay.
- **Numbers that make no sense** (decimals, balances) could slip past two checks. Now they are refused.
- Reasons that a service gives are cleaned and shortened before koda shows them.
- An answer of more than 10 MB is cut off.
- koda can lock itself when nobody touches it. Signing out now waits until everything is saved.
- The build writes real security headers for hosts that support them.

Checked with the real services: a $5 quote with both prices, and a real swap that passed the check. No wallet was asked and nothing was sent. The lock was tried in a browser.

## Night: more settings, sharing, credit and a new license

- **License.** koda was MIT and is now AGPL-3.0 with a required author credit, see [NOTICE.md](../NOTICE.md). Copies people already have stay MIT.
- **Credit.** On the website footer, the app footer, the sign-in page, in settings, in the bot's `/help` and on every saved trade picture.
- **New limits.** Number of open trades, dollars per coin, cash kept back, buys per day, buys per day per trader, a stop after a good day, and hours of the day. All off until chosen, except three of them in the strict preset.
- **New selling target.** Sells before a trade that was up becomes a loss.
- **Practice.** Start with $10 to $1,000,000, and choose how much worse a copy's price is.
- **Look and sound.** Color, background, up and down colors, text size, movement, blurred amounts and sound. The website itself does not change.
- **Sets of rules.** Save them by name, or send them as a code. A code is checked like any outside data, shown rule by rule, and koda warns about limits it would loosen.
- **Security.** Real trades can be switched off completely. A button erases everything, also when another koda tab is open. Packages cannot run programs during installation, updates wait a week, and GitHub scans the code (CodeQL). That scan and the waiting time start once this is on GitHub, and have not run yet.

Checked in a browser: every new setting, saving, reloading, sharing and using a code, erasing, 375 and 1280 pixels, and axe with 0 problems on 7 pages and in all 18 color combinations. Not tried: a real wallet, and the bot against Discord or Telegram.

## Late night: looking for mistakes

Read again from start to end: the code for trades, limits, saving, prices, wallets and the bot. Fixed:

- **Stops did not work while Solana was down.** Prices come from another service, but koda asked for both together. When wallets could not be read, prices were not looked at either, so a stop loss waited. Now prices go on, and one wallet that fails no longer holds up the others. Tried in a browser with the connection cut: the stop sold.
- **A lost transaction could block a trader forever.** After 5 minutes koda moves on, and checks whether they still hold the coins you copied.
- **One dead coin blocked "sell all".** The others are sold now. A coin nobody trades any more can be closed for $0.
- **Practice was too kind in small markets.** Your own trade moves the price, and that is counted now. An empty market is never bought into, and pays nothing.
- **Orders vanished in an empty market.** They keep waiting.
- **A trade sold in parts counted as several.** The losing streak and "trades won" count it once.
- **koda could copy a coin that the trader had already sold again.** It skips those.
- **A trailing stop started at the first price check,** not at the price when you bought.
- **A sale followed by a skipped buy gave no sound or notification.** Changing between practice and live could play a sound without a trade.
- Search results show the new price of a coin you hold, not the last one koda knew.
- Starting practice over keeps the copy cost you chose.
- Codes from friends also warn about a loosened lowest total value and price limit.

New: your numbers (by period, with a bar for each day), a loss limit for each trader, and keyboard shortcuts.

## Midnight: real sales, price alerts and random data

Fixed:

- **A busy service could end a stop loss for real money.** koda gave up on a sale after three tries, also when only the price service was down. Tries that never reached your wallet now wait longer each time and go on for about two and a half hours. It still stops at once when you say no, and after three sales that Solana refused.
- **The sell button could disappear.** Only the newest 8 real trades were shown, so a coin you still held could drop off the list. Everything that still needs you stays now.
- **One failed answer threw away a whole trader report.** koda asks a second time, says when something is missing, and gives no report when more than a tenth is missing. A trade without a time no longer lands in 1970.
- **The bot sent its daily message several times** after the computer had slept for days.
- **Absurdly big numbers** in a file or from a service could turn a total into "not a number". They are refused.

New: price alerts for coins on your watchlist, in the app and in the bot, with `/alert` and `/alerts` in Telegram.

Tried for real, with pretend services on this computer:

- The whole bot, against a pretend Telegram, Discord, Solana and price service: commands, copying a buy and a sale, a stop loss while Solana is down, a restart, and messages from a stranger.
- Real sales in the browser with a pretend wallet: a service that fails six times, a "no", a changed amount, and a coin that is gone.
- Forty random games with thousands of steps. After each step every dollar has to be in cash, in a trade, or won or lost.
- Junk in every single place of the saved data.

**Not tried:** a real wallet with real SOL, and the real Telegram and Discord.

## After midnight: reading the rest again

Fixed:

- **A comma could make an amount ten times bigger.** Many countries write 1.5 as "1,5", and koda read that as 15, also for real money. A comma only counts between thousands now. Everything else is refused.
- **One dead coin could stop every stop loss.** When the price of a nearly empty market could not be checked, koda threw away all other prices too. Now only that coin waits. Real trades still need every price.
- **koda kept asking a service that was down.** With a busy trader it sent 129 requests in 13 seconds. Now it sends 2, and rests 30 seconds.
- **Trader reports ignored a second buy of the same coin.** koda copies that buy, so the report counts it now. Numbers of traders who go back into coins can change.
- **A buy could be skipped without a word** when a new coin had no price yet. It is in the list of what happened now.
- **The bot lost a message** when Discord or Telegram was busy. It tries once more.
- Results by trader were split in two after you renamed someone. "Best and worst" counted the parts of one trade apart.
- Opening a skipped coin could show an hours old price.
- Erasing everything from the lock screen, and opening an account file, now go wrong safely.

New: search your finished trades by coin, trader, note, won or lost, and save only those as a spreadsheet. A new trader can start with the settings of someone you already copy.

Tried in a browser at 1200 and 375 pixels: both new things, axe with 0 problems on them, and the requests while a service is down.

## A test of selling plans

A report says what copying someone would have made. It could not say if a stop loss would have helped. Now it can:

- koda gets the old prices of up to 8 of their newest trades and plays them again with six selling plans, or your own numbers.
- It uses the same code as autopilot, so a target does exactly the same in the test. Without targets, the result agrees with the report.
- It counts the bad price first when one bar of the chart reached both targets, and it cannot sell at a stop that the price jumped over.
- A chart that does not fit to what the trader paid is left out.
- **Use** fills the plan in when you copy them. If you copy them already, it changes that trader.
- The free chart service takes about five requests a minute, which I measured. So the test takes a minute or two, and shows each trade as soon as it has it.
- It says how few trades it used, and that a plan that fits the past best is often luck.

The same test works on **your own trades**, for everything at once or for one trader. There a plan can only sell earlier than you did, and koda says so. In Telegram it is `/plans ADDRESS`.

New: a **second take profit**. In practice you can sell half at +50% and the rest at +200%, for example.

New: **what did skipped coins do after that?** koda now remembers the price when a rule skips a coin. On the autopilot page, or with `/skips` in Telegram, it shows for each rule how many of those coins are higher now, and the middle change. A coin in an empty market counts as a full loss, because nobody can sell it.

Also fixed: after half of a trade was sold, a new take profit for the rest did nothing. Copying your first trader from the leaderboard or from a coin's buyers did not start practice autopilot, but the other two ways did.

## Links, your home screen, and lost trades

- **A link to a trader.** Under a report you can copy a link such as `#/app/traders/ADDRESS`. It opens a look at that wallet with a clear warning, and copies nobody. The `/report` answer in Telegram has the same link.
- **koda on your home screen.** The website can now be installed on a phone or a computer. On an iPhone the installed koda has its own storage, so load a backup there.
- **Keeping your data.** Settings can ask the browser not to clear koda when the disk is nearly full.
- **Real trades as a spreadsheet**, with the exact change in SOL.

Fixed:

- **A real sale that Solana never received stayed "not sure" forever**, and the coin could not be sold in koda any more. koda now looks again by itself. When Solana never saw the trade and it has expired, it counts as not sent.
- **Dead coins made traders look good.** A report counted the last price of coins that nobody can sell any more. They count as zero now.
- A practice buy that could not happen closed the window as if it had worked. It says so now.
- A long bot answer was refused by Telegram. It comes in parts now.
- Small phones: a long address ran out of its window, and two words touched each other.

The real sale fix is tested with made-up answers, not with real money.

## Results

| Check | Result |
| --- | --- |
| `npm test` | 324 passed, in 48 files |
| `npm run lint` | no problems |
| `npm run build` | works. First load about 107 kB of script and 11 kB of styles, zipped. The app adds 54 kB |
| `npm audit` | 0 known problems |
| `npm audit signatures` | 30 packages with a verified origin |
| Accessibility (axe) | 0 problems on the website, both text pages and every app screen, at 1280 and 390 pixels |
| Sideways scrolling | none, from 320 to 1920 pixels |
| Blocked by the security policy | nothing, on every screen |

Also tried by hand in Edge, with real market data:

- Practice: search, buy, note, sell, reopen a finished trade. Autopilot copied five real wallets for several minutes.
- Live: with a **pretend wallet**. koda prepared one real Jupiter swap, stopped at the $5 limit, and refused to sell a coin that was not there. No real money moved. It has **not** been tried with a real wallet.
- The bot: with a pretend Telegram, real wallets and real prices.
- Broken saved data, wrong passwords, wrong connections, and no internet.

## The 100 things

All 100 are done.

### Outside data

1. Coin names lose invisible, control and direction-changing letters, so one coin cannot look like another
2. Prices and amounts from services must be real numbers
3. Dates must be dates that every browser can read
4. DexScreener answers are cleaned before use
5. Jupiter scanner answers are cleaned before use
6. Coin and wallet addresses from services must be real Solana addresses
7. koda refuses a service that sends it on to another address
8. Names that browser extensions pick for themselves are cleaned

### Wallet

9. Only accounts on the real Solana network can link
10. The quiet reconnect accepts only the account you linked
11. The quiet reconnect happens in live mode only, so practice never talks to a wallet
12. koda stops listening to a wallet after you disconnect or link another
13. An answer from the wallet counts only as a full 64-byte signature
14. The saved wallet link holds name and address. Older saves ask you to connect again

### Saved data

15. One broken saved item no longer costs you all the others
16. Every saved date is checked
17. Keys such as `__proto__` and `constructor` are refused
18. A saved connection address is checked again when koda opens
19. You are told how many things were left out
20. You can save the old text to repair it by hand
21. The list of real trades keeps its good entries when one is broken
22. If that list is damaged, live trading is off until you agree to your limits again
23. Leaderboard entries are checked one by one
24. Only verdicts koda knows are accepted from saved data
25. Files you load can be 20 MB at most
26. A backup always opens in practice mode
27. The error page can save a copy of your data

### Connection, sign-in, build

28. A connection address with a name and password in it is refused
29. A connection address with a # in it, a space, or over 500 letters is refused
30. The bot checks `KODA_RPC_URL` in the same way
31. After five wrong tries, signing in takes longer each time, up to a minute
32. Trusted types: the browser refuses code that writes text into the page as HTML
33. Publishing checks all packages, not only the ones that ship
34. Publishing checks package signatures
35. Publishing runs the linter
36. Pull requests get the same checks, with no secrets and read-only access
37. A test flips every byte of a sample swap, to show that a changed trade is refused
38. The whole git history was searched for keys, tokens and private addresses: none found
39. The code was searched for `innerHTML`, `eval` and similar: none found

### Words

40. Verdicts say "no warnings" and "has warnings", not "worth a look"
41. Results saved under the old names still open
42. Scanner lists have plain names, such as "biggest rises today"
43. Facts about a coin are stated without ticks or alarm signs
44. Buttons in coin lists say "open", not "buy"
45. Bot messages have no emojis
46. A rule preset is called "strict", because no preset is safe
47. The six real trades say that they were picked because they went up
48. The question about making money gets an honest answer

### Website design

49. New order: what it does, how it works, the promise, then the proof
50. Removed the moving ticker
51. Removed the word-by-word text effect
52. Removed the scroll progress bar
53. Removed the slide-up effect on every section
54. Removed glows and light sweeps
55. Removed bouncing buttons and cards that lift
56. The bar at the top is solid, with one thin line
57. Three corner sizes in the whole app, where there were many
58. Smaller, calmer headings with even spacing
59. A shorter scroll story
60. Trade cards have a thin border and quiet numbers
61. Smaller pictures of the demo crew
62. Practice and live cards have the same size, and practice is the main button
63. The main button opens practice
64. A short closing section and a real footer
65. A privacy page that names every service and what it sees
66. A terms page in plain words
67. The top scene fits low laptop screens without text on the lines
68. The top scene fits small phones
69. The half-cut moon is gone on phones

### App design

70. Settings has two columns: what it is, and what you can do
71. The scanner shows 15 coins first, with a button for the rest
72. Rule presets line up
73. Huge percentages are readable, such as +41,249%
74. Ages are shown in months and years, not "1114 days"
75. The coin window is titled with the coin, not "buy"
76. Each page has its own name in the browser tab
77. A short message while the app loads
78. Styles that nothing used are deleted
79. Every window has a close button that stays in view
80. A note when you are offline, because koda cannot sell for you then
81. Small amounts are written in full, such as $0.90

### Features

82. A watchlist for up to 30 coins
83. It shows how far each coin moved since you added it
84. It rests while the page is hidden, and says when a price check failed
85. Your own note on any practice trade
86. Notes save by themselves, also when you close with Escape
87. Notes appear in your lists and in the spreadsheet
88. Finished trades can be opened again
89. Your own Solana connection is tested before it is saved
90. A test network or a silent address is refused, with the reason
91. Fixed: tiny copied sells no longer make $0.00 trades. They add up first

### Project

92. A message for browsers without JavaScript
93. A picture and text for links shared in chats
94. README updated, with a new picture
95. SECURITY.md updated, with what koda still cannot do
96. CONTRIBUTING.md updated
97. docs/bot.md read again against the new messages
98. This review
99. Support for high contrast colors
100. A form for bug reports that warns people to keep private things out

## Not done, and why

- **Real security headers.** GitHub Pages cannot send them. The policy is inside the page, which covers most of it. A host such as Cloudflare Pages could send the rest.
- **A real wallet test.** Only you can do that, with your own wallet and an adult. Start with a few dollars.
- **An outside security check.** Nobody independent has looked at koda.
- **Shared address.** Other projects at `alzhencs225.github.io` share browser storage with koda. An own domain solves that.
- **The font has a new major version** (6.0.0). It came out just now, so it waits for a calm moment.
- **koda still refuses some coins** for real trades, when their maker can freeze or take them. That is a limit in koda, not a promise about any other coin.

## The 20 security checks

| # | Check | koda |
| --- | --- | --- |
| 1 | Hide API keys | None exist in the website. The bot's tokens stay in `.env.local` on your computer |
| 2 | Environment variables | Only the bot has them, and git ignores the file |
| 3 | Keys in git | Searched the whole history. None |
| 4 | Admin routes | Not applicable: there are none |
| 5 | Authentication | Optional and local: username and 12 words, or a password. PBKDF2, 600,000 rounds |
| 6 | User permissions | Not applicable: no shared data. Your wallet approves every real trade |
| 7 | Clean inputs | Done, for services, files, links, saved data and forms |
| 8 | XSS | React escapes text, no raw HTML in the code, a strict policy, and trusted types |
| 9 | SQL injection | Not applicable: no database |
| 10 | Database rules | Not applicable: no database |
| 11 | Rate limits | Not applicable for a server. Sign-in waits longer after wrong tries, and koda slows down when a service is busy |
| 12 | Spending cap | No paid services. Real trades have a limit per trade and per day |
| 13 | File uploads | Files never leave the browser. 20 MB at most, and checked before use |
| 14 | CSRF | Not applicable: no cookies and no server that acts for you |
| 15 | CORS | Not applicable: koda has no server to protect |
| 16 | HTTPS | GitHub Pages uses it, and connections must start with https |
| 17 | Security headers | Partly: a policy inside the page. See "Not done" |
| 18 | Safe cookies | Not applicable: no cookies |
| 19 | Debug mode off | The published build has none, and no logs |
| 20 | Production settings | Pinned versions, few permissions, and all checks before publishing |

## The two videos

I read these from their captions. Neither is about looks, so the design choices are my own.

**"Everybody's vibe coded app is getting hacked"**: test only your own things, no keys in code or history, limit password tries, update old parts, check everything, then check again. All done where it applies. koda has no server login and no admin pages.

**"20 things so your site doesn't get sued"**:

| Point | koda |
| --- | --- |
| Privacy policy, terms | New pages, linked at the bottom |
| Cookie policy and consent | No cookies, so no banner. The privacy page says so |
| Refund policy | koda costs nothing. The terms say so |
| Form consent, only needed data | No form sends anything to koda |
| Analytics, embeds | None |
| Accessibility, alt text, contrast, keyboard, button names | Checked with axe. No problems found by it |
| Fake reviews | None |
| Claims without proof | Removed or explained |
| Business details | The terms say it is a student project, not a company |
| Pictures and names | Own drawings. The terms say koda is not connected to others |
| Local laws, other risks | The terms warn about them. **This is not legal advice, and no lawyer read it** |

## Look at these yourself

1. The six real trades now say they were picked because they went up. Earlier you asked for no such note. Your newer goal was no hype, so I followed that.
2. "will copying someone make me money?" now answers that nobody can promise that.
3. Read the privacy and terms pages. They speak in your name.
4. The order of the website changed, and the ticker is gone.
