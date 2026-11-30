// ── Trading Tips ────────────────────────────────────────────────────
const TRADING_TIPS = [
  'Cut losses short, let winners run — the golden rule.',
  'Your worst trade defines your risk management.',
  'Plan the trade, trade the plan — no exceptions.',
  'The trend is your friend until it bends.',
  'A 1:3 R:R with 30% win rate is still profitable.',
  'Don\'t trade revenge — trade the setup, not the loss.',
  'Journal every trade. Patterns emerge from data, not memory.',
  'Reducing position size during drawdown protects your account.',
  'The market is always right — adapt or sit out.',
  'Green days feel easy; red days build discipline.',
  'If you don\'t know where to set your stop, don\'t take the trade.',
  'Consistency beats big wins. Small edges compound.',
  'Take at least one day off per week to reset.',
  'A setup is only valid with confluence — wait for it.',
  'Your edge determines your entries; your exits protect your capital.',
  'Losses teach more than wins — review them twice.',
  'Markets cycle between trending and ranging. Adjust your style.',
  'R:R is meaningless without a positive expectancy.',
  'Trade what you see, not what you think.',
  'Patience in a setup beats urgency to be in the market.',
  'One bad trade can erase five good ones. Protect the account.',
  'If you can\'t explain your trade in one sentence, skip it.',
  'The first hour and last hour of the session carry the most volume.',
  'Adding to losers is the fastest way to the exit.',
  'Your win rate matters less than your risk-adjusted returns.',
  'The best traders are the best at saying "no."',
  'A perfect entry with no exit plan is just gambling.',
  'Fear of missing out (FOMO) is the most expensive emotion.',
  'Let profits breathe; give winners room to grow.',
  'If every trade feels urgent, none of them are.',
  'Drawdown is not the enemy — staying in drawdown is.',
  'News spikes are traps for retail traders. Let them settle.',
  'The daily chart shows the story; the 1H shows the entry.',
  'If you\'re bored watching charts, you\'re doing it right.',
  'Scared money never wins. Size down until you\'re calm.',
  'A trade journal without notes is just a scorecard.',
  'Support and resistance flip roles more often than not.',
  'The best setup is the one you\'ve seen 100 times before.',
  'Your mental state is a leading indicator. Log it.',
  'Trading is 80% psychology, 20% strategy. Act accordingly.',
  'The market rewards patience, not activity.',
  'A +EV setup with bad execution is still a losing play.',
  'Stairs up, elevator down. Protect the downside.',
  'High probability setups with low R:R can still lose money.',
  'Your trading rulebook should fit on one page.',
  'Every trade is an experiment. The outcome is just data.',
  'Winners increase position size slowly; losers decrease it immediately.',
  'Trading against the daily trend is like swimming upstream.',
  'Consistency means following your rules even when it\'s boring.',
  'Review your red days more carefully than your green ones.',
  'A mistake not journaled is a mistake you\'ll repeat.',
  'There\'s always another trade. There isn\'t always another account.',
  'Focus on process, not P&L. The results will follow.',
  'If your stop is too tight, you\'re predicting, not trading.',
  'Volume confirms price. Without it, moves are fragile.',
  'The middle of the range is no-man\'s land. Wait for edges.',
  'Your biggest win should not change your strategy.',
  'Your biggest loss should not change your strategy either.',
  'Markets gap. Position size accordingly.',
  'Trading is a business. Treat it like one or it will cost you.',
  'Emotional trades are the most expensive tuition.',
  'The hard part is not finding trades — it\'s sitting on your hands.',
  'Correlation is not causation in markets. Be careful.',
  'Ladder into winners, not into losers.',
  'The overnight hold is a separate strategy. Know the risks.',
  'Slippage and commissions add up. Factor them into every plan.',
  'A good trade can lose money. A bad trade can win. Judge the process.',
  'Overtrading is the #1 destroyer of trading accounts.',
  'The first loss is the best loss. Cut it quickly.',
  'Hoping and praying are not exit strategies.',
  'Trade size should be based on your edge, not your confidence.',
  'Markets don\'t care about your breakeven price.',
  'A well-defined risk per trade keeps you in the game longer.',
  'Taking profits is never wrong. Letting them run is a skill.',
  'If you can\'t sleep after a trade, you\'re overexposed.',
  'Losing streaks test your system. Survive them intact.',
  'Add to trades only when your thesis is confirmed, not to average down.',
  'The chart doesn\'t know your entry price. Why are you attached to it?',
  'Partial profits reduce stress and lock in gains.',
  'A scattergun approach to setups means you have no edge.',
  'Track your emotional state before each trade. Spot patterns.',
  'The best traders have the shortest losing streaks. How? They stop.',
  'Macro context matters. Know the bigger picture.',
  'Order flow tells the truth. Lagging indicators tell stories.',
  'If your entry was good, price will come back to give you a second chance.',
  'Scale out into strength, not weakness.',
  'Journaling your skipped trades can reveal hidden biases.',
  'A range day and a trend day require opposite playbooks.',
  'The market forgives nothing. Plan for the worst case.',
  'Monday openings and Friday closings have distinct behaviors.',
  'Your system doesn\'t need to be perfect, just profitable.',
  'The cost of being wrong should never exceed your comfort zone.',
  'Good entries bail out bad exits. But good exits save bad entries.',
  'Don\'t confuse a bull market with skill.',
  'Trend lines work until they don\'t. Have a plan B.',
  'Ego is the enemy of adaptation in trading.',
  'Reducing frequency often improves profitability.',
  'Session overlaps create the most liquidity and the best setups.',
  'A day without trades is still a successful day if you stuck to your rules.',
  'If you take the same trade setup 100 times, you should know your edge.',
  'Breakouts fail more often than they succeed. Wait for retests.',
  'Your stop-loss is insurance, not a suggestion.',
  'Trade management matters more than entry precision.',
  'Losses are tuition for the market university.',
  'If you\'re hesitating on a trade, your setup isn\'t triggered.',
  'The most dangerous phrase: "This time is different."',
  'Keep a "don\'t trade" list alongside your setups.',
  'How you handle a losing streak defines your trading career.',
  'Small accounts need tighter risk, not bigger dreams.',
  'The market is a discounting mechanism. Price reflects everything known.',
  'Patience is not passive — it\'s active discipline.',
  'Track your emotional P&L separately from your financial P&L.',
  'Overconfidence after wins is as dangerous as fear after losses.',
  'Let the market come to your price. Don\'t chase.',
  'A clean chart is a clear mind. Remove the noise.',
  'Your best trade might be the one you didn\'t take.',
  'The spread is your first cost. High spreads need wider stops.',
  'Session transition times (10-min candles) often trap traders.',
  'If you wouldn\'t add to a position at current price, close it.',
  'Trade in the direction of the higher timeframe.',
  'Consecutive losses signal a pause, not a double down.',
  'Recovery trading after a loss is statistically your worst setup.',
  'A trading plan without rules for when NOT to trade is incomplete.',
  'Liquidity grabs shake out weak hands before the real move.',
  'Your risk per trade should be fixed. Let your winners scale.',
  'Trading for excitement is gambling. Trading for edge is work.',
  'The P&L curve should be smooth, not a roller coaster.',
  'If you can\'t take a 3-loss streak without changing strategy, size down.',
  'Even the best traders have losing months. The difference is survival.',
  'A checklist before every trade eliminates impulse entries.',
  'Expected value (EV) matters more than win rate.',
  'The gap between knowing and doing is where losses live.',
  'Your trading environment affects your decisions. Optimize it.',
  'Trade the process, not the outcome. Every. Single. Time.',
  'Detach your self-worth from your P&L. You are not your trades.',
];

let _tipInterval = null;

function rotateTip() {
  const el = document.getElementById('trading-tip');
  if (!el) return;
  const tip = TRADING_TIPS[Math.floor(Math.random() * TRADING_TIPS.length)];
  el.classList.add('fade');
  setTimeout(function() {
    if (typeof icon === 'function' && typeof esc === 'function') {
      el.innerHTML = icon('sparkles', 12) + ' <span>' + esc(tip) + '</span>';
    } else {
      el.textContent = tip;
    }
    el.classList.remove('fade');
  }, 400);
}

function startTipRotation() {
  if (_tipInterval) clearInterval(_tipInterval);
  rotateTip();
  _tipInterval = setInterval(rotateTip, 10000);
}

// INIT
initSupabase();
loadSavedTheme();

renderStrategySwitcher();
showPage('dashboard');
loadSavedBg();
initSidebar();
startTipRotation();
// Defer effect init until after the browser has finished layout,
// so canvas.width/height are correct (fixes file:// and cold-load in normal browsers)
requestAnimationFrame(function() {
  requestAnimationFrame(function() {
    try {
      if (localStorage.getItem('tp_fx_enabled') === '0') return;
      const name = (typeof _resolveActiveEffectName === 'function') ? _resolveActiveEffectName() : localStorage.getItem('tp_theme_name');
      if (name && window.applyThemeEffect) applyThemeEffect(name);
    } catch(e) {}
  });
});
