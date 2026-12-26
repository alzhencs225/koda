# The koda bot

The website only works while it is open. The bot does the same job without it:
it runs on your computer, watches the wallets you copy in practice mode, and writes
to Discord or Telegram when something happens.

New trades usually reach it within seconds, because Solana tells the bot when a
wallet does something. If that connection is down, it checks every 15 seconds.
Prices of what you hold are checked about every 5 seconds.

It makes **paper trades only**. It never asks for a wallet, seed phrase or
private key, and it cannot move money.

Your computer has to be on, awake and online. If you close the bot, it stops.

## 1. Choose where alerts go

Make a file named `.env.local` in the koda folder. Git ignores it, so it never
ends up on GitHub. **Never share what is in it**, and never put it in a commit
or a screenshot. Anyone who has these can write in your name.

### Discord

1. In your own server, open **Server Settings > Integrations > Webhooks**.
2. Click **New Webhook**, pick a channel, and click **Copy Webhook URL**.
3. Put it in `.env.local`:

```
KODA_DISCORD_WEBHOOK=paste the address here
```

### Telegram

1. Write to **@BotFather** in Telegram, send `/newbot` and follow the questions.
2. Put the token it gives you in `.env.local`:

```
KODA_TELEGRAM_TOKEN=paste the token here
```

3. Open your new bot in Telegram and send it any message.
4. Run `npm run bot -- --chat`. Copy the line it prints into `.env.local`.

You can use both at once.

## 2. Test it

```
npm run bot -- --test
```

You should get a message that says "koda says hi".

## 3. Give it your traders and rules

1. On the website, go to **practice** and copy at least one wallet.
2. Go to **settings > your data** and click **save a backup**.
   Choose a password for it.
3. Move `koda-backup.json` into the koda folder.
4. Put that password in `.env.local`, so the bot can open the file:

```
KODA_BACKUP_PASSWORD=the password of your backup
```

The bot saves its own file with the same password. `.env.local` itself is plain
text, so keep other people away from it.

## 4. Start it

```
npm run bot
```

Stop it with `Ctrl+C`. It saves after every check in `koda-bot.json` and goes on
from there next time. Buys from more than two minutes ago are not copied.

- **Changed your traders or rules?** Save a new backup and move it into the
  folder. The bot starts from the newest file.
- **Want the bot's trades on the website?** Load `koda-bot.json` with **load a
  backup**.
- The bot and the website each have their own account while they run, so their
  trades can differ.

## Talk to it in Telegram

With Telegram set up, you can write to your bot. It answers right away.

| Write | What happens |
| --- | --- |
| `/status` | How your paper account is doing |
| `/trades` | Your open trades |
| `/traders` | Who you copy |
| `/buy ADDRESS 20` | Buys a coin with $20. Add `-10%` to wait until it falls that far |
| `/cancel` | Drops every order that still waits |
| `/sell bonk` | Sells that coin at the current price. `/sell all` sells everything |
| `/copy ADDRESS 20` | Copies a wallet with $20 per trade. Your rules still decide |
| `/stop NAME` | Stops copying someone. Open trades stay |
| `/alert ADDRESS +50% -20%` | Tells you once when the price rises or falls that far. One of the two is enough. `/alert NAME off` drops it |
| `/alerts` | The prices you are waiting for |
| `/report ADDRESS` | How well a wallet did, and what to watch out for |
| `/plans ADDRESS` | What six selling plans would have made on their newest trades. Takes a minute or two |
| `/skips` | What the coins did that your rules skipped |
| `/pause` and `/resume` | Stops all new buys, or starts them again |

This is **paper money only**. The bot has no command for real trades.

It listens only to the chat in `KODA_TELEGRAM_CHAT`, and ignores what you wrote
while it was off. If that chat is a group, everyone in the group can use it.
These changes are saved in `koda-bot.json`, not on the website.

When two or more of your traders bought the same coin within an hour, the alert
says so.

## Price alerts

In Telegram, write `/alert`. Or on the website, add a coin to your watchlist and press **alert** to choose how far
it has to rise or fall. Save a new backup and give it to the bot, and it tells you
within about 15 seconds of the price getting there. Each alert rings once. It never
buys or sells anything.

## Buy it yourself from an alert

Each buy alert ends with a link. It opens koda on that coin, with the buy screen
ready. **The link never buys anything.** You choose the amount and press buy, and
in live mode you also approve it in your own wallet.

On a phone, your wallet is inside its own app. Add `KODA_WALLET=phantom` or
`KODA_WALLET=solflare`, and links open koda inside that app. That is a separate
browser, so choose live mode and connect your wallet there once. I followed the
public docs of both apps, but have not tested it on every phone.

## More settings

| Line in `.env.local` | What it does |
| --- | --- |
| `KODA_SCAN=on` | Tells you when a new coin starts moving and passes your rules |
| `KODA_TELL_SKIPS=on` | Also tells you about buys your rules skipped |
| `KODA_WALLET=phantom` | Opens links inside the Phantom app, or `solflare` |
| `KODA_SITE=https://...` | Links to your own copy of koda instead of the public one |
| `KODA_RPC_URL=https://...` | Uses your own Solana connection |
