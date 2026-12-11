/* Dojo 5.0 fundraising page (/donations/ and /donations/<area>/).
   Markup: _includes/fundraising-page.html. Data: _data/fundraising.yml. Styles: static/css/donations.css.

   Screens are hash addresses:
     (none)                  the project list
     #supported              giving history
     #project-<id>           one project
     #give-<id>              choose an amount (#give-general gives where it's needed most)
     #thanks-<id>-<amount>   thank-you screen
     #<area slug>            the list filtered to an area (/donations/<area>/ does the same)

   Money shown = `donated` from the data file + giftable lines people bought + Every.org gifts by designation.
   The last two come from the live progress feed (data-progress). The page draws at once from the data file and
   the last feed answer this browser saw, then updates the numbers in place when the feed answers. */
(function () {
	'use strict';

	const root = document.getElementById('fund');
	if (!root) return;
	const app = document.getElementById('fund-app');
	let DATA;
	try { DATA = JSON.parse(document.getElementById('fund-data').textContent); } catch (err) { return; }

	const ENDPOINT = (root.dataset.endpoint || '').trim();
	const PROGRESS_URL = (root.dataset.progress || '').trim();
	const TO = 'donations@hackerdojo.com';
	const BASE = '/donations/';
	const TITLE = 'Dojo 5.0 Fundraising - Hacker Dojo';
	const PAGE_TITLE = document.title;
	const CACHE_KEY = 'fund-progress';
	// Every.org fundraiser; each gift carries its project's designation so the totals sheet can sort it
	const EVERY = 'https://www.every.org/hacker-dojo?donateTo=hacker-dojo&fundraiser_id=0cf7a67a-7760-4d91-9ed1-07ad1d4704a5';
	const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const EASE = 'cubic-bezier(.22,1,.36,1)';

	/* ---------- Helpers ---------- */

	const $ = id => document.getElementById(id);
	const r2 = n => Math.round(n * 100) / 100;
	const money = n => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
	const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
	// Must match the area pages' permalinks (donations/*.html)
	const slug = s => String(s).toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
	const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
	const fmtQty = q => (q % 1 ? q.toFixed(1) : q);

	// Counts an element's number up or down to `to`. Starts from what it shows now, or from `from`.
	function countTo(el, to, fmt, ms, from) {
		if (!el) return;
		cancelAnimationFrame(el._raf);
		const start = el._shown != null ? el._shown : from;
		el._shown = to;
		if (calm || !ms || start == null || !(to > 0) || start === to) { el.textContent = fmt(to); return; }
		const t0 = performance.now();
		const step = now => {
			const k = Math.min(1, (now - t0) / ms), v = start + (to - start) * (1 - Math.pow(1 - k, 3));
			el._shown = k < 1 ? v : to;
			el.textContent = fmt(k < 1 ? r2(v) : to);
			if (k < 1) el._raf = requestAnimationFrame(step);
		};
		el._raf = requestAnimationFrame(step);
	}

	// Restarts a one-shot CSS entrance animation (see .fund-enter in donations.css)
	function enter(el) {
		if (calm || !el) return;
		el.classList.remove('fund-enter');
		void el.offsetWidth;
		el.classList.add('fund-enter');
	}

	/* ---------- Data and totals ---------- */

	const AREAS = DATA.areas || [];
	const OTHER_ITEMS = DATA.other_items || [];
	const PROJECTS = (DATA.projects || []).map(p => Object.assign({}, p, {
		donated: Number(p.donated) || 0,
		designation: p.designation || p.area + ' - general',
		lines: (p.lines || []).map(l => Object.assign({}, l, { bought: 0 }))
	}));
	const GENERAL = { id: 'general', general: true, title: 'Hacker Dojo', art: 'dojo', area: '' };
	const areaLabel = name => (AREAS.find(a => a.name === name) || {}).label || name;
	const areaBySlug = s => AREAS.find(a => slug(a.name) === slug(s));
	const byId = id => id === 'general' ? GENERAL : PROJECTS.find(p => p.id === id);

	let progress = { raised: {}, purchased: {} };
	let TOTAL = {}, OPEN = [], GIVEN = [];

	function compute() {
		PROJECTS.forEach(p => {
			p.funded = p.donated;
			p.lines.forEach(l => {
				l.bought = l.gift ? Math.min(Number(progress.purchased[l.gift.name]) || 0, l.qty) : 0;
				p.funded += l.bought * l.price;
			});
		});
		// Every.org money fills the projects with that designation first, in list order. Money given to an area's
		// "general" designation then fills the rest of that area. Anything left over still counts toward the total.
		const fill = (list, left) => list.reduce((rest, p) => {
			const take = Math.min(Math.max(0, p.goal - p.funded), rest);
			p.funded += take;
			return rest - take;
		}, left);
		let extra = 0;
		Object.keys(progress.raised).forEach(d => {
			const amount = Number(progress.raised[d]) || 0;
			const general = /^(.*) - general$/.exec(d);
			const area = general && AREAS.find(a => a.name === general[1]);
			if (area && area.general_spent) return;
			let left = fill(PROJECTS.filter(p => p.designation === d), amount);
			if (area) left = fill(PROJECTS.filter(p => p.area === area.name && p.designation !== d), left);
			extra += left;
		});
		PROJECTS.forEach(p => {
			p.funded = r2(Math.min(p.funded, p.goal));
			p.remaining = r2(Math.max(0, p.goal - p.funded));
			p.pct = p.goal ? Math.min(100, p.funded / p.goal * 100) : 100;
			p.priced = r2(p.lines.reduce((s, l) => s + l.qty * l.price, 0));
			p.quotes = p.lines.filter(l => l.basis === 'quote').length;
			p.hasEst = p.lines.some(l => l.basis === 'estimate');
		});
		OPEN = PROJECTS.filter(p => p.remaining > 0);
		GIVEN = PROJECTS.filter(p => p.funded > 0).sort((a, b) => b.funded - a.funded);
		const goal = r2(PROJECTS.reduce((s, p) => s + p.goal, 0));
		const raised = r2(Math.min(goal, PROJECTS.reduce((s, p) => s + p.funded, 0) + extra));
		// Volunteer work that replaced a paid quote counts as covered; it shows in blue as money saved, not cash given
		const volunteered = r2(PROJECTS.reduce((s, p) => s + p.lines.filter(l => l.basis === 'volunteers').reduce((t, l) => t + l.qty * l.price, 0), 0));
		TOTAL = { goal, raised, volunteered, cash: r2(raised - volunteered), pct: goal ? raised / goal * 100 : 0 };
		// A general gift isn't tied to one project; it counts toward the whole campaign
		Object.assign(GENERAL, { goal, funded: raised, remaining: r2(goal - raised), pct: TOTAL.pct });
	}

	// Every.org. General gifts carry no designation, like a plain Every.org link.
	const everyUrl = (p, amount) => EVERY
		+ (p.general ? '' : '&designation=' + encodeURIComponent(p.designation))
		+ (amount > 0 ? '&amount=' + r2(amount) : '')
		+ '&frequency=ONCE#/donate/card';

	/* ---------- Illustrations (24x24 line drawings) ---------- */

	const ART = {
		lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1"/>',
		camera: '<rect x="3" y="8" width="12" height="8" rx="1.5"/><path d="M15 10.5l5-2.5v8l-5-2.5"/><path d="M9 16v3M6.5 19h5"/>',
		wifi: '<path d="M2.5 9.5a13.5 13.5 0 0 1 19 0"/><path d="M5.5 12.5a9.2 9.2 0 0 1 13 0"/><path d="M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="18.5" r="1"/>',
		sink: '<path d="M4 13h16v2a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M12 13V7a3 3 0 0 1 6 0v1"/><path d="M9 10h3"/>',
		cabinet: '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M12 4v16M9.5 11v2M14.5 11v2"/>',
		paint: '<rect x="4" y="4" width="13" height="5" rx="1.5"/><path d="M17 6.5h2.5v5H12v3"/><rect x="10.5" y="14.5" width="3" height="5.5" rx="1"/>',
		water: '<path d="M12 3c3 4 5 6.8 5 9.5a5 5 0 0 1-10 0C7 9.8 9 7 12 3z"/><path d="M9.5 13a2.5 2.5 0 0 0 2.5 2.5"/>',
		coffee: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3.5c0 1 1 1.5 1 2.5M11.5 3.5c0 1 1 1.5 1 2.5"/>',
		spray: '<rect x="7" y="10" width="8" height="11" rx="1.5"/><path d="M9 10V7h4v3M13 7.5h3l2-2"/><path d="M17.5 9h.01M19.5 8h.01M19 11h.01"/>',
		projector: '<rect x="3" y="8" width="18" height="9" rx="2"/><circle cx="15.5" cy="12.5" r="2.5"/><path d="M6.5 11.5h4M6.5 14h3M6 17v2M18 17v2"/>',
		tables: '<path d="M3 8h18M5 8v9M19 8v9M8 12h8"/><circle cx="5" cy="19" r="1.4"/><circle cx="19" cy="19" r="1.4"/>',
		bolt: '<path d="M13 3L5 13.5h6l-1 7.5 8-10.5h-6z"/>',
		plant: '<path d="M8 15h8l-1 5H9z"/><path d="M12 15V9"/><path d="M12 11c0-3-2-5-5-5 0 3 2 5 5 5z"/><path d="M12 9c0-2.5 1.8-4.5 4.5-4.5C16.5 7 14.7 9 12 9z"/>',
		mural: '<rect x="3" y="4" width="14" height="11" rx="1"/><path d="M5.5 12.5l3-3 2.5 2.5 2-2 1.5 1.5"/><circle cx="12.5" cy="7.5" r="1"/><path d="M20.5 9l-5 9.5M15.5 18.5l-1 2"/>',
		printer: '<path d="M7 9V4h10v5"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v6H7z"/><path d="M17.5 12h.01"/>',
		webcam: '<circle cx="12" cy="10" r="6"/><circle cx="12" cy="10" r="2.2"/><path d="M8 20h8M12 16v4"/>',
		tv: '<rect x="3" y="5" width="18" height="11" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
		stage: '<path d="M3 5h18M5 5v6M19 5v6"/><path d="M3 14h18v4H3z"/><path d="M7 18v2M17 18v2"/>',
		printer3d: '<path d="M4 3v18M20 3v18M4 6h16"/><path d="M10 6v4l2 2 2-2V6"/><path d="M8 18h8l-1-4H9z"/><path d="M3 21h18"/>',
		truck: '<path d="M2.5 6h11v10h-11z"/><path d="M13.5 9.5h4l3 3.5v3h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
		speaker: '<rect x="6" y="3" width="12" height="18" rx="2"/><circle cx="12" cy="14" r="3"/><circle cx="12" cy="7.5" r="1.2"/>',
		sign: '<rect x="3" y="4" width="18" height="10" rx="1.5"/><path d="M7 8h.01M10 8h.01M13 8h.01M16 8h.01M7 11h.01M10 11h.01M13 11h.01M16 11h.01"/><path d="M8 14v6M16 14v6"/>',
		hex: '<path d="M8 3.5l4 2.3v4.6l-4 2.3-4-2.3V5.8z"/><path d="M16 9.5l4 2.3v4.6l-4 2.3-4-2.3v-4.6z"/><path d="M8 15.5l-4 2.3"/>',
		couch: '<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 12a2 2 0 0 1 4 0v3h10v-3a2 2 0 0 1 4 0v5H3z"/><path d="M6 17v2M18 17v2"/>',
		chair: '<path d="M7 11V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v5"/><path d="M5 11h14v4H5z"/><path d="M6 15v5M18 15v5"/>',
		wall: '<rect x="4" y="4" width="16" height="13" rx="1"/><path d="M12 4v13"/><circle cx="7" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>',
		conftable: '<ellipse cx="12" cy="12" rx="7" ry="3.5"/><path d="M7 5.5h2M15 5.5h2M7 18.5h2M15 18.5h2M2.5 12h.01M21.5 12h.01"/>',
		laser: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M3 8h18M12 8v4M9 14l3-2 3 2M6 19.5h12"/>',
		dojo: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>'
	};
	const art = p => `<span class="art tone-${slug(p.area || '')}" aria-hidden="true"><svg viewBox="0 0 24 24">${ART[p.art] || ART.dojo}</svg></span>`;

	/* ---------- Shared pieces ---------- */

	const BASIS = { retail: 'Retail price', estimate: 'Estimate', quote: 'Quote needed', listed: 'Wishlist price', check: 'Price to check', donated: 'Donated', volunteers: 'Volunteered' };
	const barW = p => (p.funded > 0 ? Math.max(p.pct, 2) : 0).toFixed(1) + '%';
	const bar = p => `<div class="bar" role="img" aria-label="${Math.round(p.pct * 10) / 10}% funded"><span style="width:${barW(p)}"></span></div>`;

	// The cost table. In a list row it starts hidden and opens from the row's "Cost breakdown" link;
	// on a project page it is always shown.
	function breakdown(p, inRow) {
		const rows = p.lines.map((l, i) => {
			let gift = '';
			if (l.gift && l.bought >= l.qty) gift = '<span class="gifted">✓ Gifted</span>';
			else if (l.gift) gift = (l.bought ? `<span class="gifted">${l.bought} of ${fmtQty(l.qty)} purchased</span>` : '')
				+ `<button type="button" class="gift-btn${l.gift.coordinate ? ' coord' : ''}" data-gift="${p.id}:${i}" aria-haspopup="dialog">${l.gift.coordinate ? 'View item' : 'Gift this item'}</button>`;
			return `<tr>
				<td>${esc(l.item)}${l.note ? `<small>${esc(l.note)}</small>` : ''}</td>
				<td class="num" data-label="Qty">${fmtQty(l.qty)} ${esc(l.unit)}</td>
				<td class="num" data-label="Unit price">${money(l.price)}</td>
				<td class="num" data-label="Total">${money(l.qty * l.price)}</td>
				<td data-label="Price basis"><span class="basis b-${esc(l.basis)}">${BASIS[l.basis] || esc(l.basis)}</span></td>
				<td class="act">${l.link ? `<a class="sup" href="${esc(l.link)}" target="_blank" rel="noopener">Supplier ↗</a>` : ''}${gift}</td>
			</tr>`;
		}).join('');
		const quotes = p.quotes === 1 ? 'a quote' : 'quotes';
		return `
		<div class="cost" id="fund-cost-${p.id}"${inRow ? ' hidden' : ''}>
			<div class="cost-body">
				<table>
					<thead><tr><th>Item or service</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Total</th><th>Price basis</th><th><span class="sr">Supplier</span></th></tr></thead>
					<tbody>${rows}</tbody>
				</table>
				<div class="cost-foot">
					<span>Project budget <b>${money(p.goal)}</b>${p.funded ? ` · donated <b>${money(p.funded)}</b>` : ''}${Math.abs(p.priced - p.goal) > 0.5 ? ` · lines add up to <b>${money(p.priced)}</b>` : ''}</span>
					${p.priced > p.goal + 0.5 ? `<span class="flag">These lines come to ${money(p.priced - p.goal)} more than the budget. The budget may need to go up, or volunteers could cover the labor.</span>` : ''}
					${p.quotes ? `<span class="flag">${p.quotes} ${p.quotes === 1 ? 'cost is' : 'costs are'} still awaiting ${quotes}, so the budget may change.</span>` : ''}
					${p.hasEst ? '<span>Lines marked Estimate are planning allowances, not final prices.</span>' : ''}
					${p.note ? `<span>${esc(p.note)}</span>` : ''}
				</div>
			</div>
		</div>`;
	}
	// A row's "Buys:" line is the drop-down that opens its cost table
	function costToggle(p) {
		const buys = p.buys || p.lines.filter(l => l.basis !== 'donated' && l.basis !== 'volunteers')
			.map(l => (l.qty > 1 && l.qty % 1 === 0 ? `${l.qty} × ` : '') + l.item).slice(0, 4).join(' · ') + (p.lines.length > 4 ? ' …' : '');
		return `<button type="button" class="includes cost-toggle" aria-expanded="false" aria-controls="fund-cost-${p.id}"><span class="buys"><b>Buys:</b> ${esc(buys)}</span><span class="cost-hint">Cost breakdown</span></button>`;
	}

	/* ---------- Hero ---------- */

	// Graph paper with circuit traces behind the hero
	const MAKER = (() => {
		const traces = ['M0 440 H180 L220 400 H380', 'M1200 80 H1000 L960 120 H820 V200 H700', 'M1200 300 H1080 L1040 340 V460 H880', 'M640 520 V460 L680 420 H780', 'M0 50 H90 L130 90 H230', 'M900 0 V60 L940 100 H1100', 'M1200 470 H1120 L1080 430 H980'];
		const ends = [[380, 400], [700, 200], [880, 460], [780, 420], [230, 90], [1100, 100], [980, 430]];
		return '<div class="maker" aria-hidden="true"><svg viewBox="0 0 1200 520" preserveAspectRatio="xMidYMid slice">'
			+ traces.map(d => `<path class="trace" d="${d}"/>`).join('')
			+ traces.map((d, i) => `<path class="signal" d="${d}" style="animation-duration:${(5 + (i * 1.7) % 3.5).toFixed(1)}s;animation-delay:-${(i * 1.3).toFixed(1)}s"/>`).join('')
			+ ends.map(([x, y], i) => `<circle class="pad" cx="${x}" cy="${y}" r="7"/><circle class="led" cx="${x}" cy="${y}" r="3" style="animation-delay:-${(i * 0.45).toFixed(2)}s"/>`).join('')
			+ '</svg></div>';
	})();

	const RING = 2 * Math.PI * 56;
	// The ring: blue (volunteered) from the top, then green (donated) continuing from where blue ends
	function arcStyles(empty) {
		const vol = empty ? 0 : RING * TOTAL.volunteered / (TOTAL.goal || 1);
		const cash = empty ? 0 : RING * TOTAL.cash / (TOTAL.goal || 1);
		return [`stroke-dasharray:${vol.toFixed(1)} ${RING.toFixed(1)}`, `stroke-dasharray:${cash.toFixed(1)} ${RING.toFixed(1)};stroke-dashoffset:${(-vol).toFixed(1)}`];
	}
	const toGoHTML = () => `of ${money(TOTAL.goal)} · <b>${money(TOTAL.goal - TOTAL.raised)} to go</b>`;
	const ringKeyHTML = () => `<span><i style="background:var(--green)"></i>${money(TOTAL.cash)} donated</span>`
		+ (TOTAL.volunteered ? `<span><i style="background:var(--blue)"></i>${money(TOTAL.volunteered)} saved by volunteers</span>` : '');
	// The hero card lists the three biggest; the giving history lists them all
	const madeHTML = () => GIVEN.slice(0, 3).map(p => `<div class="row"><span>${esc(p.title)}</span><b>${money(p.funded)}</b></div>`).join('');

	function hero(intro) {
		const [vol, cash] = arcStyles(intro);
		const words = 'Help equip our new home.'.split(' ').map((w, i) => `<span class="w" style="--i:${i}">${w}</span>`).join(' ');
		return `
		<section class="hero">${MAKER}<div class="wrap">
			<div class="hero-copy">
				<div class="label">SUPPORT THE DOJO</div>
				<h1>${words}</h1>
				<p>We’ve moved into 3200 Patrick Henry Dr, Santa Clara. Members have already given <span data-k="raised">${money(TOTAL.raised)}</span>. Pick one of <span data-k="open">${OPEN.length}</span> projects below, from webcams to a laser cutter, and see exactly what your gift buys.</p>
				<div class="hero-actions">
					<a class="button button-green" href="#give-general">DONATE TO HACKER DOJO</a>
					<span class="small">Not sure which project? We’ll put it where it’s needed most.</span>
				</div>
				<form class="search" role="search" id="fund-search">
					<label class="sr" for="fund-q">Search projects and items</label>
					<svg class="glass" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
					<input id="fund-q" type="search" placeholder="Search projects, e.g. coffee" value="${esc(state.q)}">
					<button class="button button-blue" type="submit">SEARCH</button>
				</form>
			</div>
			<div class="featured impact">
				<div class="gauge-row">
					<div class="gauge">
						<svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true">
							<defs>
								<linearGradient id="fund-ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="oklch(.79 .16 150)"/><stop offset="1" stop-color="oklch(.524 .11 150)"/></linearGradient>
								<linearGradient id="fund-ring-vol" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="oklch(.79 .15 250)"/><stop offset="1" stop-color="oklch(.524 .14 255)"/></linearGradient>
							</defs>
							<circle cx="66" cy="66" r="56" fill="none" stroke="#ececec" stroke-width="12"/>
							<circle class="ring-arc" cx="66" cy="66" r="56" fill="none" stroke="url(#fund-ring-vol)" stroke-width="12" style="${vol}" transform="rotate(-90 66 66)"/>
							<circle class="ring-arc" cx="66" cy="66" r="56" fill="none" stroke="url(#fund-ring)" stroke-width="12" style="${cash}" transform="rotate(-90 66 66)"/>
						</svg>
						<div><span class="gauge-pct">${Math.round(TOTAL.pct)}%</span><span class="kicker">FUNDED</span></div>
					</div>
					<div class="totals">
						<div class="kicker">GIVEN BY OUR COMMUNITY</div>
						<div class="total">${money(TOTAL.raised)}</div>
						<div class="to-go">${toGoHTML()}</div>
						<div class="ring-key">${ringKeyHTML()}</div>
					</div>
				</div>
				<div class="made">
					<div class="row"><span class="made-title">ALREADY MADE POSSIBLE</span></div>
					<div class="made-rows">${madeHTML()}</div>
					<a class="history-link" href="#supported">View giving history</a>
				</div>
			</div>
		</div></section>`;
	}

	// New totals: numbers roll from what they show, the ring slides, and the card eases to its new height
	function updateHero(before, ms) {
		const card = app.querySelector('.impact');
		if (!card) return;
		const h0 = card.offsetHeight;
		app.querySelectorAll('[data-k="raised"]').forEach(el => { el.textContent = money(TOTAL.raised); });
		app.querySelectorAll('[data-k="open"]').forEach(el => { el.textContent = OPEN.length; });
		card.querySelector('.to-go').innerHTML = toGoHTML();
		card.querySelector('.ring-key').innerHTML = ringKeyHTML();
		card.querySelector('.made-rows').innerHTML = madeHTML();
		const arcs = card.querySelectorAll('.ring-arc'), styles = arcStyles(false);
		arcs.forEach((arc, i) => { arc.style.cssText = styles[i]; });
		// The font's digits differ in width, so a counting number changes width every frame. Fix the total's box at
		// the wider of the old and new numbers while it counts (the text may run a few pixels past it), so the
		// card, its rows and the headline column never reflow; release it once the count ends.
		const total = card.querySelector('.total'), wasW = total.offsetWidth;
		clearTimeout(total._release);
		total.style.width = '';
		total.textContent = money(TOTAL.raised);
		total.style.width = Math.max(wasW, total.offsetWidth) + 'px';
		total._release = setTimeout(() => { total.style.width = ''; }, calm ? 0 : ms + 100);
		countTo(total, TOTAL.raised, money, ms, before.raised);
		countTo(card.querySelector('.gauge-pct'), Math.round(TOTAL.pct), v => Math.round(v) + '%', ms, Math.round(before.pct));
		const h1 = card.offsetHeight;
		if (!calm && h0 !== h1 && card.animate) {
			card.style.overflow = 'hidden';
			card.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 400, easing: EASE }).onfinish = () => { card.style.overflow = ''; };
		}
	}

	/* ---------- Project list ---------- */

	const state = { q: '', area: 'All areas', price: 'all', sort: 'suggested', noFunding: false, amount: null, custom: '', forKey: null };
	const PRICE_FILTERS = [
		{ id: 'all', label: 'Any amount', test: () => true },
		{ id: 'u100', label: 'Under $100', test: p => p.remaining < 100 },
		{ id: 'u500', label: 'Under $500', test: p => p.remaining < 500 },
		{ id: 'u1000', label: 'Under $1,000', test: p => p.remaining < 1000 },
		{ id: 'o1000', label: '$1,000 and up', test: p => p.remaining >= 1000 }
	];
	// "Suggested" is the data file's order, which mixes small, medium and large asks
	const SORTS = [
		{ id: 'suggested', label: 'Suggested', fn: (a, b) => PROJECTS.indexOf(a) - PROJECTS.indexOf(b) },
		{ id: 'closest', label: 'Closest to funded', fn: (a, b) => b.pct - a.pct || a.remaining - b.remaining },
		{ id: 'small', label: 'Smallest first', fn: (a, b) => a.remaining - b.remaining }
	];
	const matches = (p, q) => !q || [p.title, p.description, p.area].concat(p.lines.map(l => l.item)).join(' ').toLowerCase().includes(q.toLowerCase());

	function projectRow(p) {
		return `
		<article class="card prow">
			<a class="thumb" href="#project-${p.id}" tabindex="-1" aria-hidden="true">${art(p)}</a>
			<div class="mid">
				<span class="area">${esc(areaLabel(p.area))}</span>
				<h3><a href="#project-${p.id}">${esc(p.title)}</a></h3>
				<p>${esc(p.description)}</p>
				${costToggle(p)}
			</div>
			<div class="money">
				${bar(p)}
				<span class="big">${money(p.remaining)}<small> still needed</small></span>
				${p.quotes ? '<span class="est-tag">Budget estimate · quotes pending</span>' : ''}
				${p.funded > 0 ? `<span class="small">${money(p.funded)} given of ${money(p.goal)}</span>`
					: '<span class="small">Be the first to support this project</span>'}
				<form class="quick" data-pid="${p.id}">
					<label class="sr" for="fund-amt-${p.id}">Amount to give to ${esc(p.title)}</label>
					<div class="custom"><span>$</span><input id="fund-amt-${p.id}" type="number" min="1" step="1" inputmode="decimal"></div>
					<button class="give-pill" type="submit">Give</button>
				</form>
			</div>
			${breakdown(p, true)}
		</article>`;
	}

	function givenRow(p) {
		const done = p.remaining === 0;
		return `
		<article class="card prow">
			<a class="thumb" href="#project-${p.id}" tabindex="-1" aria-hidden="true">${art(p)}</a>
			<div class="mid">
				<span class="area">${esc(areaLabel(p.area))}</span>
				<h3><a href="#project-${p.id}">${esc(p.title)}</a></h3>
				<span class="badge ${done ? 'st-funded' : 'st-part'}">${done ? 'FULLY FUNDED' : 'PARTLY FUNDED'}</span>
				${costToggle(p)}
			</div>
			<div class="money">
				${bar(p)}
				<span class="big">${money(p.funded)}<small> given</small></span>
				<span class="small">${done ? 'Fully funded' : money(p.remaining) + ' still needed'}</span>
			</div>
			${breakdown(p, true)}
		</article>`;
	}

	// The toolbar, filters and results. Redrawn on its own when a filter changes, so the hero stays put.
	function browseBody(tab) {
		const needed = tab === 'needed';
		const pf = PRICE_FILTERS.find(x => x.id === state.price) || PRICE_FILTERS[0];
		const sort = SORTS.find(s => s.id === state.sort) || SORTS[0];
		const q = state.q.trim();
		const list = OPEN.filter(p => pf.test(p) && (state.area === 'All areas' || p.area === state.area) && matches(p, q) && (!state.noFunding || p.funded === 0)).sort(sort.fn);
		const chip = (attr, value, label, on) => `<button type="button" class="chip" data-${attr}="${esc(value)}" aria-pressed="${on}">${esc(label)}</button>`;
		return `
			<div class="toolbar">
				${needed
					? `<div class="sortbar"><span>${plural(list.length, 'project', 'projects')} · sorted by</span>
						${SORTS.map(s => chip('sort', s.id, s.label, s.id === sort.id)).join('')}</div>
						<a class="history-link" href="#supported">View giving history</a>`
					: `<div class="sortbar"><a class="history-link" href="#needed">← Back to projects</a><span>· Giving history: ${money(TOTAL.raised)} given across ${plural(GIVEN.length, 'project', 'projects')}</span></div>`}
			</div>
			<div class="layout">
				<aside class="filters">
					<div>
						<h2>AMOUNT STILL NEEDED</h2>
						<div class="chips">${PRICE_FILTERS.map(x => chip('price', x.id, x.label, x.id === pf.id)).join('')}</div>
					</div>
					<div>
						<h2>AREA</h2>
						<div class="chips">${[{ name: 'All areas' }].concat(AREAS).map(a => chip('area', a.name, a.label || a.name, a.name === state.area)).join('')}</div>
					</div>
					<label><input type="checkbox" id="fund-none"${state.noFunding ? ' checked' : ''}>No funding yet</label>
					<div class="card note">Have an item to donate? <button type="button" class="plain" data-offer="" aria-haspopup="dialog">Contact us first</button> at <b class="select">donations@hackerdojo.com</b></div>
				</aside>
				<div class="results">
					${needed
						? (list.length
							? `<div class="plist">${list.map(projectRow).join('')}</div>`
							: '<div class="card empty">No projects match these filters. <button type="button" class="linkbtn red" id="fund-clear">Clear filters</button></div>')
						: `<div class="stats">
								<div class="card stat"><span class="kicker">TOTAL GIVEN</span><b>${money(TOTAL.raised)}</b></div>
								<div class="card stat"><span class="kicker">FULLY FUNDED</span><b class="good">${plural(PROJECTS.filter(p => p.remaining === 0).length, 'project', 'projects')}</b></div>
								<div class="card stat"><span class="kicker">STILL TO RAISE</span><b>${money(TOTAL.goal - TOTAL.raised)}</b></div>
							</div>
							<div class="plist">${GIVEN.map(givenRow).join('')}</div>`}
				</div>
			</div>`;
	}

	const browse = (tab, intro) => hero(intro) + `
		<section class="browse" id="fund-projects"><div class="wrap" id="fund-browse">${browseBody(tab)}</div></section>
		${OTHER_ITEMS.length ? `<section class="others"><div class="wrap"><div class="card">
			<h2>Other items you can contribute</h2>
			<p>Contact us to coordinate one of these donations.</p>
			<div class="chips">${OTHER_ITEMS.map(t => `<button type="button" class="pill" data-offer="${esc(t)}" aria-haspopup="dialog">${esc(t)}</button>`).join('')}</div>
		</div></div></section>` : ''}`;

	// Redraws the list part, keeping focus on the control that was used and any open cost breakdowns
	function refreshBrowse(animate) {
		const box = $('fund-browse');
		if (!box) return;
		const focused = document.activeElement, focusSel = focused && box.contains(focused)
			? (focused.id ? '#' + focused.id : ['area', 'price', 'sort'].filter(k => focused.dataset[k] != null).map(k => `.chip[data-${k}="${CSS.escape(focused.dataset[k])}"]`)[0])
			: null;
		const open = Array.from(box.querySelectorAll('.cost-toggle[aria-expanded="true"]')).map(b => b.getAttribute('aria-controls'));
		box.innerHTML = browseBody(current === 'supported' ? 'supported' : 'needed');
		open.forEach(id => { const b = box.querySelector(`.cost-toggle[aria-controls="${id}"]`); if (b) { b.setAttribute('aria-expanded', 'true'); $(id).hidden = false; } });
		const again = focusSel && box.querySelector(focusSel);
		if (again) again.focus({ preventScroll: true });
		if (animate) enter(box.querySelector('.results'));
		else stillBars(box);
	}

	// Progress bars fill from the left when drawn (CSS); a redraw for new totals shows them as they are
	const stillBars = el => el.querySelectorAll('.bar > span').forEach(s => { s.style.animation = 'none'; });

	// Brings the list into view if its top has scrolled out of sight
	function toList(always) {
		const s = $('fund-projects');
		if (s && (always || s.getBoundingClientRect().top < 0)) s.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
	}

	// The list's address follows the area filter, so it can be shared
	function setAreaUrl() {
		const a = AREAS.find(x => x.name === state.area);
		history.replaceState(null, '', (a ? BASE + slug(a.name) + '/' : BASE) + location.search);
	}

	/* ---------- Project, give and thank-you screens ---------- */

	const project = p => `
		<section class="project"><div class="wrap">
			<a href="#needed" class="linkbtn back">← All projects</a>
			<div class="pj">
				<div class="pj-main">
					${art(p)}
					<div>
						<span class="pj-area">${esc(areaLabel(p.area).toUpperCase())}</span>
						<h1 tabindex="-1">${esc(p.title)}</h1>
						<p class="lede">${esc(p.description)}</p>
					</div>
					<div class="card items">
						<div class="head"><h2>What your gift buys</h2><span>${money(p.goal)} budget</span></div>
						${breakdown(p, false)}
					</div>
				</div>
				<aside class="featured pj-side">
					<span class="amt">${money(p.remaining)}</span>
					<span>still needed</span>
					${p.quotes ? '<span class="est-tag">Budget estimate · quotes pending</span>' : ''}
					${bar(p)}
					<span>${p.funded > 0 ? `${money(p.funded)} given of ${money(p.goal)}` : 'Be the first to support this project'}</span>
					${p.remaining > 0 ? `<a class="button button-green button-full" href="#give-${p.id}">GIVE TO THIS PROJECT</a>` : '<span class="badge st-funded">FULLY FUNDED</span>'}
					<div class="fine">Hacker Dojo is a 501(c)(3) nonprofit. Gifts are tax-deductible as allowed by law.</div>
				</aside>
			</div>
		</div></section>`;

	// Round amounts below what's left, plus the exact amount that finishes the project
	function giveOptions(p) {
		const rounds = [25, 50, 100, 250, 500, 1000];
		const opts = (p.general ? rounds : rounds.filter(v => v < p.remaining).slice(-4)).map(v => ({ v, label: '$' + v.toLocaleString('en-US') }));
		if (!p.general) opts.push({ v: p.remaining, label: 'Fund it all · ' + money(p.remaining), finish: true });
		return opts;
	}

	function give(p) {
		const opts = giveOptions(p);
		if (state.forKey !== p.id) Object.assign(state, { forKey: p.id, amount: null, custom: '' });
		if (state.amount === null) state.amount = opts.length > 1 ? opts[Math.min(1, opts.length - 2)].v : p.remaining;
		if (!opts.some(o => o.v === state.amount)) state.custom = String(state.amount);
		return `
		<section class="give"><div class="wrap">
			<a href="${p.general ? '#needed' : '#project-' + p.id}" class="linkbtn back">${p.general ? '← All projects' : '← Back to project'}</a>
			<div class="featured">
				<div class="who">
					${art(p)}
					<div class="who-text">
						<span class="small">You’re giving to</span>
						<span class="who-name">${esc(p.title)}</span>
						<span class="small">${p.general ? 'Where it’s needed most' : money(p.remaining) + ' still needed'}</span>
					</div>
				</div>
				<form id="fund-give-form" data-pid="${p.id}">
					<h1 tabindex="-1">Choose an amount</h1>
					<div class="amounts" id="fund-amounts"><span class="glide" aria-hidden="true"></span>${opts.map(o => `<button type="button" data-v="${o.v}"${o.finish ? ' class="finish"' : ''}>${o.label}</button>`).join('')}</div>
					<label for="fund-custom">Or enter another amount</label>
					<div class="custom"><span>$</span><input id="fund-custom" type="number" min="1" step="1" inputmode="decimal" placeholder="Other" value="${esc(state.custom)}"></div>
					<div class="impact-line" id="fund-impact" aria-live="polite"></div>
					<button class="button button-green button-full" type="submit" id="fund-submit">GIVE</button>
					<span class="small">Opens Every.org in a new tab to finish securely. Card, bank, PayPal, Venmo and stock accepted.</span>
				</form>
			</div>
		</div></section>`;
	}

	// Marks the chosen amount and updates the sentence and button. Returns the amount.
	function drawGive() {
		const form = $('fund-give-form');
		if (!form) return 0;
		const p = byId(form.dataset.pid), box = $('fund-amounts');
		const c = parseFloat(state.custom), usingCustom = state.custom !== '' && c > 0;
		const amount = usingCustom ? r2(c) : state.amount;
		let chosen = null;
		box.querySelectorAll('button').forEach(b => {
			const on = !usingCustom && state.amount === parseFloat(b.dataset.v);
			b.setAttribute('aria-pressed', on);
			if (on) chosen = b;
		});
		glideTo(box, chosen);
		countTo($('fund-impact'), amount, v => p.general
			? `${money(v)} goes where Hacker Dojo needs it most, from door locks to coffee.`
			: v >= p.remaining ? `${money(v)} fully funds ${p.title}.`
			: `${money(v)} brings ${p.title} to ${money(p.funded + v)} of ${money(p.goal)}.`, 450);
		const btn = $('fund-submit');
		countTo(btn, amount, v => 'GIVE ' + money(v), 450);
		btn.disabled = !(amount > 0);
		return amount;
	}

	// The green outline slides to the amount you pick (a CSS transition on .glide)
	function glideTo(box, btn, instant) {
		const g = box.querySelector('.glide');
		box.classList.toggle('has-glide', !!btn);
		if (!btn) { g.style.opacity = '0'; return; }
		g.style.transition = instant || g.style.opacity !== '1' ? 'none' : '';
		g.style.width = btn.offsetWidth + 'px';
		g.style.height = btn.offsetHeight + 'px';
		g.style.transform = `translate(${btn.offsetLeft}px,${btn.offsetTop}px)`;
		g.style.opacity = '1';
	}

	function thanks(p, amount) {
		const covers = !p.general && amount >= p.remaining;
		const after = Math.min(p.goal, p.funded + amount), afterPct = after / p.goal * 100;
		const addW = Math.max(0, afterPct - parseFloat(barW(p))).toFixed(1) + '%';
		return `
		<section class="thanks"><div class="wrap">
			<svg class="check" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="32" pathLength="1"/><path d="M22 37l10 10 19-21" pathLength="1"/></svg>
			<div class="label">THANK YOU</div>
			<h1 tabindex="-1">${covers ? 'You funded a whole project.' : 'You moved the Dojo forward.'}</h1>
			<p>${p.general
				? `Your ${money(amount)} gift goes where Hacker Dojo needs it most. Every.org emails your receipt.`
				: `Your ${money(amount)} gift goes to ${esc(p.title)}. Every.org emails your receipt, and we’ll let you know when it’s ordered.`}</p>
			<div class="card">
				<span class="who-name">${p.general ? 'Equipping our new home' : esc(p.title)}</span>
				<div class="bar" role="img" aria-label="${Math.round(afterPct)}% funded after your gift"><span style="width:${barW(p)}"></span><span class="add" style="width:${addW}"></span></div>
				<span>${money(after)} of ${money(p.goal)} · ${covers ? 'fully funded' : money(p.goal - after) + ' to go'}</span>
			</div>
			<div class="cta-row">
				<a class="button button-green" href="#needed">SEE MORE PROJECTS</a>
				<span class="or">OR</span>
				<a class="button button-purple" href="/volunteer/">VOLUNTEER</a>
			</div>
		</div></section>`;
	}

	// A short burst of confetti from the check mark
	function confetti() {
		const from = app.querySelector('.check');
		if (!from || calm || !from.animate) return;
		const r = from.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
		const colors = ['oklch(.524 .11 150)', 'oklch(.79 .16 150)', '#6d3bdb', '#b59cf0', '#ffc94d', '#ff8a65'];
		for (let i = 0; i < 70; i++) {
			const c = document.createElement('span');
			c.className = 'confetti';
			c.style.background = colors[i % colors.length];
			root.appendChild(c);
			const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 260;
			const dx = Math.cos(a) * v, dy = Math.sin(a) * v - 120, fall = 260 + Math.random() * 240, spin = (Math.random() - 0.5) * 900;
			c.animate([
				{ transform: `translate(${x0}px,${y0}px) rotate(0deg) scale(.6)`, opacity: 1 },
				{ transform: `translate(${x0 + dx}px,${y0 + dy}px) rotate(${spin / 2}deg) scale(1)`, opacity: 1 },
				{ transform: `translate(${x0 + dx * 1.3}px,${y0 + dy + fall}px) rotate(${spin}deg) scale(.8)`, opacity: 0 }
			], { duration: 1600 + Math.random() * 800, easing: 'ease-out', fill: 'forwards' }).onfinish = () => c.remove();
		}
	}

	// After Every.org opens, ask whether the gift went through; the donor can enter what they actually gave
	function askConfirm(p, amount) {
		const old = root.querySelector('.confirm-back');
		if (old) old.remove();
		const back = document.createElement('div');
		back.className = 'confirm-back';
		back.innerHTML = `
			<div class="confirm" role="dialog" aria-modal="true" aria-labelledby="fund-cf-title">
				<h2 id="fund-cf-title">${amount > 0 ? `Did you donate ${money(amount)}?` : 'Did you donate?'}</h2>
				<p>To ${esc(p.title)} on Every.org. We only count a gift once you confirm it here.</p>
				<label for="fund-cf-amt">${amount > 0 ? 'Gave a different amount? Enter it here' : 'How much did you give?'}</label>
				<div class="custom"><span>$</span><input id="fund-cf-amt" type="number" min="1" step="0.01" inputmode="decimal" placeholder="${amount > 0 ? amount : 'Amount'}"></div>
				<button type="button" class="button button-green button-full" id="fund-cf-yes"></button>
				<div class="row2">
					<button type="button" class="linkbtn" id="fund-cf-no">No, I didn’t donate</button>
					<a href="${esc(everyUrl(p, amount))}" target="_blank" rel="noopener" class="small">Reopen Every.org ↗</a>
				</div>
			</div>`;
		root.appendChild(back);
		const input = back.querySelector('#fund-cf-amt'), yes = back.querySelector('#fund-cf-yes');
		const value = () => { const v = parseFloat(input.value); return v > 0 ? r2(v) : amount; };
		const label = () => {
			const v = value(), other = parseFloat(input.value) > 0 && v !== amount;
			yes.textContent = !(v > 0) ? 'ENTER THE AMOUNT YOU GAVE' : other ? `CONFIRM ${money(v)}` : `YES, I GAVE ${money(v)}`;
			yes.disabled = !(v > 0);
		};
		const lastFocus = document.activeElement;
		const close = () => { document.removeEventListener('keydown', onKey); back.remove(); if (lastFocus && lastFocus.isConnected) lastFocus.focus(); };
		const onKey = e => { if (e.key === 'Escape') close(); else if (e.key === 'Tab') trapTab(e, back); };
		label();
		input.addEventListener('input', label);
		input.addEventListener('keydown', e => { if (e.key === 'Enter' && value() > 0) yes.click(); });
		yes.addEventListener('click', () => { const v = value(); close(); state.forKey = null; go(`thanks-${p.id}-${v}`); });
		back.querySelector('#fund-cf-no').addEventListener('click', close);
		back.addEventListener('click', e => { if (e.target === back) close(); });
		document.addEventListener('keydown', onKey);
		(amount > 0 ? yes : input).focus();
	}

	function startGift(p, amount) {
		window.open(everyUrl(p, amount), '_blank', 'noopener');
		askConfirm(p, amount);
	}

	/* ---------- Routing ---------- */

	let current = 'needed', listScroll = 0;
	const isList = t => t === 'needed' || t === 'supported';

	// Hash → screen token. An area hash (#security) selects that area and shows the list.
	function tokenFromHash() {
		const t = decodeURIComponent(location.hash.slice(1));
		const a = t && areaBySlug(t);
		if (a) { state.area = a.name; return 'needed'; }
		return t || 'needed';
	}

	// mode: 'intro' (first draw), 'nav' (a link or the back button), 'quiet' (new totals arrived)
	function show(token, mode) {
		const from = current;
		const m = /^(project|give|thanks)-([a-z0-9_]+)(?:-(\d+(?:\.\d+)?))?$/i.exec(token);
		const p = m && byId(m[2]), amount = m && parseFloat(m[3]);
		let screen = 'needed', html;
		if (m && p && m[1] === 'project' && !p.general) { screen = 'project'; html = project(p); }
		else if (m && p && m[1] === 'give') { screen = 'give'; html = give(p); }
		else if (m && p && m[1] === 'thanks' && amount > 0) { screen = 'thanks'; html = thanks(p, amount); }
		else { screen = token === 'supported' ? 'supported' : 'needed'; html = browse(screen, mode === 'intro' && !calm); }
		if (mode === 'nav' && isList(from) && !isList(screen)) listScroll = window.scrollY;
		current = screen === 'project' || screen === 'give' || screen === 'thanks' ? token : screen;

		root.querySelectorAll('.confetti').forEach(c => c.remove());
		app.innerHTML = html;
		document.title = p && screen !== 'needed' && screen !== 'supported' ? `${p.general ? 'Give' : p.title} - ${TITLE}` : PAGE_TITLE;
		if (screen === 'give') drawGive();
		if (mode === 'quiet') return stillBars(app);

		if (mode === 'intro') {
			if (isList(screen) && !calm) introHero();
			else enter(app);
		} else {
			enter(app);
			if (!isList(screen)) window.scrollTo(0, 0);
			else if (!isList(from)) window.scrollTo(0, listScroll);
			// Move keyboard and screen reader focus to the new screen's heading
			const h1 = app.querySelector('h1[tabindex]');
			if (h1) h1.focus({ preventScroll: true });
		}
		if (screen === 'thanks') setTimeout(confetti, 650);
	}

	// Follows a link: records it in the browser history, then changes screens
	function go(token) {
		if (token !== current) history.pushState(null, '', token === 'needed' ? location.pathname + location.search : '#' + token);
		show(token, 'nav');
	}

	// First draw: the headline rises in, the ring draws and the numbers count up (CSS does the rest; see .fund-intro)
	function introHero() {
		app.classList.add('fund-intro');
		setTimeout(() => app.classList.remove('fund-intro'), 2600);
		requestAnimationFrame(() => requestAnimationFrame(() => updateHero({ raised: 0, pct: 0 }, 1400)));
	}

	/* ---------- Live totals ---------- */

	// Feed answer → { raised: { "<designation>": dollars }, purchased: { "<gift name>": count } }, or null
	const usable = d => d && typeof d === 'object' ? { raised: d.raised || {}, purchased: d.purchased || {} } : null;

	function applyProgress(next) {
		if (JSON.stringify(next) === JSON.stringify(progress)) return;
		const before = { raised: TOTAL.raised, pct: TOTAL.pct };
		progress = next;
		compute();
		if (isList(current)) {
			updateHero(before, 900);
			refreshBrowse(false);
		} else if (current.startsWith('project-')) {
			// Redraw in place, keeping the scroll position
			const y = window.scrollY;
			show(current, 'quiet');
			window.scrollTo(0, y);
		}
		// A give or thank-you screen is left alone, so a half-typed amount isn't lost
	}

	function loadProgress() {
		if (!PROGRESS_URL || !window.fetch) return;
		const ctrl = window.AbortController ? new AbortController() : null;
		const timer = ctrl && setTimeout(() => ctrl.abort(), 15000);
		fetch(PROGRESS_URL, { cache: 'no-store', redirect: 'follow', signal: ctrl ? ctrl.signal : undefined })
			.then(r => r.ok ? r.json() : null)
			.then(data => {
				const fresh = usable(data);
				if (!fresh) return;
				try { localStorage.setItem(CACHE_KEY, JSON.stringify(fresh)); } catch (err) { /* storage blocked */ }
				applyProgress(fresh);
			})
			.catch(() => { /* keep showing what we have */ })
			.then(() => clearTimeout(timer));
	}

	/* ---------- Page events (delegated, so they survive redraws) ---------- */

	root.addEventListener('click', e => {
		const t = e.target;
		const gift = t.closest('[data-gift]');
		if (gift) { const [pid, i] = gift.dataset.gift.split(':'); openShip(byId(pid).lines[+i]); return; }
		const offer = t.closest('[data-offer]');
		if (offer) { if (offer.dataset.offer) openContact(offer.dataset.offer); else openContact('Item you already own', 'Already own something on our list?'); return; }
		if (!app.contains(t)) return;

		const chip = t.closest('.chip');
		if (chip) {
			if (chip.dataset.area != null) { state.area = chip.dataset.area; setAreaUrl(); }
			else if (chip.dataset.price != null) state.price = chip.dataset.price;
			else if (chip.dataset.sort != null) state.sort = chip.dataset.sort;
			refreshBrowse(true);
			toList();
			return;
		}
		if (t.closest('#fund-clear')) {
			Object.assign(state, { q: '', area: 'All areas', price: 'all', noFunding: false });
			const q = $('fund-q');
			if (q) q.value = '';
			setAreaUrl();
			refreshBrowse(true);
			return;
		}
		const amt = t.closest('#fund-amounts button');
		if (amt) {
			state.amount = parseFloat(amt.dataset.v);
			state.custom = '';
			$('fund-custom').value = '';
			drawGive();
			return;
		}
		const toggle = t.closest('.cost-toggle');
		if (toggle) { toggleCost(toggle); return; }
		const a = t.closest('a[href^="#"]');
		if (a) { e.preventDefault(); go(a.getAttribute('href').slice(1)); }
	});

	root.addEventListener('submit', e => {
		const f = e.target;
		if (f.id === 'fund-search') {
			e.preventDefault();
			state.q = $('fund-q').value;
			if (current !== 'needed') go('needed');
			else refreshBrowse(true);
			toList(true);
		} else if (f.classList.contains('quick')) {
			e.preventDefault();
			const v = parseFloat(f.querySelector('input').value);
			startGift(byId(f.dataset.pid), v > 0 ? r2(v) : null);
		} else if (f.id === 'fund-give-form') {
			e.preventDefault();
			const amount = drawGive();
			if (amount > 0) startGift(byId(f.dataset.pid), amount);
		}
	});

	root.addEventListener('input', e => {
		if (e.target.id === 'fund-custom') { state.custom = e.target.value; drawGive(); }
	});

	root.addEventListener('change', e => {
		if (e.target.id === 'fund-none') { state.noFunding = e.target.checked; refreshBrowse(true); toList(); }
	});

	window.addEventListener('popstate', () => show(tokenFromHash(), 'nav'));

	window.addEventListener('resize', () => {
		const box = $('fund-amounts');
		if (box) glideTo(box, box.querySelector('[aria-pressed="true"]'), true);
	});

	// A soft green light follows the pointer across the hero's graph paper
	if (!calm) {
		let frame = 0, px = 0, py = 0;
		root.addEventListener('pointermove', e => {
			px = e.clientX; py = e.clientY;
			if (frame) return;
			frame = requestAnimationFrame(() => {
				frame = 0;
				const m = app.querySelector('.maker');
				if (!m) return;
				const r = m.getBoundingClientRect();
				m.style.setProperty('--mx', (px - r.left) + 'px');
				m.style.setProperty('--my', (py - r.top) + 'px');
			});
		}, { passive: true });
	}

	// A row's cost table opens and closes with a height animation instead of a jump
	function toggleCost(btn) {
		const box = $(btn.getAttribute('aria-controls'));
		const open = btn.getAttribute('aria-expanded') !== 'true';
		btn.setAttribute('aria-expanded', open);
		if (box._anim) box._anim.cancel();
		if (open) box.hidden = false;
		if (calm || !box.animate) { box.hidden = !open; return; }
		const h = box.scrollHeight;
		box._anim = box.animate(open
			? [{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }]
			: [{ height: h + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: open ? 350 : 250, easing: EASE, fill: open ? 'none' : 'forwards' });
		if (!open) box._anim.onfinish = () => { box.hidden = true; box._anim.cancel(); };
	}

	/* ---------- Gift and contact pop-ups (the site's .modal pattern) ---------- */

	let lastFocus = null, submissionId = null;
	function openModal(m, focusEl) {
		lastFocus = document.activeElement;
		m.hidden = false;
		document.body.style.overflow = 'hidden';
		(focusEl || m.querySelector('.modal-close')).focus();
	}
	function closeModal(m) {
		m.hidden = true;
		document.body.style.overflow = '';
		if (lastFocus && lastFocus.isConnected) lastFocus.focus();
	}
	// Keeps Tab inside an open pop-up
	function trapTab(e, box) {
		const f = Array.from(box.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'))
			.filter(el => el.offsetParent !== null && el.tabIndex !== -1);
		if (!f.length) return;
		const first = f[0], last = f[f.length - 1];
		if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
		else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
	}
	root.querySelectorAll('.modal').forEach(m => {
		m.querySelector('.modal-close').addEventListener('click', () => closeModal(m));
		m.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(m); else if (e.key === 'Tab') trapTab(e, m); });
		m.addEventListener('click', e => { if (e.target === m) closeModal(m); });
	});

	// Sending: JSON to the Apps Script web app, or an email draft when there is no endpoint or sending fails
	const newId = () => window.crypto && crypto.randomUUID ? crypto.randomUUID()
		: 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
	const mailtoFor = (subject, lines) => 'mailto:' + TO + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(lines.join('\n'));
	function showStatus(node, msg, isError, link) {
		node.textContent = msg;
		node.classList.toggle('is-error', !!isError);
		if (link) { const a = document.createElement('a'); a.href = link.href; a.textContent = link.text; node.append(' ', a); }
		node.hidden = false;
	}
	// Photos are shrunk in the browser before sending so the message stays small (this also drops camera metadata)
	function shrink(file) {
		return new Promise(res => {
			const img = new Image();
			img.onload = () => {
				const k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas');
				c.width = Math.round(img.width * k);
				c.height = Math.round(img.height * k);
				c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
				URL.revokeObjectURL(img.src);
				res({ name: file.name, data: c.toDataURL('image/jpeg', 0.82) });
			};
			img.onerror = () => { URL.revokeObjectURL(img.src); res(null); };
			img.src = URL.createObjectURL(file);
		});
	}
	function sendMessage(v, o) {
		if (!ENDPOINT) { window.location.href = o.mailto; showStatus(o.status, o.emailMsg + ' If nothing opened, email ' + TO + '.'); return; }
		o.button.disabled = true;
		const label = o.button.textContent;
		o.button.textContent = 'Sending…';
		o.status.hidden = true;
		if (o.photos && o.photos.length) v.photos = o.photos;
		// Opening a pop-up again starts a new submission with a new ID; a reply to an earlier one must not touch the new draft
		const id = v.submissionId, stillOpen = () => submissionId === id;
		// text/plain keeps this a "simple" request, so the browser skips the CORS preflight Apps Script can't answer
		fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(v), redirect: 'follow' })
			.then(r => { if (!r.ok) throw new Error('network'); return r.json(); })
			.then(res => {
				if (!stillOpen()) return;
				if (res && res.ok === true) { o.form.reset(); o.done(); showStatus(o.status, o.sentMsg); }
				else showStatus(o.status, (res && res.error) || 'Something went wrong. Please try again.', true);
			})
			.catch(() => { if (stillOpen()) showStatus(o.status, 'Couldn’t send, please try again.', true, { text: 'Or send it by email', href: o.mailto }); })
			.then(() => { o.button.disabled = false; o.button.textContent = label; });
	}

	// Gift pop-up: where to ship a line someone buys for us
	const smodal = $('fund-ship-modal'), sform = $('fund-ship-form'), sstatus = $('fund-ship-status'), slink = $('fund-ship-link'), scopy = $('fund-ship-copy');
	let sname = '', swhere = '';
	function openShip(line) {
		const g = line.gift, where = g.store || 'Amazon';
		sname = g.name;
		swhere = where;
		submissionId = newId();
		$('fund-ship-title').textContent = g.coordinate ? 'View item' : 'Gift this item';
		$('fund-ship-item').textContent = line.item + (g.coordinate ? '. Please coordinate with us before buying.' : '. Please have it shipped to the Dojo.');
		slink.href = g.url;
		slink.textContent = g.store ? (g.coordinate ? 'View at ' : 'Buy at ') + where : 'Buy on Amazon';
		slink.setAttribute('aria-label', slink.textContent + ' (opens in a new tab)');
		$('fund-ship-coord').hidden = !g.coordinate;
		$('fund-ship-wishlist').hidden = !!g.store;
		sform.hidden = !g.store;
		sform.reset();
		sstatus.hidden = true;
		scopy.textContent = 'Copy';
		openModal(smodal);
	}
	$('fund-ship-fine').innerHTML = ENDPOINT
		? `Your note goes to <a href="mailto:${TO}">${TO}</a>.`
		: `This opens your email app with a note addressed to <a href="mailto:${TO}">${TO}</a>. Just press send.`;
	$('fund-ship-contact').addEventListener('click', () => { closeModal(smodal); openContact(sname); });
	scopy.addEventListener('click', () => {
		const node = $('fund-ship-address');
		const select = () => {
			const r = document.createRange();
			r.selectNodeContents(node);
			const sel = window.getSelection();
			sel.removeAllRanges();
			sel.addRange(r);
			scopy.textContent = 'Selected';
		};
		if (navigator.clipboard) navigator.clipboard.writeText(node.innerText).then(() => { scopy.textContent = 'Copied'; }, select);
		else select();
	});
	sform.addEventListener('submit', e => {
		e.preventDefault();
		if (!sform.reportValidity()) return;
		const v = { type: 'purchase', item: sname, store: swhere, email: sform.elements.email.value.trim(), what: sform.elements.note.value.trim(), website: sform.elements.hp_check.value.trim(), submissionId: submissionId || (submissionId = newId()), source: window.location.href };
		sendMessage(v, {
			form: sform, status: sstatus, button: $('fund-ship-submit'), done: () => { submissionId = null; },
			mailto: mailtoFor('Purchased for Dojo 5.0: ' + v.item, ['Item: ' + v.item, 'Store: ' + v.store, 'Email: ' + (v.email || 'not given'), '', v.what]),
			emailMsg: 'Your email app should now be open with your note. Press send to finish.',
			sentMsg: 'Thanks! We’ll watch for it.'
		});
	});

	// Contact pop-up: offer an item you already own
	const cmodal = $('fund-contact-modal'), cform = $('fund-contact-form'), cstatus = $('fund-contact-status'), cthumbs = $('fund-contact-thumbs'), cphotos = $('fund-contact-photos');
	// cfiles holds the chosen photos already shrunk ({ file, data }), so unreadable ones are reported when they are picked
	let cname = '', cfiles = [], photoBatch = 0;
	function showThumbs() {
		cthumbs.querySelectorAll('img').forEach(i => URL.revokeObjectURL(i.src));
		cthumbs.innerHTML = '';
		cfiles.forEach(p => { const i = document.createElement('img'); i.src = URL.createObjectURL(p.file); i.alt = p.file.name; cthumbs.appendChild(i); });
	}
	function openContact(name, intro) {
		cform.reset();
		cfiles = [];
		showThumbs();
		cstatus.hidden = true;
		cname = name;
		submissionId = newId();
		$('fund-contact-intro').textContent = (intro || 'About: ' + name + '.') + ' Tell us what you have and add photos. We approve every item before it comes to the Dojo.';
		openModal(cmodal, cform.elements.email);
	}
	$('fund-contact-fine').innerHTML = ENDPOINT
		? `Your message and photos go to <a href="mailto:${TO}">${TO}</a>.`
		: `This opens your email app with your message addressed to <a href="mailto:${TO}">${TO}</a>. Attach your photos there and press send.`;
	cphotos.addEventListener('change', () => {
		const files = Array.from(cphotos.files).filter(f => f.type.indexOf('image/') === 0).slice(0, 6);
		const batch = ++photoBatch;
		cstatus.hidden = true;
		Promise.all(files.map(f => shrink(f).then(d => ({ file: f, data: d })))).then(list => {
			if (batch !== photoBatch) return; // a newer selection replaced this one
			cfiles = list.filter(p => p.data);
			const bad = list.filter(p => !p.data).map(p => p.file.name);
			showThumbs();
			if (bad.length) showStatus(cstatus, (bad.length === 1 ? 'This photo couldn’t be read and won’t be sent: ' : 'These photos couldn’t be read and won’t be sent: ') + bad.join(', ') + '. Try a JPEG or PNG.', true);
		});
	});
	cform.addEventListener('submit', e => {
		e.preventDefault();
		if (!cform.reportValidity()) return;
		const v = { type: 'offer', item: cname, email: cform.elements.email.value.trim(), what: cform.elements.what.value.trim(), website: cform.elements.hp_check.value.trim(), submissionId: submissionId || (submissionId = newId()), source: window.location.href };
		sendMessage(v, {
			form: cform, status: cstatus, button: $('fund-contact-submit'), photos: cfiles.map(p => p.data), done: () => { submissionId = null; cfiles = []; showThumbs(); },
			mailto: mailtoFor('Item offered for Dojo 5.0: ' + v.item, ['About: ' + v.item, 'Email: ' + v.email, '', v.what, '', '(Please attach photos of the item.)']),
			emailMsg: 'Your email app should now be open with your message. Attach your photos and press send.',
			sentMsg: 'Thanks! Your message is on its way.'
		});
	});

	/* ---------- Start ---------- */

	// The last feed answer this browser saw, so a return visit shows current totals at once
	try { progress = usable(JSON.parse(localStorage.getItem(CACHE_KEY))) || progress; } catch (err) { /* none saved */ }
	compute();
	const pageArea = areaBySlug(root.dataset.area || '');
	if (pageArea) state.area = pageArea.name;
	show(tokenFromHash(), 'intro');
	loadProgress();
})();
