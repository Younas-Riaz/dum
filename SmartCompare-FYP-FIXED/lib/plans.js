export const PLANS = [
  { id: 'free', name: 'Free', price: 0, tracking: 3, features: ['Compare up to 3 products', '3 price alerts', 'Live store search', 'Albert AI Assistant', 'Dark / light mode'] },
  { id: 'basic', name: 'Basic', price: 999, tracking: 20, popular: true, features: ['Everything in Free', '20 price alerts', 'Full price history', 'Saved comparisons', 'Email support'] },
  { id: 'premium', name: 'Premium', price: 2499, tracking: Infinity, features: ['Everything in Basic', 'Unlimited price alerts', 'Priority live-store results', 'Priority support', 'Early access to new stores'] },
];
export const planOf = (id) => PLANS.find((p) => p.id === id) || PLANS[0];
