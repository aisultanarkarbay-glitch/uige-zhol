# Үйге жол — ипотека туралы ақпараттық сайт

Static website (HTML + CSS + vanilla JS, no build step, no dependencies).

## Files
- `index.html` — all page content (Kazakh)
- `css/styles.css` — design, animations, responsive layout
- `js/main.js` — mortgage calculator, bank comparison table, contact form, navigation

## Run
Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000

## Placeholders to replace before going live
- WhatsApp / phone number: `77055525764` — in `index.html` (2 links + `tel:`) and `WA_NUMBER` in `js/main.js`
- Email: `gsanysbaeva@gmail.com`; hours: Mon–Sat 10:00–18:00
- Sample programs (`index.html`) and fictional banks (`BANKS` array in `js/main.js`) — all marked as examples
- The contact form is a demo (no backend); connect it to your server or form service in `js/main.js`

## Live site
https://aisultanarkarbay-glitch.github.io/uige-zhol/ (GitHub Pages, branch `main`, folder `/`)
