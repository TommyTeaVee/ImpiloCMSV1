const rateLimit = require("express-rate-limit");

const make = (windowMinutes, max, message) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message },
  });

// Everything under /api: generous, stops floods.
const apiLimiter = make(1, 300, "Too many requests, slow down.");

// Editorial login: slows password guessing.
const loginLimiter = make(15, 10, "Too many login attempts. Try again in 15 minutes.");

// Anonymous reader account creation.
const identityLimiter = make(60, 30, "Too many sign-ups from this network. Try again later.");

// Username attempts (the once-a-day rule is enforced separately in the controller).
const usernameLimiter = make(60, 20, "Too many username attempts. Try again later.");

// Game scores: a real player finishes at most a few runs a minute.
const gameScoreLimiter = make(10, 60, "Too many scores sent. Try again in a few minutes.");

// Newsletter sign-up: a few per hour per visitor, so the form can't be used to email-bomb people.
const subscribeLimiter = make(60, 6, "Too many sign-ups from this connection. Please try again later.");

// Contact form: a handful of messages per hour per visitor.
const enquiryLimiter = make(60, 8, "Too many messages from this connection. Please email info@impilomag.co.za instead.");

// comments: a person posting more than 6 in 10 minutes is flooding
const commentLimiter = make(10, 6, "You're commenting very fast. Please wait a few minutes.");
// likes and reports
const reactLimiter = make(1, 40, "Slow down a little.");

module.exports = { commentLimiter, reactLimiter, enquiryLimiter, subscribeLimiter, apiLimiter, loginLimiter, identityLimiter, usernameLimiter, gameScoreLimiter };
// NOTE: the default store is in memory, per pm2 process. With "instances: max" the real limit is
// multiplied by the number of CPU cores. Use fewer instances (see ecosystem.config.js).