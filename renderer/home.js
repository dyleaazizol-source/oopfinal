// renderer/home.js

window.addEventListener("DOMContentLoaded", () => {
  const quoteText   = document.getElementById("quoteText");
  const quoteAuthor = document.getElementById("quoteAuthor");
  const quoteStatus = document.getElementById("quoteStatus");
  const btnRefresh  = document.getElementById("refreshQuote");

  const FALLBACK_QUOTES = [
    { q: "A room without books is like a body without a soul.", a: "Cicero" },
    { q: "So many books, so little time.", a: "Frank Zappa" },
    { q: "Today a reader, tomorrow a leader.", a: "Margaret Fuller" },
    { q: "Reading is essential for those who seek to rise above the ordinary.", a: "Jim Rohn" },
  ];
  const randFb = () => FALLBACK_QUOTES[Math.floor(Math.random()*FALLBACK_QUOTES.length)];

  // util: timeout wrapper
  const withTimeout = (p, ms = 3000) =>
    Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

  async function fetchZenQuote() {
    const r = await withTimeout(fetch("https://zenquotes.io/api/random"));
    const d = await r.json();
    if (!Array.isArray(d) || !d[0]?.q) throw new Error("bad zen payload");
    return { q: d[0].q, a: d[0].a || "Unknown" };
  }

  async function fetchQuotable() {
    const r = await withTimeout(fetch("https://api.quotable.io/random?tags=books|reading|inspirational"));
    const d = await r.json();
    if (!d?.content) throw new Error("bad quotable payload");
    return { q: d.content, a: d.author || "Unknown" };
  }

  function renderQuote({ q, a }) {
    if (quoteText)   quoteText.textContent = `“${q}”`;
    if (quoteAuthor) quoteAuthor.textContent = `— ${a}`;
  }

  async function loadQuote() {
    try {
      if (quoteStatus) quoteStatus.textContent = "Fetching quote…";
      let quote;
      try {
        quote = await fetchZenQuote();
      } catch {
        quote = await fetchQuotable();
      }
      renderQuote(quote);
      if (quoteStatus) quoteStatus.textContent = "Tip: click Refresh for a new quote.";
    } catch (e) {
      // ultimate fallback
      renderQuote(randFb());
      if (quoteStatus) quoteStatus.textContent = "Showing offline quote (API not available).";
    }
  }

  if (btnRefresh) btnRefresh.addEventListener("click", loadQuote);

  // run once
  loadQuote();
});
