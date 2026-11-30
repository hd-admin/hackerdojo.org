/* Dojo 5.0 fundraising page (/donations/). Markup: _includes/fundraising-page.html; data: _data/fundraising.yml;
   styles: static/css/donations.css.
   Screens are hash addresses: (none) the project list, #supported giving history, #project-<id>, #give-<id>,
   #give-general, #thanks-<id>-<amount>. An area's address (/donations/<area>/ or #<area>) opens the list filtered to it.
   Money: `donated` in the data file, plus purchases of giftable lines and Every.org gifts by designation, both from the
   live progress feed. Motion (motion.dev) only animates into states the page already shows; without it, or with
   reduced motion, every screen appears at once. */
(function () {
	'use strict';
	const root = document.getElementById('fund');
	if (!root) return;
	const app = document.getElementById('fund-app');
	const DATA = JSON.parse(document.getElementById('fund-data').textContent);
	const ENDPOINT = (root.dataset.endpoint || '').trim();
	const PROGRESS_URL = (root.dataset.progress || '').trim();
	const TO = 'donations@hackerdojo.com';
	const BASE = '/donations/';
	// Every.org fundraiser; each gift carries its project's designation so the totals sheet can sort it
	const EVERY = 'https://www.every.org/hacker-dojo?donateTo=hacker-dojo&fundraiser_id=0cf7a67a-7760-4d91-9ed1-07ad1d4704a5';

	const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const Motion = calm ? null : window.Motion || null;
	const EASE = [0.22, 1, 0.36, 1];

	const r2 = n => Math.round(n * 100) / 100;
	const money = n => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
	const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
	// Must match how the area pages' permalinks are built (donations/*.html)
	const slug = s => String(s).toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
	const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

	// Line drawings for the illustrations (24x24, stroked)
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
	const art = (p, cls) => `<span class="art tone-${slug(p.area || '')}${cls ? ' ' + cls : ''}" aria-hidden="true"><svg viewBox="0 0 24 24">${ART[p.art] || ART.dojo}</svg></span>`;

	// Data
	const AREAS = DATA.areas || [];
	const areaLabel = name => (AREAS.find(a => a.name === name) || {}).label || name;
	const PROJECTS = (DATA.projects || []).map(p => Object.assign({}, p, {
		donated: p.donated || 0,
		designation: p.designation || p.area + ' - general',
		lines: (p.lines || []).map(l => Object.assign({ bought: 0 }, l))
	}));
	const OTHER_ITEMS = DATA.other_items || [];
	const GENERAL = { id: 'general', general: true, title: 'Hacker Dojo', art: 'dojo', area: '' };
	let TOTAL = {}, OPEN = [], GIVEN = [];
	// Live progress: { raised: { "<designation>": net dollars }, purchased: { "<gift name>": count } }
	let progress = { raised: {}, purchased: {} };

	function compute() {
		PROJECTS.forEach(p => {
			p.funded = p.donated;
			p.lines.forEach(l => {
				l.bought = l.gift ? Math.min(progress.purchased[l.gift.name] || 0, l.qty) : 0;
				p.funded += l.bought * l.price;
			});
		});
		// Every.org money fills the projects with that designation first, in list order. Money given to an area's
		// "general" designation then fills the rest of that area. Anything left over still counts toward the total.
		const fill = (list, left) => list.reduce((rest, p) => { const take = Math.min(Math.max(0, p.goal - p.funded), rest); p.funded += take; return rest - take; }, left);
		let extra = 0;
		Object.keys(progress.raised).forEach(d => {
			const amount = Number(progress.raised[d]) || 0;
			const general = d.match(/^(.*) - general$/);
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
		// Volunteer work that replaced a paid quote counts as covered; it is shown in blue as money saved, not cash given
		const volunteered = r2(PROJECTS.reduce((s, p) => s + p.lines.filter(l => l.basis === 'volunteers').reduce((t, l) => t + l.qty * l.price, 0), 0));
		TOTAL = { goal, raised, volunteered, cash: r2(raised - volunteered) };
		// A general gift isn't tied to one project; it counts toward the whole campaign
		Object.assign(GENERAL, { goal, funded: raised, remaining: r2(goal - raised), pct: raised / goal * 100 });
	}
	compute();

	const byId = id => id === 'general' ? GENERAL : PROJECTS.find(p => p.id === id);
	const barW = p => (p.funded > 0 ? Math.max(p.pct, 2) : 0).toFixed(1) + '%';
	const pctText = pct => (Math.round(pct * 10) / 10) + '% funded';
	const BASIS = { retail: 'Retail price', estimate: 'Estimate', quote: 'Quote needed', listed: 'Wishlist price', check: 'Price to check', donated: 'Donated', volunteers: 'Volunteered' };
	const fmtQty = q => (q % 1 ? q.toFixed(1) : q);

	// Every.org. General gifts carry no designation, like a plain Every.org link.
	const everyUrl = (p, amount) => EVERY
		+ (p.general ? '' : '&designation=' + encodeURIComponent(p.designation))
		+ (amount > 0 ? '&amount=' + r2(amount) : '')
		+ '&frequency=ONCE#/donate/card';
	const openEvery = (p, amount) => window.open(everyUrl(p, amount), '_blank', 'noopener');

	// Screens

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

	function breakdown(p, open) {
		const rows = p.lines.map((l, i) => {
			let gift = '';
			if (l.gift && l.bought >= l.qty) gift = '<span class="gifted">✓ Gifted</span>';
			else if (l.gift) gift = (l.bought ? `<span class="gifted">${l.bought} of ${fmtQty(l.qty)} purchased</span>` : '')
				+ `<button type="button" class="gift-btn${l.gift.coordinate ? ' coord' : ''}" data-gift="${p.id}:${i}" aria-haspopup="dialog">${l.gift.coordinate ? 'View item' : 'Gift this item'}</button>`;
			return `<tr>
				<td>${esc(l.item)}${l.note ? `<small>${esc(l.note)}</small>` : ''}</td>
				<td class="num">${fmtQty(l.qty)} ${esc(l.unit)}</td>
				<td class="num">${money(l.price)}</td>
				<td class="num">${money(l.qty * l.price)}</td>
				<td><span class="basis b-${esc(l.basis)}">${BASIS[l.basis] || esc(l.basis)}</span></td>
				<td class="act">${l.link ? `<a class="sup" href="${esc(l.link)}" target="_blank" rel="noopener">Supplier ↗</a>` : ''}${gift}</td>
			</tr>`;
		}).join('');
		const sum = plural(p.lines.length, 'line', 'lines') + (p.quotes ? ` · ${p.quotes} awaiting ${p.quotes === 1 ? 'a quote' : 'quotes'}` : '');
		return `
		<details class="cost"${open ? ' open' : ''}>
			<summary>Cost breakdown · ${sum}</summary>
			<div class="cost-body">
				<div class="cost-scroll"><table>
					<thead><tr><th>Item or service</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Total</th><th>Price basis</th><th><span class="sr">Links</span></th></tr></thead>
					<tbody>${rows}</tbody>
				</table></div>
				<div class="cost-foot">
					<span>Project budget <b>${money(p.goal)}</b>${p.funded ? ` · covered <b>${money(p.funded)}</b>` : ''} · lines add up to <b>${money(p.priced)}</b></span>
					${p.priced > p.goal + 0.5 ? `<span class="flag">These lines come to ${money(p.priced - p.goal)} more than the budget. The budget may need to go up, or volunteers could cover the labor.</span>` : ''}
					${p.quotes ? `<span class="flag">${p.quotes} ${p.quotes === 1 ? 'cost is' : 'costs are'} still awaiting ${p.quotes === 1 ? 'a quote' : 'quotes'}, so the budget may change.</span>` : ''}
					${p.hasEst ? '<span>Lines marked Estimate are planning allowances, not final prices.</span>' : ''}
					${p.note ? `<span>${esc(p.note)}</span>` : ''}
				</div>
			</div>
		</details>`;
	}

	const MAKER = (() => {
		const traces = ['M0 440 H180 L220 400 H380', 'M1200 80 H1000 L960 120 H820 V200 H700', 'M1200 300 H1080 L1040 340 V460 H880', 'M640 520 V460 L680 420 H780', 'M0 50 H90 L130 90 H230', 'M900 0 V60 L940 100 H1100', 'M1200 470 H1120 L1080 430 H980'];
		const ends = [[380, 400], [700, 200], [880, 460], [780, 420], [230, 90], [1100, 100], [980, 430]];
		return '<div class="maker" aria-hidden="true"><svg viewBox="0 0 1200 520" preserveAspectRatio="xMidYMid slice">'
			+ traces.map(d => `<path class="trace" d="${d}"/>`).join('')
			+ traces.map((d, i) => `<path class="signal" d="${d}" style="animation-duration:${(5 + (i * 1.7) % 3.5).toFixed(1)}s;animation-delay:-${(i * 1.3).toFixed(1)}s"/>`).join('')
			+ ends.map(([x, y], i) => `<circle class="pad" cx="${x}" cy="${y}" r="7"/><circle class="led" cx="${x}" cy="${y}" r="3" style="animation-delay:-${(i * 0.45).toFixed(2)}s"/>`).join('')
			+ '</svg></div>';
	})();

	function hero() {
		const pct = TOTAL.raised / TOTAL.goal * 100, C = 2 * Math.PI * 56;
		const volLen = C * TOTAL.volunteered / TOTAL.goal, cashLen = C * TOTAL.cash / TOTAL.goal;
		return `
		<section class="hero">${MAKER}<div class="wrap">
			<div class="hero-copy">
				<div class="label">SUPPORT THE DOJO</div>
				<h1>Help equip our new home.</h1>
				<p>We’ve moved into 3200 Patrick Henry Dr, Santa Clara. Members have already given ${money(TOTAL.raised)}. Pick one of ${OPEN.length} projects below, from webcams to a laser cutter, and see exactly what your gift buys.</p>
				<div class="hero-actions">
					<a class="btn btn-green" href="#give-general">DONATE TO HACKER DOJO</a>
					<span class="small">Not sure which project? We’ll put it where it’s needed most.</span>
				</div>
				<form class="search" role="search" id="fund-search">
					<label class="sr" for="fund-q">Search projects and items</label>
					<svg class="glass" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M11 11l3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
					<input id="fund-q" type="search" placeholder="Search projects, e.g. coffee" value="${esc(state.q)}">
					<button class="btn btn-blue" type="submit">SEARCH</button>
				</form>
				<p class="hero-note">Already own something on our list? <button type="button" class="linkbtn" data-offer="" aria-haspopup="dialog">Contact us</button> first so we can check it works for the space. <a href="/hackerdojo5/">About the move</a>.</p>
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
							<circle class="ring-arc" cx="66" cy="66" r="56" fill="none" stroke="url(#fund-ring-vol)" stroke-width="12" stroke-dasharray="${volLen.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 66 66)"/>
							<circle class="ring-arc" cx="66" cy="66" r="56" fill="none" stroke="url(#fund-ring)" stroke-width="12" stroke-dasharray="${cashLen.toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-volLen).toFixed(1)}" transform="rotate(-90 66 66)"/>
						</svg>
						<div><span class="gauge-pct" data-pct="${Math.round(pct)}">${Math.round(pct)}%</span><span class="kicker">FUNDED</span></div>
					</div>
					<div class="totals">
						<div class="kicker">GIVEN BY OUR COMMUNITY</div>
						<div class="total" data-count="${TOTAL.raised}">${money(TOTAL.raised)}</div>
						<div class="to-go">of ${money(TOTAL.goal)} · <b>${money(TOTAL.goal - TOTAL.raised)} to go</b></div>
						<div class="ring-key"><span><i style="background:var(--green)"></i>${money(TOTAL.cash)} donated</span>${TOTAL.volunteered ? `<span><i style="background:var(--blue)"></i>${money(TOTAL.volunteered)} saved by volunteers</span>` : ''}</div>
					</div>
				</div>
				<div class="made">
					<div class="row"><span class="made-title">ALREADY MADE POSSIBLE</span></div>
					${GIVEN.map(p => `<div class="row"><span>${esc(p.title)}</span><b>${money(p.funded)}</b></div>`).join('')}
					<a class="history-link" href="#supported">View giving history</a>
				</div>
			</div>
		</div></section>`;
	}

	// One row per project: illustration | what it is and what it buys | how much is left + quick give, then the cost breakdown
	function projectRow(p) {
		const buys = p.buys || p.lines.filter(l => l.basis !== 'donated' && l.basis !== 'volunteers')
			.map(l => (l.qty > 1 && l.qty % 1 === 0 ? `${l.qty} × ` : '') + l.item).slice(0, 4).join(' · ') + (p.lines.length > 4 ? ' …' : '');
		return `
		<article class="card prow" data-pid="${p.id}">
			<a class="thumb" href="#project-${p.id}" aria-label="Open ${esc(p.title)}">${art(p)}</a>
			<div class="mid">
				<span class="area">${esc(areaLabel(p.area))}</span>
				<h3><a href="#project-${p.id}">${esc(p.title)}</a></h3>
				<p>${esc(p.description)}</p>
				<span class="includes"><b>Buys:</b> ${esc(buys)}</span>
			</div>
			<div class="money">
				<div class="bar" role="img" aria-label="${pctText(p.pct)}"><span style="width:${barW(p)}"></span></div>
				<span class="big" data-amt="${p.remaining}">${money(p.remaining)}<small> still needed</small></span>
				${p.quotes ? '<span class="est-tag">Budget estimate · quotes pending</span>' : ''}
				${p.donors ? `<span class="donors"><b>${p.donors}</b> ${p.donors === 1 ? 'donor' : 'donors'} so far</span>`
					: p.funded > 0 ? `<span class="small">${pctText(p.pct)}</span>`
					: '<span class="small">Be the first to support this project</span>'}
				<form class="quick" data-pid="${p.id}">
					<label class="sr" for="fund-amt-${p.id}">Amount to give to ${esc(p.title)}</label>
					<div class="custom"><span>$</span><input id="fund-amt-${p.id}" type="number" min="1" step="1" inputmode="decimal"></div>
					<button class="give-pill" type="submit">Give</button>
				</form>
			</div>
			${breakdown(p, false)}
		</article>`;
	}

	function givenRow(p) {
		return `
		<article class="card prow" data-pid="${p.id}">
			<a class="thumb" href="#project-${p.id}" aria-label="Open ${esc(p.title)}">${art(p)}</a>
			<div class="mid">
				<span class="area">${esc(areaLabel(p.area))}</span>
				<h3><a href="#project-${p.id}">${esc(p.title)}</a></h3>
				<span class="badge ${p.remaining === 0 ? 'st-funded' : 'st-part'}">${p.remaining === 0 ? 'FULLY FUNDED' : 'PARTLY FUNDED'}</span>
			</div>
			<div class="money">
				<div class="bar" role="img" aria-label="${pctText(p.pct)}"><span style="width:${barW(p)}"></span></div>
				<span class="big">${money(p.funded)}<small> given</small></span>
				<span class="small">${p.remaining === 0 ? 'Fully funded' : money(p.remaining) + ' still needed'}</span>
			</div>
			${breakdown(p, false)}
		</article>`;
	}

	function browse(tab) {
		const needed = tab === 'needed';
		const pf = PRICE_FILTERS.find(x => x.id === state.price) || PRICE_FILTERS[0];
		const sort = SORTS.find(s => s.id === state.sort) || SORTS[0];
		const list = OPEN.filter(p => pf.test(p) && (state.area === 'All areas' || p.area === state.area) && matches(p, state.q.trim()) && (!state.noFunding || p.funded === 0)).sort(sort.fn);
		const funded = PROJECTS.filter(p => p.remaining === 0).length;
		const areaChips = [{ name: 'All areas' }].concat(AREAS);
		app.innerHTML = hero() + `
		<section class="browse" id="fund-projects"><div class="wrap">
			<div class="toolbar">
				${needed
					? `<div class="sortbar"><span>${plural(list.length, 'project', 'projects')} · sorted by</span>
						${SORTS.map(s => `<button type="button" class="chip" data-sort="${s.id}" aria-pressed="${s.id === sort.id}">${s.label}</button>`).join('')}</div>
						<a class="history-link" href="#supported">View giving history</a>`
					: `<div class="sortbar"><a class="history-link" href="#needed">← Back to projects</a><span>· Giving history: ${money(TOTAL.raised)} given across ${plural(GIVEN.length, 'project', 'projects')}</span></div>`}
			</div>
			<div class="layout">
				<aside class="filters">
					<div>
						<h2>AMOUNT STILL NEEDED</h2>
						<div class="chips">${PRICE_FILTERS.map(x => `<button type="button" class="chip" data-price="${x.id}" aria-pressed="${x.id === pf.id}">${x.label}</button>`).join('')}</div>
					</div>
					<div>
						<h2>AREA</h2>
						<div class="chips">${areaChips.map(a => `<button type="button" class="chip" data-area="${esc(a.name)}" aria-pressed="${a.name === state.area}">${esc(a.label || a.name)}</button>`).join('')}</div>
					</div>
					<label><input type="checkbox" id="fund-none" ${state.noFunding ? 'checked' : ''}>No funding yet</label>
					<div class="card note">Have an item to donate? <button type="button" class="linkbtn" data-offer="" aria-haspopup="dialog">Contact us first</button> or email <a href="mailto:${TO}">${TO}</a></div>
				</aside>
				<div class="results">
					${needed
						? (list.length
							? `<div class="plist">${list.map(projectRow).join('')}</div>`
							: '<div class="card empty">No projects match these filters. <button type="button" class="linkbtn red" id="fund-clear">Clear filters</button></div>')
						: `<div class="stats">
								<div class="card stat"><span class="kicker">TOTAL GIVEN</span><b>${money(TOTAL.raised)}</b></div>
								<div class="card stat"><span class="kicker">FULLY FUNDED</span><b class="good">${plural(funded, 'project', 'projects')}</b></div>
								<div class="card stat"><span class="kicker">STILL TO RAISE</span><b>${money(TOTAL.goal - TOTAL.raised)}</b></div>
							</div>
							<div class="plist">${GIVEN.map(givenRow).join('')}</div>`}
				</div>
			</div>
		</div></section>
		${OTHER_ITEMS.length ? `<section class="others"><div class="wrap"><div class="card">
			<h2>Other items you can contribute</h2>
			<p>Contact us to coordinate one of these donations.</p>
			<div class="chips">${OTHER_ITEMS.map(t => `<button type="button" class="chip" data-offer="${esc(t)}" aria-haspopup="dialog">${esc(t)}</button>`).join('')}</div>
		</div></div></section>` : ''}`;

		const toList = () => setTimeout(() => { const s = document.getElementById('fund-projects'); if (s) s.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); }, 0);
		const refilter = () => { flipNav(needed ? 'needed' : 'supported'); toList(); };
		app.querySelectorAll('.chip[data-area]').forEach(b => b.onclick = () => { state.area = b.dataset.area; setAreaUrl(); refilter(); });
		app.querySelectorAll('.chip[data-price]').forEach(b => b.onclick = () => { state.price = b.dataset.price; refilter(); });
		app.querySelectorAll('.chip[data-sort]').forEach(b => b.onclick = () => { state.sort = b.dataset.sort; refilter(); });
		document.getElementById('fund-none').onchange = e => { state.noFunding = e.target.checked; refilter(); };
		const clear = document.getElementById('fund-clear');
		if (clear) clear.onclick = () => { Object.assign(state, { q: '', area: 'All areas', price: 'all', noFunding: false }); setAreaUrl(); refilter(); };
		document.getElementById('fund-search').onsubmit = e => {
			e.preventDefault();
			state.q = document.getElementById('fund-q').value;
			go('needed');
			toList();
		};
		app.querySelectorAll('form.quick').forEach(f => f.onsubmit = e => {
			e.preventDefault();
			const v = parseFloat(f.querySelector('input').value);
			const p = byId(f.dataset.pid), amount = v > 0 ? r2(v) : null;
			openEvery(p, amount);
			askConfirm(p, amount);
		});
	}

	function project(p) {
		app.innerHTML = `
		<section class="project"><div class="wrap">
			<a href="#needed" class="linkbtn back">← All projects</a>
			<div class="pj">
				<div class="pj-main">
					${art(p, 'wide')}
					<div>
						<span class="pj-area">${esc(areaLabel(p.area).toUpperCase())}</span>
						<h1>${esc(p.title)}</h1>
						<p class="lede">${esc(p.description)}</p>
					</div>
					<div class="card items">
						<div class="head"><h2>What your gift buys</h2><span>${money(p.goal)} budget</span></div>
						${breakdown(p, true)}
					</div>
				</div>
				<aside class="featured pj-side">
					<span class="amt">${money(p.remaining)}</span>
					<span>still needed</span>
					${p.quotes ? '<span class="est-tag">Budget estimate · quotes pending</span>' : ''}
					<div class="bar" role="img" aria-label="${pctText(p.pct)}"><span style="width:${barW(p)}"></span></div>
					<span>${p.funded > 0 ? `${money(p.funded)} given of ${money(p.goal)}` : 'Be the first to support this project'}</span>
					${p.remaining > 0 ? `<a class="btn btn-green btn-block" href="#give-${p.id}">GIVE TO THIS PROJECT</a>` : '<span class="badge st-funded">FULLY FUNDED</span>'}
					<div class="fine">Hacker Dojo is a 501(c)(3) nonprofit. Gifts are tax-deductible as allowed by law.</div>
				</aside>
			</div>
		</div></section>`;
	}

	function give(p) {
		if (state.forKey !== p.id) Object.assign(state, { forKey: p.id, amount: null, custom: '' });
		// Round amounts below what's left, plus the exact amount that finishes the project
		const rounds = [25, 50, 100, 250, 500, 1000];
		const opts = (p.general ? rounds : rounds.filter(v => v < p.remaining).slice(-4)).map(v => ({ v, label: '$' + v.toLocaleString('en-US') }));
		if (!p.general) opts.push({ v: p.remaining, label: 'Fund it all · ' + money(p.remaining), finish: true });
		if (state.amount === null) state.amount = opts.length > 1 ? opts[Math.min(1, opts.length - 2)].v : p.remaining;
		if (!opts.some(o => o.v === state.amount)) state.custom = String(state.amount);
		app.innerHTML = `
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
				<form id="fund-give-form">
					<h1>Choose an amount</h1>
					<div class="amounts" id="fund-amounts"><span class="glide" aria-hidden="true"></span>${opts.map(o => `<button type="button" data-v="${o.v}"${o.finish ? ' class="finish"' : ''}>${o.label}</button>`).join('')}</div>
					<label for="fund-custom">Or enter another amount</label>
					<div class="custom"><span>$</span><input id="fund-custom" type="number" min="1" step="1" inputmode="decimal" placeholder="Other" value="${esc(state.custom)}"></div>
					<div class="impact-line" id="fund-impact"></div>
					<button class="btn btn-green btn-block" type="submit" id="fund-submit">GIVE</button>
					<span class="small">Opens Every.org in a new tab to finish securely. Card, bank, PayPal, Venmo and stock accepted.</span>
				</form>
			</div>
		</div></section>`;
		const box = document.getElementById('fund-amounts'), custom = document.getElementById('fund-custom');
		const draw = () => {
			const c = parseFloat(state.custom), usingCustom = state.custom !== '' && c > 0;
			const amount = usingCustom ? c : state.amount;
			let chosen = null;
			box.querySelectorAll('button').forEach(b => { const on = !usingCustom && state.amount === parseFloat(b.dataset.v); b.setAttribute('aria-pressed', on); if (on) chosen = b; });
			glideTo(box, chosen);
			rollTo(document.getElementById('fund-impact'), amount, v => p.general
				? `${money(v)} goes where Hacker Dojo needs it most, from door locks to coffee.`
				: v >= p.remaining ? `${money(v)} fully funds ${p.title}.`
				: `${money(v)} brings ${p.title} to ${money(p.funded + v)} of ${money(p.goal)}.`);
			const btn = document.getElementById('fund-submit');
			rollTo(btn, amount, v => 'GIVE ' + money(v));
			btn.disabled = !(amount > 0);
			return amount;
		};
		box.querySelectorAll('button').forEach(b => b.onclick = () => { state.amount = parseFloat(b.dataset.v); state.custom = ''; custom.value = ''; draw(); });
		custom.oninput = () => { state.custom = custom.value; draw(); };
		document.getElementById('fund-give-form').onsubmit = e => {
			e.preventDefault();
			const amount = draw();
			if (amount > 0) { openEvery(p, amount); askConfirm(p, amount); }
		};
		draw();
	}

	function thanks(p, amount) {
		const covers = !p.general && amount >= p.remaining;
		const after = Math.min(p.goal, p.funded + amount), afterPct = after / p.goal * 100;
		const addW = Math.max(0, afterPct - parseFloat(barW(p))).toFixed(1) + '%';
		app.innerHTML = `
		<section class="thanks"><div class="wrap">
			<svg class="check" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="32"/><path d="M22 37l10 10 19-21"/></svg>
			<div class="label">THANK YOU</div>
			<h1>${covers ? 'You funded a whole project.' : 'You moved the Dojo forward.'}</h1>
			<p>${p.general
				? `Your ${money(amount)} gift goes where Hacker Dojo needs it most. Every.org emails your receipt.`
				: `Your ${money(amount)} gift goes to ${esc(p.title)}. Every.org emails your receipt, and we’ll let you know when it’s ordered.`}</p>
			<div class="card">
				<span class="who-name">${p.general ? 'Equipping our new home' : esc(p.title)}</span>
				<div class="bar" role="img" aria-label="${Math.round(afterPct)}% funded after your gift"><span style="width:${barW(p)}"></span><span class="add" style="width:${addW}"></span></div>
				<span>${money(after)} of ${money(p.goal)} · ${covers ? 'fully funded' : money(p.goal - after) + ' to go'}</span>
			</div>
			<div class="cta-row">
				<a class="btn btn-green" href="#needed">SEE MORE PROJECTS</a>
				<span class="or">OR</span>
				<a class="btn btn-purple" href="/volunteer/">VOLUNTEER</a>
			</div>
		</div></section>`;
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
				<button type="button" class="btn btn-green btn-block" id="fund-cf-yes"></button>
				<div class="row2">
					<button type="button" class="linkbtn" id="fund-cf-no">No, I didn’t donate</button>
					<a href="${everyUrl(p, amount)}" target="_blank" rel="noopener" class="small">Reopen Every.org ↗</a>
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
		input.oninput = label;
		input.onkeydown = e => { if (e.key === 'Enter' && value() > 0) yes.click(); };
		yes.onclick = () => { const v = value(); close(); state.forKey = null; go(`thanks-${p.id}-${v}`); };
		back.querySelector('#fund-cf-no').onclick = close;
		back.onclick = e => { if (e.target === back) close(); };
		document.addEventListener('keydown', onKey);
		(amount > 0 ? yes : input).focus();
		if (Motion) {
			Motion.animate(back, { opacity: [0, 1] }, { duration: 0.25 });
			Motion.animate(back.firstElementChild, { opacity: [0, 1], transform: ['translateY(16px) scale(.96)', 'translateY(0px) scale(1)'] }, { duration: 0.4, easing: EASE });
		}
	}

	// Routing

	const areaBySlug = s => AREAS.find(a => slug(a.name) === slug(s));
	// The list's address follows the area filter, so it can be shared
	function setAreaUrl() {
		const a = AREAS.find(x => x.name === state.area);
		if (window.history && history.replaceState) history.replaceState(null, '', (a ? BASE + slug(a.name) + '/' : BASE) + location.search);
	}
	// Hash → screen token; an area hash (#security) selects that area and shows the list
	function tokenFromHash() {
		const t = decodeURIComponent(location.hash.slice(1));
		const a = t && areaBySlug(t);
		if (a) { state.area = a.name; return 'needed'; }
		return t || 'needed';
	}
	let current = '';
	function render(quiet) {
		root.querySelectorAll('.confetti').forEach(c => c.remove());
		const parts = current.split('-'), p = byId(parts[1]);
		if (parts[0] === 'project' && p && !p.general) project(p);
		else if (parts[0] === 'give' && p) give(p);
		else if (parts[0] === 'thanks' && p && parseFloat(parts[2]) > 0) thanks(p, parseFloat(parts[2]));
		else if (parts[0] === 'supported') browse('supported');
		else browse('needed');
		smoothDetails();
		if (!quiet) enhance();
	}
	// Follows a link: records it in the browser history, then changes screens
	function go(token, fromArt) {
		if (token !== current) history.pushState(null, '', token === 'needed' ? location.pathname + location.search : '#' + token);
		nav(token, false, fromArt);
	}

	let navId = 0, morphing = false, listScroll = 0;
	function nav(token, instant, fromArt) {
		const id = ++navId;
		const toList = token === 'needed' || token === 'supported';
		const swap = () => { current = token; render(); if (!toList) window.scrollTo(0, 0); };
		if (instant || !Motion) return swap();
		// The illustration you clicked lifts off the page as a "ghost" and flies to where it sits on the next screen
		let ghost = null;
		if (fromArt && fromArt.getBoundingClientRect().height) {
			const r = fromArt.getBoundingClientRect();
			ghost = fromArt.cloneNode(true);
			ghost.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${getComputedStyle(fromArt).borderRadius};z-index:30;margin:0;pointer-events:none;box-shadow:0 18px 50px rgba(0,0,0,.18)`;
			root.appendChild(ghost);
			fromArt.style.visibility = 'hidden';
		}
		const leavingProject = current.startsWith('project-');
		if (!/^(project|give|thanks)-/.test(current) && current !== 'supported' && !toList) listScroll = window.scrollY;
		// A fallback timer makes sure the screen still changes if the fade-out is interrupted
		let done = false;
		const next = () => {
			if (done || id !== navId) { if (ghost && id !== navId) ghost.remove(); return; }
			done = true;
			app.style.transform = '';
			morphing = !!ghost;
			swap();
			morphing = false;
			if (toList && leavingProject) window.scrollTo(0, listScroll);
			const dest = ghost && (app.querySelector('.pj-main > .art, .who .art') || app.querySelector(`.prow[data-pid="${fromArt.dataset.pid}"] .thumb .art`));
			if (ghost && dest) {
				const d = dest.getBoundingClientRect();
				dest.style.visibility = 'hidden';
				const land = () => { dest.style.visibility = ''; ghost.remove(); };
				Motion.animate(ghost, { left: d.left + 'px', top: d.top + 'px', width: d.width + 'px', height: d.height + 'px', borderRadius: getComputedStyle(dest).borderRadius, boxShadow: '0 0 0 rgba(0,0,0,0)' }, { duration: 0.69, easing: EASE }).then(land);
				setTimeout(land, 1035);
			} else if (ghost) ghost.remove();
			// Everything else on a project page arrives in a gentle cascade
			const parts = app.querySelectorAll('.project .wrap > a, .pj-main > div, .pj-main > .items, .pj-side');
			if (parts.length) {
				app.style.opacity = 1;
				app.querySelectorAll('.pj-main').forEach(el => { el.dataset.flip = '1'; });
				parts.forEach(el => { el.dataset.flip = '1'; });
				Motion.animate(parts, { opacity: [0, 1], transform: ['translateY(24px)', 'translateY(0px)'] }, { duration: 0.69, delay: Motion.stagger(0.08, { start: ghost ? 0.21 : 0.06 }), easing: EASE });
			} else {
				Motion.animate(app, { opacity: [0, 1], transform: ['translateY(10px)', 'translateY(0px)'] }, { duration: 0.52, easing: EASE });
			}
		};
		// The old screen dims and settles back slightly while the illustration lifts out of it
		Motion.animate(app, { opacity: [1, 0], transform: ['scale(1)', 'scale(.985)'] }, { duration: ghost ? 0.32 : 0.23, easing: 'ease-in' }).then(next);
		setTimeout(next, 520);
	}

	// Motion

	let firstPaint = true, popSel = null;
	function enhance() {
		if (!Motion) return;
		const { animate, inView, stagger } = Motion;
		const intro = firstPaint;
		firstPaint = false;
		if (intro) {
			const h1 = app.querySelector('.hero h1');
			if (h1) {
				h1.innerHTML = h1.textContent.split(' ').map(w => `<span class="w">${esc(w)}</span>`).join(' ');
				animate(h1.querySelectorAll('.w'), { opacity: [0, 1], transform: ['translateY(.5em) rotate(4deg)', 'translateY(0em) rotate(0deg)'] }, { duration: 0.6, delay: stagger(0.08, { start: 0.15 }), easing: EASE });
			}
			const heroBits = app.querySelectorAll('.hero-copy > *:not(h1), .hero .impact');
			if (heroBits.length) animate(heroBits, { opacity: [0, 1], transform: ['translateY(14px)', 'translateY(0px)'] }, { duration: 0.6, delay: stagger(0.07), easing: EASE });
			const pctEl = app.querySelector('[data-pct]');
			if (pctEl) animate(0, +pctEl.dataset.pct, { duration: 1.4, easing: EASE, onUpdate: v => { pctEl.textContent = Math.round(v) + '%'; } });
			const total = app.querySelector('[data-count]');
			if (total) { const end = +total.dataset.count; animate(0, end, { duration: 1.4, easing: EASE, onUpdate: v => { total.textContent = money(v); }, onComplete: () => { total.textContent = money(end); } }); }
			const made = app.querySelectorAll('.made .row');
			if (made.length) animate(made, { opacity: [0, 1], transform: ['translateX(16px)', 'translateX(0px)'] }, { duration: 0.45, delay: stagger(0.07, { start: 0.6 }), easing: EASE });
			// Blue (volunteered) draws first, then green (donated) continues from where it ends
			app.querySelectorAll('.ring-arc').forEach((arc, i) => {
				animate(arc, { strokeDasharray: ['0 352', arc.getAttribute('stroke-dasharray')] }, { duration: i ? 1.1 : 0.9, delay: i ? 0.8 : 0, easing: EASE });
			});
		}
		// Rows rise in as they scroll into view, a few at a time
		let queue = 0;
		inView(app.querySelectorAll('.prow, .give .featured, .thanks .wrap > *, .pj-main, .pj-side'), ({ target: el }) => {
			if (el.dataset.flip) return;
			const d = (queue++ % 6) * 0.06;
			animate(el, { opacity: [0, 1], transform: ['translateY(18px)', 'translateY(0px)'] }, { duration: 0.5, delay: d, easing: EASE });
			const svg = el.querySelector('.thumb svg');
			if (svg) animate(svg, { opacity: [0, 1], transform: ['scale(.6) rotate(-8deg)', 'scale(1) rotate(0deg)'] }, { duration: 0.7, delay: d + 0.1, easing: EASE });
			const big = el.querySelector('.big[data-amt]');
			if (big && big.firstChild) { const end = +big.dataset.amt, t = big.firstChild; animate(0, end, { duration: 0.9, delay: d + 0.1, easing: EASE, onUpdate: v => { t.textContent = money(v); }, onComplete: () => { t.textContent = money(end); } }); }
			requestAnimationFrame(() => { queue = 0; });
		}, { amount: 0.1 });
		// Progress bars fill from the left when they appear
		inView(app.querySelectorAll('.bar > span'), ({ target: el }) => {
			animate(el, { transform: ['scaleX(0)', 'scaleX(1)'] }, { duration: 1, delay: 0.15, easing: EASE });
		}, { amount: 0.5 });

		if (popSel) {
			const chip = app.querySelector(popSel);
			popSel = null;
			if (chip) animate(chip, { transform: ['scale(.86)', 'scale(1.06)', 'scale(1)'] }, { duration: 0.35, easing: EASE });
		}
		const big = app.querySelector('.pj-main > .art svg, .who .art svg');
		if (big && !morphing) animate(big, { transform: ['scale(.7)', 'scale(1)'], opacity: [0, 1] }, { duration: 0.7, easing: EASE });
		const amts = app.querySelectorAll('#fund-amounts button');
		if (amts.length) animate(amts, { opacity: [0, 1], transform: ['translateY(8px)', 'translateY(0px)'] }, { duration: 0.3, delay: stagger(0.04, { start: 0.15 }), easing: EASE });
		const check = app.querySelector('.check');
		if (check) {
			const c = check.querySelector('circle'), k = check.querySelector('path');
			[c, k].forEach(el => { const L = el.getTotalLength(); el.style.strokeDasharray = L; el.style.strokeDashoffset = L; });
			animate(c, { strokeDashoffset: [c.getTotalLength(), 0] }, { duration: 0.5, easing: EASE });
			animate(k, { strokeDashoffset: [k.getTotalLength(), 0] }, { duration: 0.4, delay: 0.4, easing: EASE });
			setTimeout(confetti, 650);
			const head = app.querySelector('.thanks h1');
			if (head) animate(head, { transform: ['scale(.92)', 'scale(1.03)', 'scale(1)'] }, { duration: 0.6, delay: 0.5, easing: EASE });
		}
	}

	// Amounts roll to their new value instead of jumping
	function rollTo(el, to, fmt) {
		const from = el._val;
		el._val = to;
		if (el._roll) el._roll.stop();
		if (!Motion || from == null || !(to > 0) || !(from > 0) || from === to) { el.textContent = fmt(to); return; }
		el._roll = Motion.animate(from, to, { duration: 0.45, easing: EASE, onUpdate: v => { el.textContent = fmt(r2(v)); }, onComplete: () => { el.textContent = fmt(to); } });
	}

	// The green pill slides to the amount you pick
	function glideTo(box, btn) {
		const g = box.querySelector('.glide');
		box.classList.toggle('has-glide', !!btn);
		if (!btn) { g.style.opacity = 0; return; }
		const at = `translate(${btn.offsetLeft}px,${btn.offsetTop}px)`, first = g.style.opacity !== '1';
		g.style.width = btn.offsetWidth + 'px'; g.style.height = btn.offsetHeight + 'px'; g.style.opacity = 1;
		if (!Motion || first) { g.style.transform = at; return; }
		Motion.animate(g, { transform: at }, { type: 'spring', stiffness: 420, damping: 34 });
	}

	// Filter and sort changes slide rows that stay to their new spot; new rows fade in
	function flipNav(token) {
		const top = el => el.getBoundingClientRect().top - (el.closest('.plist') || app).getBoundingClientRect().top;
		const before = {};
		app.querySelectorAll('.prow[data-pid]').forEach(el => { before[el.dataset.pid] = top(el); });
		nav(token, true);
		if (!Motion) return;
		app.querySelectorAll('.prow[data-pid]').forEach((el, i) => {
			const old = before[el.dataset.pid];
			el.dataset.flip = '1';
			if (old == null) Motion.animate(el, { opacity: [0, 1], transform: ['scale(.97)', 'scale(1)'] }, { duration: 0.4, delay: Math.min(i, 8) * 0.035, easing: EASE });
			else if (Math.abs(old - top(el)) > 1) Motion.animate(el, { transform: [`translateY(${old - top(el)}px)`, 'translateY(0px)'] }, { type: 'spring', stiffness: 220, damping: 27 });
		});
	}

	// A short burst of confetti from the check mark on the thank-you screen
	function confetti() {
		const from = app.querySelector('.check');
		if (!from || !Motion) return;
		const r = from.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
		const colors = ['oklch(.524 .11 150)', 'oklch(.79 .16 150)', '#6d3bdb', '#b59cf0', '#ffc94d', '#ff8a65'];
		for (let i = 0; i < 70; i++) {
			const c = document.createElement('span');
			c.className = 'confetti';
			c.style.background = colors[i % colors.length];
			root.appendChild(c);
			const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 260;
			const dx = Math.cos(a) * v, dy = Math.sin(a) * v - 120, fall = 260 + Math.random() * 240, spin = (Math.random() - 0.5) * 900;
			Motion.animate(c, {
				transform: [`translate(${x0}px,${y0}px) rotate(0deg) scale(.6)`, `translate(${x0 + dx}px,${y0 + dy}px) rotate(${spin / 2}deg) scale(1)`, `translate(${x0 + dx * 1.3}px,${y0 + dy + fall}px) rotate(${spin}deg) scale(.8)`],
				opacity: [1, 1, 0]
			}, { duration: 1.6 + Math.random() * 0.8, easing: 'ease-out' }).then(() => c.remove());
		}
	}

	// Cost breakdowns open and close with a height animation instead of a jump
	function smoothDetails() {
		app.querySelectorAll('details.cost').forEach(d => {
			const sum = d.querySelector('summary'), body = d.querySelector('.cost-body');
			sum.addEventListener('click', e => {
				if (!Motion) return;
				e.preventDefault();
				if (!d.open) {
					d.open = true;
					Motion.animate(body, { height: [0, body.scrollHeight + 'px'], opacity: [0, 1] }, { duration: 0.35, easing: EASE }).then(() => { body.style.height = ''; });
					Motion.animate(body.querySelectorAll('tbody tr'), { opacity: [0, 1], transform: ['translateX(-10px)', 'translateX(0px)'] }, { duration: 0.3, delay: Motion.stagger(0.04, { start: 0.1 }), easing: EASE });
				} else {
					Motion.animate(body, { height: [body.scrollHeight + 'px', 0], opacity: [1, 0] }, { duration: 0.25, easing: EASE }).then(() => { d.open = false; body.style.height = ''; body.style.opacity = ''; });
				}
			});
		});
	}

	// Page-wide behaviour, all inside #fund

	root.addEventListener('click', e => {
		// A chip you just picked pops after the list re-renders
		const chip = e.target.closest('.chip');
		if (chip) popSel = ['area', 'price', 'sort'].map(k => chip.dataset[k] != null ? `.chip[data-${k}="${CSS.escape(chip.dataset[k])}"]` : '').find(Boolean) || null;
		const gift = e.target.closest('[data-gift]');
		if (gift) { const [pid, i] = gift.dataset.gift.split(':'); return openShip(byId(pid).lines[+i]); }
		const offer = e.target.closest('[data-offer]');
		if (offer) return offer.dataset.offer ? openContact(offer.dataset.offer) : openContact('Item you already own', 'Already own something on our list?');
		const a = e.target.closest('a[href^="#"]');
		if (!a || !app.contains(a)) return;
		e.preventDefault();
		const token = a.getAttribute('href').slice(1);
		// Illustration to carry across: the row's, or the project's when heading back or on to giving
		let fromArt = null;
		if ((/^(project|give)-/.test(token) || token === 'needed') && token !== 'give-general' && current !== 'give-general') {
			const row = a.closest('.prow');
			fromArt = row ? row.querySelector('.thumb .art') : /^(project|give)-/.test(current) ? app.querySelector('.pj-main > .art, .who .art') : null;
			if (fromArt) fromArt.dataset.pid = token.split('-')[1] || current.split('-')[1];
		}
		go(token, fromArt);
	});
	window.addEventListener('popstate', () => nav(tokenFromHash(), false));

	// A soft green light follows the pointer across the hero's graph paper
	root.addEventListener('pointermove', e => {
		const m = app.querySelector('.maker');
		if (!m || calm) return;
		const r = m.getBoundingClientRect();
		m.style.setProperty('--mx', (e.clientX - r.left) + 'px');
		m.style.setProperty('--my', (e.clientY - r.top) + 'px');
	}, { passive: true });

	// Buttons ripple out from where you press them
	root.addEventListener('pointerdown', e => {
		const b = e.target.closest('.btn, .give-pill, .chip, .amounts button');
		if (!b || !Motion || b.disabled) return;
		const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
		const dot = document.createElement('span');
		dot.className = 'ripple';
		dot.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
		b.appendChild(dot);
		Motion.animate(dot, { transform: ['scale(0)', 'scale(1)'], opacity: [0.3, 0] }, { duration: 0.55, easing: EASE }).then(() => dot.remove());
	});

	// Gift and contact pop-ups (the site's .modal pattern)

	const $ = id => document.getElementById(id);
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
		const f = Array.from(box.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])')).filter(el => el.offsetParent !== null && el.tabIndex !== -1);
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
				c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
				c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
				URL.revokeObjectURL(img.src);
				res({ name: file.name, data: c.toDataURL('image/jpeg', .82) });
			};
			img.onerror = () => res(null);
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
		sname = g.name; swhere = where; submissionId = newId();
		$('fund-ship-title').textContent = g.coordinate ? 'View item' : 'Gift this item';
		$('fund-ship-item').textContent = line.item + (g.coordinate ? '. Please coordinate with us before buying.' : '. Please have it shipped to the Dojo.');
		slink.href = g.url;
		slink.textContent = g.store ? (g.coordinate ? 'View at ' : 'Buy at ') + where : 'Buy on Amazon';
		slink.setAttribute('aria-label', slink.textContent + ' (opens in a new tab)');
		$('fund-ship-coord').hidden = !g.coordinate;
		$('fund-ship-wishlist').hidden = !!g.store;
		sform.hidden = !g.store;
		sform.reset(); sstatus.hidden = true; scopy.textContent = 'Copy';
		openModal(smodal);
	}
	$('fund-ship-fine').innerHTML = ENDPOINT ? `Your note goes to <a href="mailto:${TO}">${TO}</a>.` : `This opens your email app with a note addressed to <a href="mailto:${TO}">${TO}</a>. Just press send.`;
	$('fund-ship-contact').onclick = () => { closeModal(smodal); openContact(sname); };
	scopy.onclick = () => {
		const node = $('fund-ship-address'), text = node.innerText;
		const select = () => { const r = document.createRange(); r.selectNodeContents(node); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); scopy.textContent = 'Selected'; };
		if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => { scopy.textContent = 'Copied'; }, select); else select();
	};
	sform.addEventListener('submit', e => {
		e.preventDefault();
		if (!sform.reportValidity()) return;
		const v = { type: 'purchase', item: sname, store: swhere, email: sform.elements.email.value.trim(), what: sform.elements.note.value.trim(), website: sform.elements.hp_check.value.trim(), submissionId: submissionId || (submissionId = newId()), source: window.location.href };
		sendMessage(v, { form: sform, status: sstatus, button: $('fund-ship-submit'), done: () => { submissionId = null; },
			mailto: mailtoFor('Purchased for Dojo 5.0: ' + v.item, ['Item: ' + v.item, 'Store: ' + v.store, 'Email: ' + (v.email || 'not given'), '', v.what]),
			emailMsg: 'Your email app should now be open with your note. Press send to finish.',
			sentMsg: 'Thanks! We’ll watch for it.' });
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
		cform.reset(); cfiles = []; showThumbs(); cstatus.hidden = true; cname = name; submissionId = newId();
		$('fund-contact-intro').textContent = (intro || 'About: ' + name + '.') + ' Tell us what you have and add photos. We approve every item before it comes to the Dojo.';
		openModal(cmodal, cform.elements.email);
	}
	$('fund-contact-fine').innerHTML = ENDPOINT ? `Your message and photos go to <a href="mailto:${TO}">${TO}</a>.` : `This opens your email app with your message addressed to <a href="mailto:${TO}">${TO}</a>. Attach your photos there and press send.`;
	cphotos.onchange = () => {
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
	};
	cform.addEventListener('submit', e => {
		e.preventDefault();
		if (!cform.reportValidity()) return;
		const v = { type: 'offer', item: cname, email: cform.elements.email.value.trim(), what: cform.elements.what.value.trim(), website: cform.elements.hp_check.value.trim(), submissionId: submissionId || (submissionId = newId()), source: window.location.href };
		sendMessage(v, { form: cform, status: cstatus, button: $('fund-contact-submit'), photos: cfiles.map(p => p.data), done: () => { submissionId = null; cfiles = []; showThumbs(); },
			mailto: mailtoFor('Item offered for Dojo 5.0: ' + v.item, ['About: ' + v.item, 'Email: ' + v.email, '', v.what, '', '(Please attach photos of the item.)']),
			emailMsg: 'Your email app should now be open with your message. Attach your photos and press send.',
			sentMsg: 'Thanks! Your message is on its way.' });
	});

	// Start: an area page (data-area) or an area hash opens the list filtered to that area
	const pageArea = areaBySlug(root.dataset.area || '');
	if (pageArea) state.area = pageArea.name;
	current = tokenFromHash();
	render();

	// Live progress from the Donations sheet; the page works without it
	if (PROGRESS_URL && window.fetch) {
		fetch(PROGRESS_URL, { cache: 'no-store', redirect: 'follow' })
			.then(r => r.ok ? r.json() : null)
			.then(data => {
				if (!data || typeof data !== 'object') return;
				progress = { raised: data.raised || {}, purchased: data.purchased || {} };
				compute();
				// Redraw the list or a project page in place; leave a give form alone so a half-typed amount isn't lost
				if (!/^(give|thanks)-/.test(current)) { const y = window.scrollY; render(true); window.scrollTo(0, y); }
			})
			.catch(() => {});
	}
})();
