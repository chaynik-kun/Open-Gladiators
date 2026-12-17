const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname,name),'utf8').trim();
fs.writeFileSync(path.join(__dirname,'index.html'),`<!doctype html>
<html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Open Gladiators · Offline HUD</title>
<style>${read('ui-preview.css')}</style>
<main id="preview"></main>
<script>${read('ui-preview.js')}</script>
<script>OpenGladiatorsUiPreview.mount(document.getElementById('preview'));</script>
</html>\n`);
