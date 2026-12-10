module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).json({ url: process.env.SUPABASE_URL || '', key: process.env.SUPABASE_ANON_KEY || '', vapid: process.env.VAPID_PUBLIC_KEY || '', pp: process.env.PAYPAL_CLIENT_ID || '', ppOn: !!(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET) });
};
