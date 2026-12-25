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

## Results

| Check | Result |
| --- | --- |
| `npm test` | 180 passed, in 28 files |
| `npm run lint` | no problems |
| `npm run build` | works. First load about 105 kB of script and 11 kB of styles, zipped. The app adds 41 kB |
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
