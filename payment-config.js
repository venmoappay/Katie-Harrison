window.PAYMENT_API_BASE_URL =
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? window.location.origin
    : 'https://katie-harrison-payment-api.onrender.com';
