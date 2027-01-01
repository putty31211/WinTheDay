# Win the Day

Daily meals, calories, water, exercise and steps. No server or build step required.

## GitHub Pages
Open https://putty31211.github.io/WinTheDay/ in iPhone Safari. Use Share → Add to Home Screen and turn on Open as Web App. Open the Home Screen app before entering data.

## Food search
In Win the Day Settings choose Connect USDA key. Paste a personal [USDA FoodData Central API key](https://fdc.nal.usda.gov/api-key-signup/) into the app only. Never commit a key or backup. A sample search verifies it. A separate passphrase encrypts the key locally with AES-GCM and PBKDF2. Without a passphrase the key lasts until reload. To change a forgotten passphrase, replace the key. USDA receives the key and query directly. Results use kcal per 100 g. For 150 g use 1.5 servings.

## Privacy
Manual logs stay in browser storage, unencrypted. Only host on a trusted origin. Other sites on the same GitHub Pages hostname share browser storage. Only use an account where you trust the other sites. Don't upload personal information. Backups contain private logs but exclude credentials. Clearing browser data can remove logs and saved credentials. Export a backup in Settings before switching sites or devices. Restore replaces the destination log.
Apple Watch sync is optional. Sign in under Settings → Apple Watch sync and follow the iPhone Shortcut instructions. Step totals and timestamps are stored in Supabase. Check-ins use Eastern time. Keep the write token private.
