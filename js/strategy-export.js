// ============================================================
// STRATEGY AI REPORT EXPORT — Text-only Markdown (.md)
//
// Exports a single strategy's complete trading record, stats,
// rule adherence, emotion breakdown, trade notes, and daily
// journal reflections — strictly WITHOUT screenshots or image
// data — formatted for pasting or uploading to any AI tool to
// diagnose trading mistakes.
// ============================================================

const StrategyExport = (() => {
  const _Stats = (typeof Stats !== 'undefined')
    ? Stats
    : (typeof require === 'function' ? require('./stats.js') : null);

  const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const TF_ORDER = ['Weekly', 'Daily', '4H', '1H', '30M', '15M', '5M'];

  function _num(v) {
    const x = typeof v === 'number' ? v : parseFloat(v);
    return isNaN(x) ? 0 : x;
  }

  function _fmtPct(v) {
    const n = _num(v);
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }

  function _fmtNum(v, decimals) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    if (!Number.isFinite(v)) return '∞';
    return Number(v).toFixed(decimals === undefined ? 2 : decimals);
  }

  function _cleanCell(str) {
    return String(str == null ? '' : str)
      .replace(/\r?\n+/g, ' ')
      .replace(/\|/g, '\\|')
      .trim();
  }

  function _cleanBlock(str) {
    return String(str == null ? '' : str).replace(/\r\n/g, '\n').trim();
  }

  function _dateTs(s) {
    if (!s) return 0;
    const str = String(s).trim();
    const d = /^\d{4}-\d{2}-\d{2}$/.test(str) ? new Date(str + 'T12:00:00') : new Date(str);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  }

  function _dayOfWeek(dateStr) {
    const ts = _dateTs(dateStr);
    if (!ts) return null;
    return DAYS_OF_WEEK[new Date(ts).getDay()] || null;
  }

  function slugifyFilename(name) {
    const clean = String(name || 'strategy')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return clean || 'strategy';
  }

  function _summarizeGroup(trades) {
    const count = trades.length;
    const wins = trades.filter(t => t.result === 'Win').length;
    const losses = trades.filter(t => t.result === 'Loss').length;
    const be = count - wins - losses;
    const totalPnl = _Stats ? _Stats.sumPct(trades) : trades.reduce((s, t) => s + _num(t.resultPct), 0);
    const nonBe = wins + losses;
    const wr = nonBe > 0 ? Math.round((wins / nonBe) * 100) + '%' : '—';
    return {
      count,
      wins,
      losses,
      be,
      winRate: wr,
      totalPnl,
      avgPnl: count ? totalPnl / count : 0
    };
  }

  function _buildGroupTable(headers, rows) {
    if (!rows.length) return '';
    const lines = [
      '| ' + headers.join(' | ') + ' |',
      '| ' + headers.map((_, idx) => (idx === 0 ? '---' : '---:')).join(' | ') + ' |'
    ];
    rows.forEach(r => {
      lines.push('| ' + r.map(_cleanCell).join(' | ') + ' |');
    });
    return lines.join('\n');
  }

  function _computeRuleViolations(trades) {
    const byRule = new Map();
    trades.forEach(t => {
      const items = t && t.checklist && Array.isArray(t.checklist.items) ? t.checklist.items : [];
      items.forEach(it => {
        if (!it || !it.text) return;
        const label = String(it.text).trim();
        if (!label) return;
        const key = label.toLowerCase();
        if (!byRule.has(key)) {
          byRule.set(key, {
            text: label,
            required: !!it.required,
            followed: [],
            missed: []
          });
        }
        const rec = byRule.get(key);
        if (it.required) rec.required = true;
        if (it.checked) rec.followed.push(t);
        else rec.missed.push(t);
      });
    });
    return [...byRule.values()]
      .map(r => {
        const m = _summarizeGroup(r.missed);
        const f = _summarizeGroup(r.followed);
        return {
          text: r.text,
          required: r.required,
          followedCount: f.count,
          missedCount: m.count,
          missedWinRate: m.winRate,
          missedPnl: m.totalPnl,
          followedPnl: f.totalPnl
        };
      })
      .sort((a, b) => a.missedPnl - b.missedPnl || b.missedCount - a.missedCount || a.text.localeCompare(b.text));
  }

  function _filterStrategyLogs(dailyLogs, strategyId) {
    if (!dailyLogs || typeof dailyLogs !== 'object' || !strategyId) return [];
    const suffix = '_' + strategyId;
    const out = [];
    Object.entries(dailyLogs).forEach(([key, log]) => {
      if (!log || typeof log !== 'object') return;
      const matches = (log.accountId && log.accountId === strategyId) || key.endsWith(suffix);
      if (!matches) return;
      const generalNotes = _cleanBlock(log.generalNotes);
      const tfNotes = [];
      const tfData = (log.timeframeData && typeof log.timeframeData === 'object') ? log.timeframeData : {};
      const orderedTfs = [...TF_ORDER, ...Object.keys(tfData).filter(k => !TF_ORDER.includes(k))];
      const seenTf = new Set();
      orderedTfs.forEach(tf => {
        if (seenTf.has(tf)) return;
        seenTf.add(tf);
        const entry = tfData[tf];
        const comment = entry ? _cleanBlock(entry.comment || entry.note) : '';
        if (comment) tfNotes.push({ tf, comment });
      });
      if (!generalNotes && !tfNotes.length) return;
      out.push({
        date: String(log.date || key.slice(0, 10) || ''),
        generalNotes,
        tfNotes
      });
    });
    return out.sort((a, b) => _dateTs(a.date) - _dateTs(b.date) || a.date.localeCompare(b.date));
  }

  // ── Pure Markdown Generator (unit-tested in Node) ──────────────────────────
  function generateStrategyMarkdown(strategy, dailyLogs, opts) {
    const s = strategy || { id: 'default', name: 'Strategy', trades: [] };
    const options = opts || {};
    const beThreshold = (options.beThreshold !== undefined && options.beThreshold !== null) ? options.beThreshold : 0.1;
    const exportedAt = options.exportedAt || new Date().toISOString().slice(0, 10);

    const trades = [...(Array.isArray(s.trades) ? s.trades : [])]
      .map(t => {
        const pct = _num(t.resultPct);
        const res = t.result || (_Stats ? _Stats.classifyResult(pct, beThreshold) : (Math.abs(pct) < beThreshold ? 'BE' : (pct > 0 ? 'Win' : 'Loss')));
        return Object.assign({}, t, { resultPct: pct, result: res });
      })
      .sort((a, b) => _dateTs(a.date) - _dateTs(b.date));

    const stratLogs = _filterStrategyLogs(dailyLogs, s.id);
    const out = [];

    // 1) Header + Ready-to-Use AI Analysis Prompt
    out.push(`# Trading Strategy Review — ${s.name || 'Unnamed Strategy'}`);
    out.push('');
    out.push(`> **Exported:** ${exportedAt} · **Format:** Text-only Markdown (screenshots excluded for clean AI analysis) · **Trades:** ${trades.length} · **Journal Days with Notes:** ${stratLogs.length}`);
    out.push('');
    out.push('## AI Coaching Instructions');
    out.push('');
    out.push('Act as an objective, data-driven trading performance coach. Analyze my complete trading data below for this strategy and tell me:');
    out.push('1. **My Top 5 Biggest Mistakes** ranked by P&L cost, citing specific trades/dates as evidence.');
    out.push('2. **Rule-Breaking & Discipline Leaks** — which playbook rules cost me the most money when skipped.');
    out.push('3. **Psychological & Emotional Patterns** — which emotions/mindsets correlate with my worst losses or tilt streaks.');
    out.push('4. **Trade Management & Exit Leaks** — compare actual `Result %` vs `Max % Reached` to spot winners cut too early, winners turned into losers, or oversized losses.');
    out.push('5. **Edge vs Drag** — which symbols, sessions, directions, days of the week, and setup tags make money vs bleed money.');
    out.push('6. **Action Plan for My Next 20 Trades** — 3–5 concrete, measurable rules to immediately cut my biggest leaks.');
    out.push('');

    // 2) Headline Performance Summary
    out.push('## 1. Performance Summary');
    out.push('');
    if (!trades.length) {
      out.push('_No trades logged in this strategy yet._');
      out.push('');
    } else {
      const wins = trades.filter(t => t.result === 'Win');
      const losses = trades.filter(t => t.result === 'Loss');
      const bes = trades.filter(t => t.result === 'BE');
      const sumPct = _Stats ? _Stats.sumPct(trades) : trades.reduce((a, t) => a + t.resultPct, 0);
      const compPct = _Stats ? _Stats.compoundedPct(trades) : sumPct;
      const wr = _Stats ? _Stats.winRate(trades) : 0;
      const pf = _Stats ? _Stats.profitFactor(trades) : null;
      const pr = _Stats ? _Stats.payoffRatio(trades) : null;
      const maxDd = _Stats ? _Stats.maxDrawdown(trades) : 0;
      const expectancy = sumPct / trades.length;
      const avgWin = wins.length ? wins.reduce((a, t) => a + t.resultPct, 0) / wins.length : null;
      const avgLoss = losses.length ? losses.reduce((a, t) => a + t.resultPct, 0) / losses.length : null;
      const best = trades.reduce((m, t) => (t.resultPct > m.resultPct ? t : m), trades[0]);
      const worst = trades.reduce((m, t) => (t.resultPct < m.resultPct ? t : m), trades[0]);
      const rrTrades = trades.filter(t => t.rr !== null && t.rr !== undefined && t.rr !== '' && !isNaN(parseFloat(t.rr)));
      const avgMaxMove = rrTrades.length ? rrTrades.reduce((a, t) => a + _num(t.rr), 0) / rrTrades.length : null;
      const dates = trades.map(t => String(t.date || '').slice(0, 10)).filter(Boolean);
      const dateRange = dates.length ? `${dates[0]} to ${dates[dates.length - 1]}` : '—';

      out.push(_buildGroupTable(
        ['Metric', 'Value'],
        [
          ['Date Range', dateRange],
          ['Total Trades', `${trades.length} (${wins.length} Wins / ${losses.length} Losses / ${bes.length} BE)`],
          ['Win Rate (excl. BE)', `${wr}%`],
          ['Total P&L % (sum)', _fmtPct(sumPct)],
          ['Compounded Return %', _fmtPct(compPct)],
          ['Expectancy / Trade', _fmtPct(expectancy)],
          ['Average Win %', avgWin !== null ? _fmtPct(avgWin) : '—'],
          ['Average Loss %', avgLoss !== null ? _fmtPct(avgLoss) : '—'],
          ['Profit Factor', _fmtNum(pf, 2)],
          ['Payoff Ratio (Avg Win / Avg Loss)', _fmtNum(pr, 2)],
          ['Max Drawdown (sum %)', `-${_fmtNum(maxDd, 2)}%`],
          ['Best Trade', `${_fmtPct(best.resultPct)} (${best.symbol || '?'} on ${String(best.date || '').slice(0, 10)})`],
          ['Worst Trade', `${_fmtPct(worst.resultPct)} (${worst.symbol || '?'} on ${String(worst.date || '').slice(0, 10)})`],
          ['Avg Max % Reached (MFE)', avgMaxMove !== null ? _fmtPct(avgMaxMove) : '—'],
          ['Breakeven Threshold', `±${beThreshold}%`]
        ]
      ));
      out.push('');
    }

    // 3) Playbook Rules & Discipline Cost
    const rules = Array.isArray(s.checklistRules) ? s.checklistRules.filter(r => r && r.text) : [];
    const adh = _Stats ? _Stats.calcAdherenceStats(trades, 80) : null;
    const ruleViolations = _computeRuleViolations(trades);

    if (rules.length || (adh && adh.scoredCount > 0)) {
      out.push('## 2. Playbook Rules & Discipline');
      out.push('');
      if (rules.length) {
        out.push('**Configured Playbook Checklist:**');
        rules.forEach((r, idx) => {
          out.push(`${idx + 1}. ${r.text}${r.required ? ' `[REQUIRED]`' : ''}`);
        });
        out.push('');
      }
      if (adh && adh.scoredCount > 0) {
        out.push(`- **Scored Trades:** ${adh.scoredCount} / ${trades.length} (Average Rule Adherence: **${adh.avgScore}%**, Required Rule Missed on **${adh.missedRequiredCount}** trades)`);
        out.push('');
        out.push(_buildGroupTable(
          ['Discipline Bucket', 'Trades', 'Wins', 'Losses', 'Win Rate', 'Total P&L', 'Avg P&L'],
          [
            ['Followed Plan (≥ 80%)', String(adh.followed.count), String(adh.followed.wins), String(adh.followed.losses), adh.followed.winRate !== null ? adh.followed.winRate + '%' : '—', _fmtPct(adh.followed.totalPnl), _fmtPct(adh.followed.avgPnl)],
            ['Rule Break (< 80%)', String(adh.broken.count), String(adh.broken.wins), String(adh.broken.losses), adh.broken.winRate !== null ? adh.broken.winRate + '%' : '—', _fmtPct(adh.broken.totalPnl), _fmtPct(adh.broken.avgPnl)]
          ]
        ));
        out.push('');
      }
      if (ruleViolations.length) {
        out.push('**Per-Rule Breakdown (Sorted by Cost When Missed):**');
        out.push('');
        out.push(_buildGroupTable(
          ['Rule', 'Required', 'Followed', 'Missed', 'WR When Missed', 'P&L When Missed', 'P&L When Followed'],
          ruleViolations.map(r => [
            r.text,
            r.required ? 'Yes' : 'No',
            String(r.followedCount),
            String(r.missedCount),
            r.missedCount ? r.missedWinRate : '—',
            r.missedCount ? _fmtPct(r.missedPnl) : '—',
            r.followedCount ? _fmtPct(r.followedPnl) : '—'
          ])
        ));
        out.push('');
      }
    }

    // 4) Performance Breakdowns
    const emoRows = _Stats ? _Stats.calcEmotionBreakdown(trades) : [];
    const buildGroupedRows = (keyFn) => {
      const map = new Map();
      trades.forEach(t => {
        const keys = keyFn(t);
        keys.forEach(k => {
          if (!map.has(k)) map.set(k, []);
          map.get(k).push(t);
        });
      });
      return [...map.entries()]
        .map(([label, arr]) => Object.assign({ label }, _summarizeGroup(arr)))
        .sort((a, b) => a.totalPnl - b.totalPnl || b.count - a.count);
    };

    if (trades.length) {
      out.push('## 3. Performance Breakdowns (Weakest P&L First)');
      out.push('');

      if (emoRows.length) {
        out.push('### Mindset & Emotions');
        out.push('');
        const emoSorted = [...emoRows].sort((a, b) => a.totalPnl - b.totalPnl || b.count - a.count);
        out.push(_buildGroupTable(
          ['Emotion / Mindset', 'Trades', 'Wins', 'Losses', 'Win Rate', 'Total P&L', 'Avg P&L'],
          emoSorted.map(r => [
            r.emotion, String(r.count), String(r.wins), String(r.losses),
            r.winRate !== null ? r.winRate + '%' : '—', _fmtPct(r.totalPnl), _fmtPct(r.avgPnl)
          ])
        ));
        out.push('');
      }

      const sessionRows = buildGroupedRows(t => [t.session ? String(t.session).trim() : 'Unspecified']);
      if (sessionRows.length) {
        out.push('### By Session');
        out.push('');
        out.push(_buildGroupTable(
          ['Session', 'Trades', 'Wins', 'Losses', 'Win Rate', 'Total P&L', 'Avg P&L'],
          sessionRows.map(r => [r.label, String(r.count), String(r.wins), String(r.losses), r.winRate, _fmtPct(r.totalPnl), _fmtPct(r.avgPnl)])
        ));
        out.push('');
      }

      const symbolRows = buildGroupedRows(t => [t.symbol ? String(t.symbol).trim().toUpperCase() : 'Unspecified']);
      if (symbolRows.length) {
        out.push('### By Symbol');
        out.push('');
        out.push(_buildGroupTable(
          ['Symbol', 'Trades', 'Wins', 'Losses', 'Win Rate', 'Total P&L', 'Avg P&L'],
          symbolRows.map(r => [r.label, String(r.count), String(r.wins), String(r.losses), r.winRate, _fmtPct(r.totalPnl), _fmtPct(r.avgPnl)])
        ));
        out.push('');
      }

      const dirRows = buildGroupedRows(t => [t.direction || 'Unspecified']);
      if (dirRows.length) {
        out.push('### By Direction');
        out.push('');
        out.push(_buildGroupTable(
          ['Direction', 'Trades', 'Wins', 'Losses', 'Win Rate', 'Total P&L', 'Avg P&L'],
          dirRows.map(r => [r.label, String(r.count), String(r.wins), String(r.losses), r.winRate, _fmtPct(r.totalPnl), _fmtPct(r.avgPnl)])
        ));
        out.push('');
      }

      const dowRows = buildGroupedRows(t => {
        const d = _dayOfWeek(t.date);
        return d ? [d] : [];
      });
      if (dowRows.length) {
        out.push('### By Day of Week');
        out.push('');
        out.push(_buildGroupTable(
          ['Day', 'Trades', 'Wins', 'Losses', 'Win Rate', 'Total P&L', 'Avg P&L'],
          dowRows.map(r => [r.label, String(r.count), String(r.wins), String(r.losses), r.winRate, _fmtPct(r.totalPnl), _fmtPct(r.avgPnl)])
        ));
        out.push('');
      }

      const tagRows = buildGroupedRows(t => Array.isArray(t.tags) ? t.tags.map(x => String(x || '').trim()).filter(Boolean) : []);
      if (tagRows.length) {
        out.push('### By Setup Tag');
        out.push('');
        out.push(_buildGroupTable(
          ['Tag', 'Trades', 'Wins', 'Losses', 'Win Rate', 'Total P&L', 'Avg P&L'],
          tagRows.map(r => [r.label, String(r.count), String(r.wins), String(r.losses), r.winRate, _fmtPct(r.totalPnl), _fmtPct(r.avgPnl)])
        ));
        out.push('');
      }

      // Give-back / Trade Management signals (trades where Max % Reached was meaningfully positive but closed much lower or red)
      const givebacks = trades
        .filter(t => t.rr !== null && t.rr !== undefined && t.rr !== '' && !isNaN(parseFloat(t.rr)))
        .map(t => {
          const mfe = _num(t.rr);
          const giveback = mfe - t.resultPct;
          return { t, mfe, giveback };
        })
        .filter(x => x.mfe >= 0.5 && x.giveback >= 0.5 && (x.t.result !== 'Win' || x.t.resultPct < x.mfe * 0.5))
        .sort((a, b) => b.giveback - a.giveback)
        .slice(0, 15);

      if (givebacks.length) {
        out.push('### Profit Give-Back & Exit Signals (Reached ≥ +0.5% MFE, Gave Back ≥ 0.5%)');
        out.push('');
        out.push(_buildGroupTable(
          ['Date', 'Symbol', 'Dir', 'Max % Reached', 'Final Result %', 'Give-Back', 'Emotions / Notes'],
          givebacks.map(({ t, mfe, giveback }) => [
            String(t.date || '').slice(0, 10),
            t.symbol || '—',
            t.direction || '—',
            _fmtPct(mfe),
            _fmtPct(t.resultPct),
            `-${giveback.toFixed(2)}%`,
            [
              Array.isArray(t.emotions) && t.emotions.length ? t.emotions.join(', ') : '',
              _cleanCell(t.notes || '')
            ].filter(Boolean).join(' — ') || '—'
          ])
        ));
        out.push('');
      }
    }

    // 5) Complete Chronological Trade Log (text-only, no screenshots)
    out.push('## 4. Complete Trade Log (Chronological, No Screenshots)');
    out.push('');
    if (!trades.length) {
      out.push('_No trades recorded._');
      out.push('');
    } else {
      trades.forEach((t, idx) => {
        const dateStr = String(t.date || 'No date').slice(0, 16).replace('T', ' ');
        const sym = t.symbol || 'UNKNOWN';
        const dir = t.direction || '?';
        const mfeStr = (t.rr !== null && t.rr !== undefined && t.rr !== '' && !isNaN(parseFloat(t.rr)))
          ? ` | Max Reached: ${_fmtPct(t.rr)}`
          : '';
        const sessStr = t.session ? ` | Session: ${t.session}` : '';
        const lotsStr = (t.lots !== null && t.lots !== undefined && t.lots !== '') ? ` | Size: ${t.lots}` : '';
        out.push(`### #${idx + 1} · ${dateStr} · ${sym} ${dir} · ${t.result} (${_fmtPct(t.resultPct)})${mfeStr}${sessStr}${lotsStr}`);

        const tags = Array.isArray(t.tags) ? t.tags.filter(Boolean) : [];
        const emotions = Array.isArray(t.emotions) ? t.emotions.filter(Boolean) : [];
        if (tags.length) out.push(`- **Tags:** ${tags.join(', ')}`);
        if (emotions.length) out.push(`- **Mindset / Emotions:** ${emotions.join(', ')}`);

        if (t.checklist && t.checklist.total > 0) {
          const missed = (Array.isArray(t.checklist.items) ? t.checklist.items : [])
            .filter(it => it && !it.checked && it.text)
            .map(it => it.text + (it.required ? ' [REQUIRED]' : ''));
          const reqFlag = t.checklist.missedRequired ? ' (REQUIRED RULE MISSED)' : '';
          out.push(`- **Checklist Score:** ${t.checklist.score}% (${t.checklist.passed}/${t.checklist.total})${reqFlag}`);
          if (missed.length) out.push(`- **Missed Rules:** ${missed.join('; ')}`);
        }

        const notes = _cleanBlock(t.notes);
        if (notes) out.push(`- **Trade Notes:** ${notes.replace(/\n+/g, ' / ')}`);

        // Include only text comments from trade charts (strictly skip images/dataUrl)
        if (t.charts && typeof t.charts === 'object') {
          const chartComments = [];
          const orderedTfs = [...TF_ORDER, ...Object.keys(t.charts).filter(k => !TF_ORDER.includes(k))];
          const seen = new Set();
          orderedTfs.forEach(tf => {
            if (seen.has(tf)) return;
            seen.add(tf);
            const ch = t.charts[tf];
            const txt = ch ? _cleanBlock(ch.comment || ch.note) : '';
            if (txt) chartComments.push(`${tf}: ${txt.replace(/\n+/g, ' ')}`);
          });
          if (chartComments.length) out.push(`- **Chart Notes:** ${chartComments.join(' | ')}`);
        }
        out.push('');
      });
    }

    // 6) Daily Journal Reflections (text-only, no screenshots)
    if (stratLogs.length) {
      out.push('## 5. Daily Journal Reflections (No Screenshots)');
      out.push('');
      stratLogs.forEach(log => {
        out.push(`### ${log.date}`);
        if (log.generalNotes) {
          out.push(`- **Session Notes:** ${log.generalNotes.replace(/\n+/g, '\n  ')}`);
        }
        log.tfNotes.forEach(({ tf, comment }) => {
          out.push(`- **${tf} Analysis:** ${comment.replace(/\n+/g, ' ')}`);
        });
        out.push('');
      });
    }

    return out.join('\n').trimEnd() + '\n';
  }

  // ── Browser UI Helpers ─────────────────────────────────────────────────────
  function populateSelector() {
    const sel = document.getElementById('ai-export-strategy');
    if (!sel || typeof accounts === 'undefined' || !Array.isArray(accounts)) return;
    const prevVal = sel.value;
    const fallback = (typeof currentAccountId !== 'undefined' && currentAccountId) || (accounts[0] && accounts[0].id) || '';
    sel.innerHTML = accounts.map(ac => {
      const cnt = (ac.trades || []).length;
      const label = `${ac.name} (${cnt} ${cnt === 1 ? 'trade' : 'trades'})`;
      return `<option value="${esc(ac.id)}">${esc(label)}</option>`;
    }).join('');
    if (prevVal && accounts.some(a => a.id === prevVal)) sel.value = prevVal;
    else if (fallback && accounts.some(a => a.id === fallback)) sel.value = fallback;
  }

  function _resolveStrategy(strategyId) {
    if (typeof accounts === 'undefined' || !Array.isArray(accounts) || !accounts.length) return null;
    const sel = document.getElementById('ai-export-strategy');
    const targetId = strategyId || (sel && sel.value) || (typeof currentAccountId !== 'undefined' ? currentAccountId : accounts[0].id);
    return accounts.find(a => a.id === targetId) || accounts[0];
  }

  function _buildForBrowser(strategyId) {
    const strat = _resolveStrategy(strategyId);
    if (!strat) return null;
    const logs = (typeof dailyLogs !== 'undefined' && dailyLogs) ? dailyLogs : {};
    const beThreshold = (typeof getBeThreshold === 'function') ? getBeThreshold() : 0.1;
    const today = (typeof localDateStr === 'function') ? localDateStr() : new Date().toISOString().slice(0, 10);
    const md = generateStrategyMarkdown(strat, logs, { beThreshold, exportedAt: today });
    const filename = `${slugifyFilename(strat.name)}-ai-analysis-${today}.md`;
    return { strat, md, filename };
  }

  function downloadMarkdown(strategyId) {
    const built = _buildForBrowser(strategyId);
    if (!built) { showToast('No strategy found to export'); return; }
    const blob = new Blob([built.md], { type: 'text/markdown;charset=utf-8' });
    if (typeof _download === 'function') {
      _download(blob, built.filename);
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = built.filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    const cnt = (built.strat.trades || []).length;
    const sizeStr = (typeof formatBytes === 'function') ? formatBytes(blob.size) : (blob.size + ' B');
    showToast(`✅ Exported "${built.strat.name}" for AI analysis (${cnt} ${cnt === 1 ? 'trade' : 'trades'} · ${sizeStr}, no screenshots)`);
  }

  async function copyMarkdown(strategyId) {
    const built = _buildForBrowser(strategyId);
    if (!built) { showToast('No strategy found to copy'); return; }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(built.md);
      } else {
        const ta = document.createElement('textarea');
        ta.value = built.md;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      const cnt = (built.strat.trades || []).length;
      showToast(`✅ Copied "${built.strat.name}" AI report (${cnt} ${cnt === 1 ? 'trade' : 'trades'}, no screenshots) — paste into any AI`);
    } catch (e) {
      showToast('❌ Could not copy to clipboard — use Download .md instead');
    }
  }

  return {
    slugifyFilename,
    generateStrategyMarkdown,
    populateSelector,
    downloadMarkdown,
    copyMarkdown
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    slugifyFilename: StrategyExport.slugifyFilename,
    generateStrategyMarkdown: StrategyExport.generateStrategyMarkdown
  };
}
