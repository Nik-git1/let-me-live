#!/bin/zsh
set -e
cd "${0:A:h}"
if [[ ! -x node_modules/.bin/wrangler ]]; then npm ci; fi
npm run dev
