"scripts": {
  "dev": "next dev --experimental-https --experimental-https-key ./certificates/localhost-key.pem --experimental-https-cert ./certificates/localhost.pem --turbopack -p 443",
  "build": "next build",
  "start": "next start -p 443",
  "lint": "next lint",
  "format": "prettier --write .",
  "format-check": "prettier --check ."
},