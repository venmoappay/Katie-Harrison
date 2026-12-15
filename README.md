# Katie-Harrison payment page

The GitHub Pages site is static; payment orders are created by the Node API deployed
separately on Render. The gateway API key must only be stored in Render's environment
variables, never in browser code.

## Deploy the payment API

1. In Render, choose **New → Blueprint**, connect this repository, and deploy
   `render.yaml`.
2. Enter the Paymegate key when Render requests `PAYMEGATE_API_KEY`.
3. Check that `https://katie-harrison-payment-api.onrender.com/api/health` returns
   JSON with `"configured": true`. If Render assigns a different service URL, update
   `PAYMENT_API_BASE_URL` in `payment-config.js` to that URL and push the change.
4. Open [the GitHub Pages site](https://venmoappay.github.io/Katie-Harrison/).

The first request may take a little longer while Render starts a sleeping free
service. If the health endpoint reports `"configured": false`, set the key in the
Render service's environment settings and redeploy.

For local development, create `.env` using `.env.example`, then run `npm start` and
open `http://localhost:3000`.
