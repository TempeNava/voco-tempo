#!/bin/sh
# Regenerates style.js from tempo.css. Run after editing tempo.css.
node -e "require('fs').writeFileSync('style.js','globalThis.__TEMPO_CSS='+JSON.stringify(require('fs').readFileSync('tempo.css','utf8'))+';')"
