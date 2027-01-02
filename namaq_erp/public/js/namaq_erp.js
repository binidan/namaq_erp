// Namaq ERP - White-label UI, Transaction Status Stepper & Collapsible Report Filters
(function () {
	const STEPPER_FLOWS = {
		Quotation: ["Draft", "Open", "Ordered"],
		"Sales Order": ["Draft", "To Deliver and Bill", "Completed"],
		"Delivery Note": ["Draft", "To Bill", "Completed"],
		"Sales Invoice": ["Draft", "Unpaid", "Paid"],
		"Purchase Order": ["Draft", "To Receive and Bill", "Completed"],
		"Purchase Receipt": ["Draft", "To Bill", "Completed"],
		"Stock Entry": ["Draft", "Submitted"],
	};

	const syncNavbarNotifications = () => {
		const $dot = $(".namaq-top-navbar .namaq-notif-dot");
		if (!$dot.length) return;
		const hasUnread =
			(frappe.boot?.notification_unread_count || 0) > 0 ||
			$(".sidebar-notification .notification-count:not(.hidden)").length > 0;
		$dot.toggleClass("hidden", !hasUnread);
	};

	const setupTopNavbar = () => {
		try {
			if (!window.frappe || !frappe.session || frappe.session.user === "Guest") return;
			const $mainSection = $(".main-section").first();
			if (!$mainSection.length) return;

			// Remove any legacy navbar mounted inside .sticky-top
			$mainSection.find(".sticky-top > .namaq-top-navbar").remove();
			$("body").addClass("namaq-desk-shell");

			let $nav = $("body > .namaq-top-navbar");
			if (!$nav.length) {
				const showSearch = frappe.boot?.desk_settings?.search_bar !== 0;
				const showNotif = frappe.boot?.desk_settings?.notifications !== 0;
				const showFlow = Boolean(frappe.model?.can_read?.("Flow Session"));
				const userName = frappe.utils.escape_html(
					frappe.session.user_fullname || frappe.session.user || ""
				);
				const avatarHtml = frappe.avatar ? frappe.avatar(frappe.session.user, "avatar-small") : "";

				$nav = $(`
					<header class="namaq-top-navbar" role="navigation" aria-label="${__("Top Navigation")}">
						<div class="namaq-top-navbar-left">
							<a href="/desk" class="namaq-brand-link" title="${__("Home")}">
								<span class="namaq-brand-logo-wrap">
									<img src="/assets/namaq_erp/images/namaq-icon.png?v=2" alt="Logo" class="namaq-brand-logo" />
								</span>
							</a>
						</div>
						<div class="namaq-top-navbar-right">
							${
								showSearch
									? `<button type="button" class="namaq-nav-icon-btn namaq-nav-search-btn" title="${__("Search (Ctrl+K)")}" aria-label="${__("Search")}">
										${frappe.utils.icon("search", "sm")}
									</button>`
									: ""
							}
							${
								showFlow
									? `<button type="button" class="namaq-nav-icon-btn namaq-nav-flow-btn" title="${__("Flow")}" aria-label="${__("Flow")}">
										${frappe.utils.icon("flow", "sm")}
									</button>`
									: ""
							}
							${
								showNotif
									? `<button type="button" class="namaq-nav-icon-btn namaq-nav-notif-btn" title="${__("Notifications")}" aria-label="${__("Notifications")}">
										${frappe.utils.icon("bell", "sm")}
										<span class="namaq-notif-dot hidden" aria-live="polite"></span>
									</button>`
									: ""
							}
							<div class="namaq-nav-user">
								<button type="button" class="namaq-nav-user-btn" aria-label="${__("User Menu")}">
									${avatarHtml}
									<span class="namaq-nav-user-name">${userName}</span>
									${frappe.utils.icon("chevron-down", "xs")}
								</button>
							</div>
						</div>
					</header>
				`);

				$("body").prepend($nav);

				$nav.find(".namaq-nav-search-btn").on("click", () => {
					const $orig = $(
						".dock-utilities .navbar-modal-search-mobile, .standard-items-band .navbar-modal-search-mobile"
					).first();
					if ($orig.length) {
						$orig.trigger("click");
					} else {
						document.dispatchEvent(
							new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true })
						);
					}
				});

				$nav.find(".namaq-nav-flow-btn").on("click", () => {
					window.flow?.toggle?.();
				});

				$nav.find(".namaq-nav-notif-btn").on("click", () => {
					frappe.ui?.sidebar_panels?.toggle?.("notifications");
				});
			}

			const $userWrap = $nav.find(".namaq-nav-user");
			if (
				$userWrap.length &&
				!$userWrap.data("namaq-user-menu-bound") &&
				frappe.app?.sidebar?.create_user_menu
			) {
				frappe.app.sidebar.create_user_menu({
					parent: $userWrap,
					button: $userWrap.find(".namaq-nav-user-btn"),
					side: "bottom",
					align: "end",
				});
				$userWrap.data("namaq-user-menu-bound", true);
			}

			syncNavbarNotifications();
		} catch (e) {
			// Never interrupt desk rendering
		}
	};

	const applyNamaqPolish = () => {
		try {
			const placeholder = __("Search parts, invoices, customers...");
			$("#navbar-search, .navbar-search-bar input, .search-bar input").attr("placeholder", placeholder);

			const $helpLinks = $(".dropdown-help #help-links");
			if ($helpLinks.length) {
				$helpLinks
					.find("a")
					.filter((_, el) =>
						/frappe|erpnext|documentation|forum|report an issue/i.test(
							$(el).text() + " " + ($(el).attr("href") || "")
						)
					)
					.closest("li, a")
					.hide();
			}

			// Hide "Documentation" and extra views (Kanban/Gantt/Calendar/Map) in Frappe v16 .es-menu panels & Bootstrap dropdowns
			const HIDE_MENU_LABELS = new Set([
				"documentation",
				"kanban",
				"kanban view",
				"gantt",
				"gantt view",
				"calendar",
				"calendar view",
				"map",
				"map view",
			]);

			const filterMenuItems = () => {
				document.querySelectorAll(".es-menu__item, .dropdown-menu a, .dropdown-menu .dropdown-item").forEach((el) => {
					const labelEl = el.querySelector(".es-menu__label");
					// Read direct text of .es-menu__label (excluding any nested description)
					let label = "";
					if (labelEl) {
						const descEl = labelEl.querySelector(".es-menu__description");
						const fullText = (labelEl.textContent || "").trim();
						const descText = descEl ? (descEl.textContent || "").trim() : "";
						label = (descText ? fullText.replace(descText, "") : fullText).trim().toLowerCase();
					} else {
						label = (el.textContent || "").trim().toLowerCase();
					}
					const href = (el.getAttribute("href") || "").toLowerCase();
					const view = (el.getAttribute("data-view") || "").toLowerCase();
					if (
						HIDE_MENU_LABELS.has(label) ||
						HIDE_MENU_LABELS.has(view) ||
						/docs\.(erpnext|frappe)|frappeframework\.com/.test(href)
					) {
						el.style.setProperty("display", "none", "important");
					}
				});

				// Hide empty .es-menu__group wrappers left behind
				document.querySelectorAll(".es-menu__group").forEach((grp) => {
					const hasVisible = Array.from(grp.querySelectorAll(".es-menu__item")).some(
						(item) => item.style.display !== "none"
					);
					if (!hasVisible) {
						grp.style.setProperty("display", "none", "important");
					}
				});
			};

			filterMenuItems();

			if (!window.__namaqMenuObserver) {
				window.__namaqMenuObserver = new MutationObserver((mutations) => {
					for (const m of mutations) {
						if (
							(m.target instanceof Element && m.target.closest(".es-menu")) ||
							Array.from(m.addedNodes).some(
								(n) => n.nodeType === 1 && (n.classList.contains("es-menu") || n.querySelector?.(".es-menu__item"))
							)
						) {
							filterMenuItems();
							break;
						}
					}
				});
				window.__namaqMenuObserver.observe(document.body, { childList: true, subtree: true });
			}
		} catch (e) {
			// Never interrupt Desk loading
		}
	};

	const renderStatusStepper = (frm) => {
		try {
			const steps = STEPPER_FLOWS[frm.doctype];
			if (!steps || !frm.layout || !frm.layout.wrapper) return;

			const $wrapper = $(frm.layout.wrapper);
			$wrapper.find(".namaq-status-stepper").remove();

			const docstatus = frm.doc.docstatus;
			const status = frm.doc.status || (docstatus === 0 ? "Draft" : "Submitted");

			let activeIdx = 0;
			if (docstatus === 2 || status === "Cancelled") {
				activeIdx = -1;
			} else if (docstatus === 1) {
				const matchIdx = steps.findIndex((s) => s.toLowerCase() === String(status).toLowerCase());
				activeIdx = matchIdx >= 0 ? matchIdx : steps.length - 1;
			}

			const html = steps
				.map((label, idx) => {
					let cls = "namaq-step";
					let icon = idx + 1;
					if (activeIdx === -1 && idx === 0) {
						cls += " is-cancelled";
						icon = "×";
					} else if (idx < activeIdx) {
						cls += " is-done";
						icon = "✓";
					} else if (idx === activeIdx) {
						cls += " is-active";
					}
					const sep = idx < steps.length - 1 ? '<span class="namaq-step-sep"></span>' : "";
					return `<div class="${cls}"><span class="namaq-step-dot">${icon}</span><span>${__(
						idx === 0 && activeIdx === -1 ? "Cancelled" : label
					)}</span></div>${sep}`;
				})
				.join("");

			$wrapper.prepend(`<div class="namaq-status-stepper">${html}</div>`);
		} catch (e) {
			// Never interrupt form rendering
		}
	};

	const stripReportItemTitles = () => {
		try {
			const route = frappe.get_route ? frappe.get_route() : [];
			if (route[0] !== "query-report") return;
			const cols = frappe.query_report?.columns || [];
			if (!cols.some((c) => c.fieldname === "item_name")) return;

			document.querySelectorAll('.report-wrapper .dt-scrollable a[data-doctype="Item"]').forEach((a) => {
				const code = a.getAttribute("data-name");
				if (code && a.textContent && a.textContent.startsWith(`${code}:`)) {
					a.textContent = code;
				}
			});
		} catch (e) {
			// Never interrupt report rendering
		}
	};

	const REPORT_UI_OVERRIDES = {
		"Stock Balance": {
			hiddenFilters: [
				"warehouse_type",
				"valuation_field_type",
				"include_uom",
				"show_alt_uom_balance",
				"show_variant_attributes",
				"show_stock_ageing_data",
				"ignore_closing_balance",
				"show_dimension_wise_stock",
			],
			hiddenColumns: new Set(["stock_uom", "reserved_stock", "company"]),
		},
		"Gross Profit": {
			hiddenFilters: ["cost_center", "project"],
			hiddenColumns: null,
		},
	};

	const GROSS_PROFIT_GROUP_BY = [
		"Item Code",
		"Invoice",
		"Item Group",
		"Brand",
		"Warehouse",
		"Customer",
		"Sales Person",
		"Monthly",
	];

	const applyGrossProfitDefaults = (report) => {
		const gpSettings = frappe.query_reports?.["Gross Profit"];
		if (Array.isArray(gpSettings?.filters)) {
			const groupByDf = gpSettings.filters.find((f) => f.fieldname === "group_by");
			if (groupByDf) {
				groupByDf.options = GROSS_PROFIT_GROUP_BY.join("\n");
				groupByDf.default = "Item Code";
			}
		}

		const groupByFilter = report.get_filter && report.get_filter("group_by");
		if (!groupByFilter) return;

		if (!groupByFilter._namaqOptionsApplied) {
			groupByFilter.df.options = GROSS_PROFIT_GROUP_BY.join("\n");
			if (typeof groupByFilter.set_options === "function") {
				const currentVal = groupByFilter.get_value();
				groupByFilter.set_options();
				if (currentVal && GROSS_PROFIT_GROUP_BY.includes(currentVal) && groupByFilter.$input) {
					groupByFilter.$input.val(currentVal);
				}
			}
			groupByFilter._namaqOptionsApplied = true;
		}

		if (!report._namaqGrossProfitInit) {
			report._namaqGrossProfitInit = true;
			const urlHasGroupBy = /[?&]group_by=/.test(window.location.search);
			if (!urlHasGroupBy && groupByFilter.get_value() === "Invoice") {
				groupByFilter.set_value("Item Code");
			}
		}
	};

	const sortStockBalanceByItem = (report) => {
		if (!report || !Array.isArray(report.data) || report.data.length < 2) return;
		if (report._namaqLastSortedData === report.data) return;

		const hasTrailingTotal = Boolean(
			report.raw_data?.add_total_row && !report.report_settings?.tree
		);
		const dataLen = hasTrailingTotal ? report.data.length - 1 : report.data.length;
		if (dataLen < 2) return;

		const items = report.data.slice(0, dataLen);
		items.sort((a, b) => {
			const itemCmp = String(a?.item_code || "").localeCompare(String(b?.item_code || ""));
			if (itemCmp !== 0) return itemCmp;
			return String(a?.warehouse || "").localeCompare(String(b?.warehouse || ""));
		});

		for (let i = 0; i < dataLen; i++) {
			report.data[i] = items[i];
		}
		report._namaqLastSortedData = report.data;

		if (typeof report.render_datatable === "function") {
			report.render_datatable();
		}
	};

	const customizeReportView = () => {
		try {
			const route = frappe.get_route ? frappe.get_route() : [];
			if (route[0] !== "query-report") return;

			const reportName = route[1];
			const config = REPORT_UI_OVERRIDES[reportName];
			if (!config) return;

			const $page = $(".page-container:visible").last();
			const $pageForm = $page.find(".page-body .page-form, .report-wrapper .page-form").first();
			if ($pageForm.length && config.hiddenFilters?.length) {
				config.hiddenFilters.forEach((fieldname) => {
					$pageForm.find(`[data-fieldname="${fieldname}"]`).addClass("namaq-hidden-filter");
				});
			}

			const report = frappe.query_report;
			if (!report || report.report_name !== reportName) return;

			if (reportName === "Gross Profit") {
				applyGrossProfitDefaults(report);
			} else if (reportName === "Stock Balance") {
				sortStockBalanceByItem(report);
			}

			const hiddenCols = config.hiddenColumns;
			if (!hiddenCols) return;

			if (typeof report.prepare_columns === "function" && !report._namaqColumnsPatched) {
				const origPrepare = report.prepare_columns.bind(report);
				report.prepare_columns = (cols) => {
					const prepared = origPrepare(cols);
					if (report.report_name === reportName && Array.isArray(prepared)) {
						prepared.forEach((col) => {
							if (hiddenCols.has(col.fieldname || col.id)) {
								col.hidden = 1;
							}
						});
					}
					return prepared;
				};
				report._namaqColumnsPatched = true;
			}

			if (Array.isArray(report.columns) && report.columns.length) {
				let changed = false;
				report.columns.forEach((col) => {
					if (hiddenCols.has(col.fieldname || col.id) && !col.hidden) {
						col.hidden = 1;
						changed = true;
					}
				});
				if (changed && typeof report.render_datatable === "function") {
					report.render_datatable();
				}
			}
		} catch (e) {
			// Never interrupt report rendering
		}
	};

	const getVisibleReportRows = (report, excludeTrailingTotal) => {
		const len = excludeTrailingTotal
			? Math.max(0, report.data.length - 1)
			: report.data.length;
		const visibleIndices = report.datatable?.bodyRenderer?.visibleRowIndices;
		const rows = [];

		if (Array.isArray(visibleIndices)) {
			visibleIndices.forEach((idx) => {
				if (idx >= 0 && idx < len && report.data[idx]) {
					rows.push(report.data[idx]);
				}
			});
		} else {
			for (let i = 0; i < len; i++) {
				if (report.data[i]) rows.push(report.data[i]);
			}
		}
		return rows;
	};

	const renderKpiCardBar = ($reportWrapper, cards) => {
		let $bar = $reportWrapper.find(".namaq-report-kpi-row");
		if (!$bar.length) {
			$bar = $(`<div class="namaq-report-kpi-row"></div>`);
			$reportWrapper.prepend($bar);
		}
		$bar.html(
			cards
				.map(
					(c) => `
				<div class="namaq-report-kpi-card">
					<span class="namaq-report-kpi-label">${c.label}</span>
					<span class="namaq-report-kpi-value">${c.value}</span>
				</div>`
				)
				.join("")
		);
	};

	const getStockBalanceCards = (report) => {
		const hasTrailingTotal = Boolean(
			report.raw_data?.add_total_row && !report.report_settings?.tree
		);
		let totalQty = 0;
		let totalVal = 0;
		let totalOutQty = 0;
		let totalOutVal = 0;

		getVisibleReportRows(report, hasTrailingTotal).forEach((src) => {
			if (src.is_total_row) return;
			totalQty += flt(src.bal_qty);
			totalVal += flt(src.bal_val);
			totalOutQty += flt(src.out_qty);
			totalOutVal += flt(src.out_val);
		});

		const currency =
			(report.get_filter_value && report.get_filter_value("currency")) ||
			frappe.defaults.get_default("currency");

		return [
			{ label: __("Total Balance Qty"), value: format_number(totalQty, null, 2) },
			{ label: __("Total Balance Value"), value: format_currency(totalVal, currency) },
			{ label: __("Total Out Qty"), value: format_number(totalOutQty, null, 2) },
			{ label: __("Total Out Value"), value: format_currency(totalOutVal, currency) },
		];
	};

	const getGrossProfitCards = (report, $reportWrapper) => {
		const firstColField = report.columns?.[0]?.fieldname || report.columns?.[0]?.id;
		const isTotalRow = (row) =>
			Boolean(
				row &&
					(row.is_total_row ||
						row.sales_invoice === "Total" ||
						(firstColField && row[firstColField] === "Total"))
			);

		const lastRow = report.data[report.data.length - 1];
		const hasTrailingTotal = isTotalRow(lastRow);
		const hasInlineFilter = $reportWrapper
			.find(".dt-filter.dt-input")
			.toArray()
			.some((el) => el.value && el.value.trim());

		let sellingAmount = 0;
		let buyingAmount = 0;
		let grossProfit = 0;
		let grossProfitPct = 0;
		let currency =
			lastRow?.currency ||
			(report.get_filter_value && report.get_filter_value("currency")) ||
			frappe.defaults.get_default("currency");

		if (!hasInlineFilter && hasTrailingTotal) {
			sellingAmount = flt(lastRow.selling_amount);
			buyingAmount = flt(lastRow.buying_amount);
			grossProfit = flt(lastRow.gross_profit);
			grossProfitPct = flt(lastRow["gross_profit_%"]);
		} else {
			const groupBy = report.get_filter_value && report.get_filter_value("group_by");
			const rows = getVisibleReportRows(report, hasTrailingTotal);
			const countedInvoices = new Set();

			rows.forEach((src) => {
				if (isTotalRow(src)) return;
				if (src.currency) currency = src.currency;
				// Avoid double-counting parent invoice rows (indent 0) and their child item rows (indent 1)
				if (groupBy === "Invoice" && src.indent === 0 && src.sales_invoice) {
					countedInvoices.add(src.sales_invoice);
				} else if (
					groupBy === "Invoice" &&
					src.indent > 0 &&
					src.parent_invoice &&
					countedInvoices.has(src.parent_invoice)
				) {
					return;
				}
				sellingAmount += flt(src.selling_amount);
				buyingAmount += flt(src.buying_amount);
				grossProfit += flt(src.gross_profit);
			});

			grossProfitPct = sellingAmount ? (grossProfit / Math.abs(sellingAmount)) * 100 : 0;
		}

		return [
			{ label: __("Total Selling Amount"), value: format_currency(sellingAmount, currency) },
			{ label: __("Total Buying Amount"), value: format_currency(buyingAmount, currency) },
			{ label: __("Total Gross Profit"), value: format_currency(grossProfit, currency) },
			{ label: __("Gross Profit %"), value: `${format_number(grossProfitPct, null, 2)}%` },
		];
	};

	let _minStockCache = { value: null, ts: 0 };

	const fetchMinStockQty = async () => {
		const now = Date.now();
		if (_minStockCache.value !== null && now - _minStockCache.ts < 10000) {
			return _minStockCache.value;
		}
		const r = await frappe.call({ method: "namaq_erp.low_stock.get_min_stock_qty" });
		const val = flt(r?.message || 0);
		_minStockCache = { value: val, ts: now };
		return val;
	};

	const highlightStockBalanceCells = (report, $reportWrapper, lowItemSet) => {
		const visibleCols = (report.columns || []).filter((c) => !c.hidden);
		const balOffset = visibleCols.findIndex((c) => (c.fieldname || c.id) === "bal_qty");
		if (balOffset < 0) return;

		const colIndex = balOffset + 1;
		$reportWrapper
			.find(`.dt-row-header .dt-cell--col-${colIndex}`)
			.addClass("namaq-bal-qty-header");

		$reportWrapper.find(".dt-scrollable .dt-row").each((_, rowEl) => {
			const rowIdx = parseInt(rowEl.getAttribute("data-row-index"), 10);
			const src = Number.isInteger(rowIdx) ? report.data[rowIdx] : null;
			const $cell = $(rowEl).find(`.dt-cell--col-${colIndex}`);
			if (!$cell.length) return;

			$cell.addClass("namaq-bal-qty-col");
			const isLow = Boolean(src && !src.is_total_row && lowItemSet.has(src.item_code));
			$cell.toggleClass("namaq-low-stock-cell", isLow);
		});
	};

	const renderLowStockBanner = async (report, $reportWrapper) => {
		try {
			const minQty = await fetchMinStockQty();
			let $banner = $reportWrapper.find(".namaq-low-stock-banner");
			if (minQty <= 0) {
				$banner.remove();
				highlightStockBalanceCells(report, $reportWrapper, new Set());
				return;
			}

			const hasTrailingTotal = Boolean(
				report.raw_data?.add_total_row && !report.report_settings?.tree
			);
			const dataLen = hasTrailingTotal
				? Math.max(0, report.data.length - 1)
				: report.data.length;

			const totalsByItem = {};
			for (let i = 0; i < dataLen; i++) {
				const src = report.data[i];
				if (!src || src.is_total_row || !src.item_code) continue;
				if (!totalsByItem[src.item_code]) {
					totalsByItem[src.item_code] = {
						item_code: src.item_code,
						item_name: src.item_name || src.item_code,
						qty: 0,
					};
				}
				totalsByItem[src.item_code].qty += flt(src.bal_qty);
			}

			const lowItems = Object.values(totalsByItem)
				.filter((item) => item.qty < minQty)
				.sort((a, b) => a.qty - b.qty);
			const lowItemSet = new Set(lowItems.map((item) => item.item_code));

			highlightStockBalanceCells(report, $reportWrapper, lowItemSet);

			if (!lowItems.length) {
				$banner.remove();
				return;
			}

			if (!$banner.length) {
				$banner = $(`<div class="namaq-low-stock-banner"></div>`);
				const $kpi = $reportWrapper.find(".namaq-report-kpi-row");
				if ($kpi.length) {
					$kpi.after($banner);
				} else {
					$reportWrapper.prepend($banner);
				}
			}

			const chips = lowItems
				.map((item) => {
					const code = frappe.utils.escape_html(item.item_code);
					const name = frappe.utils.escape_html(item.item_name);
					return `<button type="button" class="namaq-low-stock-chip" data-item="${code}" title="${name}">
						<strong>${code}</strong> (${format_number(item.qty, null, 2)})
					</button>`;
				})
				.join("");

			$banner.html(`
				<span class="namaq-low-stock-title">${__("Low Stock (below {0})", [format_number(minQty, null, 2)])}:</span>
				<div class="namaq-low-stock-chips">${chips}</div>
			`);

			$banner.off("click.namaq_low_stock").on("click.namaq_low_stock", ".namaq-low-stock-chip", function () {
				const code = $(this).attr("data-item") || "";
				const visibleCols = (report.columns || []).filter((c) => !c.hidden);
				const itemColOffset = visibleCols.findIndex((c) => (c.fieldname || c.id) === "item_code");
				const itemColIdx = itemColOffset >= 0 ? itemColOffset + 1 : 1;
				const filterEl = $reportWrapper
					.find(`.dt-row-filter .dt-filter.dt-input[data-col-index="${itemColIdx}"]`)
					.get(0);
				if (filterEl) {
					const nextVal = filterEl.value === code ? "" : code;
					filterEl.value = nextVal;
					// frappe-datatable binds 'keydown' on .dt-filter (columnmanager.js)
					filterEl.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
					filterEl.dispatchEvent(new Event("input", { bubbles: true }));
					setTimeout(renderReportCards, 360);
				}
			});
		} catch (e) {
			// Never interrupt report rendering
		}
	};

	const renderReportCards = () => {
		try {
			const route = frappe.get_route ? frappe.get_route() : [];
			if (route[0] !== "query-report") return;

			const reportName = route[1];
			if (reportName !== "Stock Balance" && reportName !== "Gross Profit") return;

			const report = frappe.query_report;
			if (!report || !Array.isArray(report.data)) return;

			const $page = $(".page-container:visible").last();
			const $reportWrapper = $page.find(".report-wrapper").first();
			if (!$reportWrapper.length) return;

			const cards =
				reportName === "Stock Balance"
					? getStockBalanceCards(report)
					: getGrossProfitCards(report, $reportWrapper);

			renderKpiCardBar($reportWrapper, cards);
			if (reportName === "Stock Balance") {
				renderLowStockBanner(report, $reportWrapper);
			}
		} catch (e) {
			// Never interrupt report rendering
		}
	};

	const setupReportFilters = () => {
		try {
			const route = frappe.get_route ? frappe.get_route() : [];
			if (route[0] !== "query-report") return;

			const $page = $(".page-container:visible").last();
			if (!$page.length) return;

			const $pageForm = $page.find(".page-body .page-form, .report-wrapper .page-form").first();
			if (!$pageForm.length) return;

			$pageForm.find('[data-fieldname="company"]').addClass("namaq-hide-company");

			if (!$pageForm.data("namaq-init")) {
				$pageForm.data("namaq-init", true).addClass("namaq-filters-collapsed");
			}

			const $actions = $page.find(".page-head .standard-actions").first();
			if ($actions.length && !$actions.find(".namaq-filter-toggle-btn").length) {
				const $btn = $(
					`<button type="button" class="btn btn-default btn-sm namaq-filter-toggle-btn" title="${__("Toggle Filters")}">
						<svg class="icon icon-sm" aria-hidden="true" style="margin-right:4px;vertical-align:-2px;"><use href="#icon-filter"></use></svg>
						<span>${__("Filters")}</span>
					</button>`
				);
				$btn.on("click", () => {
					const collapsed = $pageForm.toggleClass("namaq-filters-collapsed").hasClass("namaq-filters-collapsed");
					$btn.toggleClass("is-open", !collapsed);
					window.dispatchEvent(new Event("resize"));
				});
				$actions.prepend($btn);
			}
		} catch (e) {
			// Never interrupt report rendering
		}
	};

	const TRANSACTION_DOCTYPES = {
		Quotation: "Sales Taxes and Charges Template",
		"Sales Order": "Sales Taxes and Charges Template",
		"Delivery Note": "Sales Taxes and Charges Template",
		"Sales Invoice": "Sales Taxes and Charges Template",
		"Purchase Order": "Purchase Taxes and Charges Template",
		"Purchase Receipt": "Purchase Taxes and Charges Template",
		"Purchase Invoice": "Purchase Taxes and Charges Template",
	};

	const taxTemplateCache = {};
	const taxAccountsCache = {};

	const getTaxTemplates = async (templateDoctype, company) => {
		const key = `${templateDoctype}::${company || ""}`;
		if (taxTemplateCache[key]) return taxTemplateCache[key];
		const filters = company ? { company, disabled: 0 } : { disabled: 0 };
		const rows = await frappe.db.get_list(templateDoctype, {
			filters,
			fields: ["name"],
			limit: 50,
		});
		taxTemplateCache[key] = (rows || []).map((r) => r.name);
		return taxTemplateCache[key];
	};

	const getAvailableTaxAccounts = async (templateDoctype, templates) => {
		const key = `${templateDoctype}::${(templates || []).join(",")}`;
		if (taxAccountsCache[key]) return taxAccountsCache[key];

		const byAccount = new Map();
		await Promise.all(
			(templates || []).map(async (tplName) => {
				try {
					const doc = await frappe.db.get_doc(templateDoctype, tplName);
					(doc.taxes || []).forEach((row) => {
						if (row.account_head && !byAccount.has(row.account_head)) {
							byAccount.set(row.account_head, {
								account_head: row.account_head,
								charge_type: row.charge_type || "On Net Total",
								rate: flt(row.rate),
								description: row.description || row.account_head,
							});
						}
					});
				} catch (e) {
					// Skip unreadable template
				}
			})
		);

		taxAccountsCache[key] = Array.from(byAccount.values());
		return taxAccountsCache[key];
	};

	const recalculateFormTaxes = (frm) => {
		if (frm.cscript && typeof frm.cscript.calculate_taxes_and_totals === "function") {
			frm.cscript.calculate_taxes_and_totals();
		} else if (frm.script_manager) {
			frm.script_manager.trigger("calculate_taxes_and_totals");
		}
	};

	const renderInvoiceSummary = async (frm) => {
		try {
			const templateDoctype = TRANSACTION_DOCTYPES[frm.doctype];
			if (!templateDoctype || !frm.layout || !frm.layout.wrapper) return;

			const $wrapper = $(frm.layout.wrapper);
			const $itemsField = $wrapper.find('[data-fieldname="items"]').first();
			if (!$itemsField.length) return;

			const $itemsSection = $itemsField.closest(".form-section");
			const $templateSection = $wrapper.find('[data-fieldname="taxes_and_charges"]').first().closest(".form-section");
			const $taxesSection = $wrapper.find('[data-fieldname="taxes"]').first().closest(".form-section");
			const $totalsSection = $wrapper.find('[data-fieldname="grand_total"]').first().closest(".form-section");
			const $discountSection = $wrapper.find('[data-fieldname="discount_amount"]').first().closest(".form-section");

			[$templateSection, $taxesSection, $totalsSection, $discountSection].forEach(($sec) => {
				if ($sec.length && !$sec.is($itemsSection)) {
					$sec.addClass("namaq-hidden-section");
				}
			});

			const tplDf = frm.get_docfield("taxes_and_charges");
			const taxesDf = frm.get_docfield("taxes");
			const discPctDf = frm.get_docfield("additional_discount_percentage");
			const discAmtDf = frm.get_docfield("discount_amount");
			const grandTotalDf = frm.get_docfield("grand_total");

			const tplHidden = !tplDf || Boolean(tplDf.hidden);
			const tplReadOnly = Boolean(tplDf?.read_only);
			const taxesHidden = !taxesDf || Boolean(taxesDf.hidden);
			const taxesReadOnly = Boolean(taxesDf?.read_only);
			const discHidden =
				(discPctDf ? Boolean(discPctDf.hidden) : true) && (discAmtDf ? Boolean(discAmtDf.hidden) : true);
			const discReadOnly = Boolean(discPctDf?.read_only) && Boolean(discAmtDf?.read_only);
			const grandTotalHidden = grandTotalDf ? Boolean(grandTotalDf.hidden) : false;
			const subtotalHidden = grandTotalHidden || (tplHidden && taxesHidden && discHidden);

			// If all summary fields are hidden via Customize Form, skip rendering the card
			if (tplHidden && taxesHidden && subtotalHidden && discHidden && grandTotalHidden) {
				$itemsSection.find(".namaq-invoice-summary-wrap").remove();
				return;
			}

			const templates = tplHidden ? [] : await getTaxTemplates(templateDoctype, frm.doc.company);
			const currentTemplate = frm.doc.taxes_and_charges || "";
			if (!tplHidden && currentTemplate && !templates.includes(currentTemplate)) {
				templates.unshift(currentTemplate);
			}
			const taxAccounts =
				taxesHidden || taxesReadOnly
					? []
					: await getAvailableTaxAccounts(
							templateDoctype,
							templates.length ? templates : await getTaxTemplates(templateDoctype, frm.doc.company)
					  );

			const currency = frm.doc.currency || frappe.defaults.get_default("currency");
			const subtotal = flt(frm.doc.total || frm.doc.net_total || 0);
			const discPct = flt(frm.doc.additional_discount_percentage || 0);
			const discAmt = flt(frm.doc.discount_amount || 0);
			const grandTotal = flt(frm.doc.grand_total || subtotal);
			const taxes = frm.doc.taxes || [];
			const isDraft = frm.doc.docstatus === 0;
			const canEditTemplate = isDraft && !tplReadOnly;
			const canEditTaxes = isDraft && !taxesReadOnly;
			const canEditDisc = isDraft && !discReadOnly;

			const optionsHtml = [
				`<option value="">${__("No Tax")}</option>`,
				...templates.map(
					(t) =>
						`<option value="${frappe.utils.escape_html(t)}" ${
							t === currentTemplate ? "selected" : ""
						}>${frappe.utils.escape_html(t)}</option>`
				),
			].join("");

			const taxRowsHtml = taxes.length
				? taxes
						.map((row) => {
							const label = row.description || row.account_head || __("Tax");
							const rateStr = row.rate ? ` (${row.rate}%)` : "";
							const amt = format_currency(flt(row.tax_amount), currency);
							const removeBtn = canEditTaxes
								? `<button type="button" class="namaq-remove-tax-btn" data-tax-name="${frappe.utils.escape_html(
										row.name
								  )}" title="${__("Remove tax")}">&times;</button>`
								: "";
							return `<div class="namaq-summary-tax-line">
								<span class="namaq-summary-tax-name">${frappe.utils.escape_html(label)}${rateStr}</span>
								<span class="namaq-summary-tax-right">
									<span class="namaq-summary-val">${amt}</span>
									${removeBtn}
								</span>
							</div>`;
						})
						.join("")
				: `<div class="namaq-summary-tax-line is-empty"><span>${__("No taxes applied")}</span><span>${format_currency(0, currency)}</span></div>`;

			const usedHeads = new Set(taxes.map((r) => r.account_head));
			const availableToAdd = taxAccounts.filter((acc) => !usedHeads.has(acc.account_head));
			const addTaxHtml =
				canEditTaxes && availableToAdd.length
					? `<div class="namaq-add-tax-row">
						<select class="form-control namaq-add-tax-select">
							<option value="">+ ${__("Add tax...")}</option>
							${availableToAdd
								.map((acc) => {
									const rateLabel = acc.rate ? ` (${acc.rate}%)` : "";
									return `<option value="${frappe.utils.escape_html(acc.account_head)}" data-charge-type="${frappe.utils.escape_html(
										acc.charge_type
									)}" data-rate="${flt(acc.rate)}" data-label="${frappe.utils.escape_html(
										acc.description
									)}">${frappe.utils.escape_html(acc.description)}${rateLabel}</option>`;
								})
								.join("")}
						</select>
					</div>`
					: "";

			const subtotalRowHtml = subtotalHidden
				? ""
				: `<div class="namaq-summary-row">
						<span class="namaq-summary-label">${__("Subtotal")}</span>
						<span class="namaq-summary-val">${format_currency(subtotal, currency)}</span>
					</div>`;

			const discountRowHtml = discHidden
				? ""
				: `<div class="namaq-summary-row namaq-summary-discount-row">
						<span class="namaq-summary-label">${__("Discount")}</span>
						<div class="namaq-discount-inputs">
							<div class="namaq-disc-input-wrap">
								<input type="number" step="any" min="0" max="100" class="form-control namaq-disc-pct" value="${
									discPct || ""
								}" placeholder="0" ${canEditDisc ? "" : "disabled"} />
								<span class="namaq-disc-unit">%</span>
							</div>
							<div class="namaq-disc-input-wrap">
								<input type="number" step="any" min="0" class="form-control namaq-disc-amt" value="${
									discAmt || ""
								}" placeholder="0.00" ${canEditDisc ? "" : "disabled"} />
							</div>
						</div>
					</div>`;

			const templateRowHtml = tplHidden
				? ""
				: `<div class="namaq-summary-row namaq-summary-tax-control">
						<span class="namaq-summary-label">${__(tplDf.label || "Tax Template")}</span>
						<div class="namaq-summary-tax-select-wrap">
							<select class="form-control namaq-summary-tax-select" ${canEditTemplate ? "" : "disabled"}>
								${optionsHtml}
							</select>
						</div>
					</div>`;

			const breakdownHtml = taxesHidden
				? ""
				: `<div class="namaq-summary-breakdown">
						${taxRowsHtml}
						${addTaxHtml}
					</div>`;

			const grandTotalRowHtml = grandTotalHidden
				? ""
				: `<div class="namaq-summary-row namaq-summary-total">
						<span>${__(grandTotalDf?.label || "Grand Total")}</span>
						<span class="namaq-summary-val">${format_currency(grandTotal, currency)}</span>
					</div>`;

			const summaryHtml = `
				<div class="namaq-invoice-summary-wrap">
					<span></span>
					<div class="namaq-invoice-summary">
						${subtotalRowHtml}
						${discountRowHtml}
						${templateRowHtml}
						${breakdownHtml}
						${grandTotalRowHtml}
					</div>
				</div>
			`;

			$itemsSection.find(".namaq-invoice-summary-wrap").remove();
			$itemsSection.find(".section-body").first().append(summaryHtml);

			$itemsSection.find(".namaq-summary-tax-select").on("change", async function () {
				const val = $(this).val();
				if (!val) {
					await frm.set_value("taxes_and_charges", "");
					frm.clear_table("taxes");
					frm.refresh_field("taxes");
					recalculateFormTaxes(frm);
				} else {
					await frm.set_value("taxes_and_charges", val);
				}
				setTimeout(() => renderInvoiceSummary(frm), 180);
			});

			$itemsSection.find(".namaq-remove-tax-btn").on("click", function () {
				const rowName = $(this).attr("data-tax-name");
				if (!rowName || !Array.isArray(frm.doc.taxes)) return;
				frm.doc.taxes = frm.doc.taxes.filter((r) => r.name !== rowName);
				frm.doc.taxes.forEach((r, idx) => {
					r.idx = idx + 1;
				});
				frm.refresh_field("taxes");
				frm.dirty();
				recalculateFormTaxes(frm);
				setTimeout(() => renderInvoiceSummary(frm), 120);
			});

			$itemsSection.find(".namaq-add-tax-select").on("change", function () {
				const $opt = $(this).find("option:selected");
				const accountHead = $(this).val();
				if (!accountHead) return;
				const rate = flt($opt.attr("data-rate"));
				const label = $opt.attr("data-label") || accountHead;
				const chargeType = $opt.attr("data-charge-type") || "On Net Total";
				frm.add_child("taxes", {
					charge_type: chargeType,
					account_head: accountHead,
					description: label,
					rate: rate,
				});
				frm.refresh_field("taxes");
				frm.dirty();
				recalculateFormTaxes(frm);
				setTimeout(() => renderInvoiceSummary(frm), 120);
			});

			$itemsSection.find(".namaq-disc-pct").on("change", async function () {
				const pct = flt($(this).val());
				await frm.set_value("additional_discount_percentage", pct);
				setTimeout(() => renderInvoiceSummary(frm), 180);
			});

			$itemsSection.find(".namaq-disc-amt").on("change", async function () {
				const amt = flt($(this).val());
				await frm.set_value("additional_discount_percentage", 0);
				await frm.set_value("discount_amount", amt);
				setTimeout(() => renderInvoiceSummary(frm), 180);
			});
		} catch (e) {
			// Never interrupt transaction form rendering
		}
	};

	const addDirectPdfButton = (frm) => {
		try {
			if (!TRANSACTION_DOCTYPES[frm.doctype] || frm.is_new() || frm.doc.docstatus === 2) return;
			frm.page.remove_inner_button(__("PDF"));
			const $btn = frm.page.add_inner_button(__("PDF"), () => {
				const format = frm.meta?.default_print_format || "Standard";
				const url = frappe.urllib.get_full_url(
					`/api/method/frappe.utils.print_format_generator.download_pdf?doctype=${encodeURIComponent(
						frm.doctype
					)}&name=${encodeURIComponent(frm.docname)}&format=${encodeURIComponent(
						format
					)}&no_letterhead=0`
				);
				window.open(url, "_blank");
			});
			$btn.prepend(
				`<svg class="icon icon-sm" aria-hidden="true" style="margin-right:4px;vertical-align:-2px;"><use href="#icon-printer"></use></svg>`
			);
			// Hide the old print icon in the right sidebar on pages that have the direct PDF button
			$(frm.page.wrapper).find(".form-sidebar .form-print").hide();
		} catch (e) {
			// Never interrupt form rendering
		}
	};

	const hookTaxCalculation = (frm) => {
		if (!frm.cscript || frm.cscript._namaqHooked) return;
		const origCalc = frm.cscript.calculate_taxes_and_totals;
		if (typeof origCalc === "function") {
			frm.cscript._namaqHooked = true;
			frm.cscript.calculate_taxes_and_totals = function (...args) {
				const res = origCalc.apply(this, args);
				scheduleSummaryRender(frm);
				return res;
			};
		}
	};

	const launchDirectItemImageUpload = (uploader) => {
		const $modal = uploader?.dialog?.$wrapper;
		if (!$modal || !$modal.length) return;

		$modal.addClass("namaq-silent-upload-modal");

		const fileInput = $modal.find('input[type="file"]').get(0);
		if (!fileInput) {
			$modal.removeClass("namaq-silent-upload-modal");
			return;
		}

		let handled = false;
		const cleanup = () => {
			if (handled) return;
			handled = true;
			uploader.dialog?.hide?.();
		};

		$(fileInput).one("change", () => {
			if (!fileInput.files || !fileInput.files.length) {
				cleanup();
				return;
			}
			handled = true;
			// Wait a tick for FileUploader.vue add_files() to register the file, then upload immediately
			setTimeout(() => {
				try {
					uploader.upload_files();
				} catch (e) {
					$modal.removeClass("namaq-silent-upload-modal");
				}
			}, 80);
		});

		$(fileInput).one("cancel", cleanup);

		$(window).one("focus", () => {
			setTimeout(() => {
				if (!handled && (!fileInput.files || !fileInput.files.length)) {
					cleanup();
				}
			}, 300);
		});

		fileInput.click();
	};

	const patchItemDirectImageUpload = () => {
		const proto = frappe.ui?.form?.ControlAttachImage?.prototype;
		if (!proto || proto._namaqDirectUploadPatched) return;

		const origAttachClick = proto.on_attach_click;
		proto.on_attach_click = function () {
			const res = origAttachClick.apply(this, arguments);
			if (this.doctype === "Item" && this.df?.fieldname === "image" && this.file_uploader) {
				launchDirectItemImageUpload(this.file_uploader);
			}
			return res;
		};
		proto._namaqDirectUploadPatched = true;
	};

	const itemImageCache = {};

	const fetchMissingGridItemImages = (frm, itemCodes) => {
		const missing = [...new Set(itemCodes)].filter(
			(code) => code && !(code in itemImageCache)
		);
		if (!missing.length) return;

		missing.forEach((code) => {
			itemImageCache[code] = null;
		});

		frappe.db
			.get_list("Item", {
				filters: { name: ["in", missing] },
				fields: ["name", "image"],
				limit: missing.length,
			})
			.then((rows) => {
				let updated = false;
				(rows || []).forEach((r) => {
					itemImageCache[r.name] = r.image || "";
				});
				missing.forEach((code) => {
					if (itemImageCache[code] === null) itemImageCache[code] = "";
				});
				(frm?.fields_dict?.items?.grid?.grid_rows || []).forEach((gridRow) => {
					const code = gridRow.doc?.item_code;
					if (code && !gridRow.doc?.image && itemImageCache[code]) {
						gridRow.doc.image = itemImageCache[code];
						updated = true;
					}
				});
				if (updated) renderGridItemThumbnails(frm);
			})
			.catch(() => {});
	};

	const renderGridItemThumbnails = (frm) => {
		try {
			const gridRows = frm?.fields_dict?.items?.grid?.grid_rows;
			if (!Array.isArray(gridRows)) return;

			const codesMissingImage = [];

			gridRows.forEach((gridRow) => {
				const $cell = $(gridRow.row).find('[data-fieldname="item_code"]').first();
				if (!$cell.length) return;

				const code = gridRow.doc?.item_code;
				let imgUrl = gridRow.doc?.image;
				if (!imgUrl && code && itemImageCache[code]) {
					imgUrl = itemImageCache[code];
					gridRow.doc.image = imgUrl;
				}
				if (!imgUrl) {
					if (code && !(code in itemImageCache)) {
						codesMissingImage.push(code);
					}
					$cell.removeClass("namaq-has-item-thumb").children(".namaq-grid-item-thumb").remove();
					return;
				}

				const safeSrc = frappe.utils.escape_html(imgUrl);
				const safeAlt = frappe.utils.escape_html(
					gridRow.doc?.item_name || gridRow.doc?.item_code || ""
				);
				const titleText = gridRow.doc?.item_code
					? `${gridRow.doc.item_code}${gridRow.doc.item_name ? ` — ${gridRow.doc.item_name}` : ""}`
					: safeAlt;

				let $thumb = $cell.children(".namaq-grid-item-thumb");
				if (!$thumb.length) {
					$thumb = $(
						`<img class="namaq-grid-item-thumb" src="${safeSrc}" alt="${safeAlt}" title="${__("Click to preview")}" onerror="this.style.display='none'" />`
					);
					$thumb.on("click", (e) => {
						e.preventDefault();
						e.stopPropagation();
						const currentSrc = $thumb.attr("src");
						if (!currentSrc) return;
						const d = new frappe.ui.Dialog({
							title: frappe.utils.escape_html($thumb.data("preview-title") || ""),
							size: "large",
						});
						d.$body.html(
							`<div class="namaq-thumb-preview-wrap">
								<img class="namaq-thumb-preview-img" src="${frappe.utils.escape_html(currentSrc)}" alt="" />
							</div>`
						);
						d.show();
					});
					$cell.addClass("namaq-has-item-thumb").prepend($thumb);
				} else if ($thumb.attr("src") !== imgUrl) {
					$thumb.attr({ src: imgUrl, alt: safeAlt }).show();
				}
				$thumb.data("preview-title", titleText);
			});

			if (codesMissingImage.length) {
				fetchMissingGridItemImages(frm, codesMissingImage);
			}
		} catch (e) {
			// Never interrupt grid rendering
		}
	};

	const companyDefaultWarehouseCache = {};

	const prefillDefaultSourceWarehouse = async (frm) => {
		try {
			if (
				!frm.is_new() ||
				frm._namaqWarehousePrefilled ||
				!frm.fields_dict?.set_warehouse ||
				frm.doc.set_warehouse ||
				!frm.doc.company
			) {
				return;
			}

			const hasMappedItems = (frm.doc.items || []).some(
				(r) => r.item_code || r.sales_order || r.delivery_note || r.purchase_order || r.purchase_receipt
			);
			if (hasMappedItems) return;

			frm._namaqWarehousePrefilled = true;

			let defaultWh = frappe.defaults?.get_user_default?.("Warehouse");
			const userWhList = frappe.defaults?.get_user_defaults?.("Warehouse") || [];

			if (!defaultWh && userWhList.length === 1) {
				defaultWh = userWhList[0];
			}

			if (!defaultWh) {
				if (!(frm.doc.company in companyDefaultWarehouseCache)) {
					const res = await frappe.db.get_value("Company", frm.doc.company, "default_warehouse");
					companyDefaultWarehouseCache[frm.doc.company] = res?.message?.default_warehouse || "";
				}
				const companyWh = companyDefaultWarehouseCache[frm.doc.company];
				if (!userWhList.length || userWhList.includes(companyWh)) {
					defaultWh = companyWh;
				} else {
					defaultWh = userWhList[0];
				}
			}

			if (defaultWh && !frm.doc.set_warehouse) {
				frm.set_value("set_warehouse", defaultWh);
			}
		} catch (e) {
			// Never interrupt form loading
		}
	};

	const prefillSalesInvoicePayment = (frm, targetCdt, targetCdn) => {
		try {
			if (!frm || frm.doctype !== "Sales Invoice" || frm.doc.docstatus !== 0 || !frm.doc.is_pos) {
				return;
			}
			const grandTotal = flt(frm.doc.grand_total);
			if (grandTotal <= 0) return;

			const payments = frm.doc.payments || [];
			if (targetCdt && targetCdn) {
				const row = locals[targetCdt]?.[targetCdn];
				if (!row || flt(row.amount) !== 0) return;
				const otherTotal = payments.reduce(
					(sum, r) => (r.name === targetCdn ? sum : sum + flt(r.amount)),
					0
				);
				const remaining = Math.max(0, flt(grandTotal - otherTotal));
				if (remaining > 0) {
					row._namaqAutoFilled = true;
					row._namaqSettingAuto = true;
					frappe.model.set_value(targetCdt, targetCdn, "amount", remaining);
					row._namaqSettingAuto = false;
				}
				return;
			}

			if (payments.length === 1) {
				const row = payments[0];
				if (!row._namaqManualAmount && (flt(row.amount) === 0 || row._namaqAutoFilled)) {
					if (flt(row.amount) !== grandTotal) {
						row._namaqAutoFilled = true;
						row._namaqSettingAuto = true;
						frappe.model.set_value(row.doctype, row.name, "amount", grandTotal);
						row._namaqSettingAuto = false;
					}
				}
			}
		} catch (e) {
			// Never interrupt invoice payment calculation
		}
	};

	const redirectNonAdminFromDesktop = (attempt = 0) => {
		try {
			if (
				!frappe.session?.user ||
				frappe.session.user === "Administrator" ||
				frappe.user?.has_role?.("System Manager")
			) {
				return;
			}
			const path = (window.location.pathname || "").replace(/\/+$/, "");
			if (path !== "/desk" && path !== "/app") return;

			const sidebar = frappe.app?.sidebar;
			if (!sidebar || typeof sidebar.app_landing_route !== "function") {
				if (attempt < 15) {
					setTimeout(() => redirectNonAdminFromDesktop(attempt + 1), 100);
				}
				return;
			}

			const erpApp =
				(frappe.boot?.app_data || []).find((a) => a.app_name === "erpnext") ||
				frappe.boot?.app_data?.[0];
			const target = sidebar.app_landing_route(erpApp);
			const cleanTarget = (target || "").replace(/\/+$/, "");
			if (!cleanTarget || cleanTarget === "/desk" || cleanTarget === "/app") return;

			frappe.set_route(target);
		} catch (e) {
			// Never interrupt desk navigation
		}
	};

	const scheduleSummaryRender = (frm) => {
		clearTimeout(frm._namaqSummaryTimer);
		frm._namaqSummaryTimer = setTimeout(() => {
			renderInvoiceSummary(frm);
			renderGridItemThumbnails(frm);
			prefillSalesInvoicePayment(frm);
		}, 80);
	};

	$(function () {
		applyNamaqPolish();
		patchItemDirectImageUpload();
		redirectNonAdminFromDesktop();
		setTimeout(setupTopNavbar, 150);
		$(document).on("shown.bs.dropdown click", ".menu-btn-group, .custom-btn-group, .dropdown-help", () => {
			setTimeout(applyNamaqPolish, 20);
		});
		$(document).on("page-change", () => {
			redirectNonAdminFromDesktop();
			applyNamaqPolish();
			setupTopNavbar();
			setTimeout(() => {
				setupReportFilters();
				customizeReportView();
			}, 120);
			setTimeout(stripReportItemTitles, 200);
			setTimeout(renderReportCards, 220);
		});
		$(document).ajaxComplete((_evt, _xhr, settings) => {
			const route = frappe.get_route ? frappe.get_route() : [];
			if (route[0] === "query-report") {
				setTimeout(() => {
					setupReportFilters();
					customizeReportView();
				}, 80);
				setTimeout(stripReportItemTitles, 120);
				setTimeout(renderReportCards, 150);
			}
			if (
				window.cur_frm &&
				TRANSACTION_DOCTYPES[cur_frm.doctype] &&
				settings?.url &&
				/get_item_details|calculate_taxes_and_totals|get_taxes_and_charges/i.test(settings.url)
			) {
				scheduleSummaryRender(cur_frm);
			}
		});
		$(document).on("input", ".report-wrapper .dt-filter.dt-input", () => {
			setTimeout(renderReportCards, 120);
		});
		$(document).on("scroll", ".report-wrapper .dt-scrollable", () => {
			requestAnimationFrame(stripReportItemTitles);
		});

		Object.keys(STEPPER_FLOWS).forEach((doctype) => {
			frappe.ui.form.on(doctype, {
				refresh(frm) {
					renderStatusStepper(frm);
				},
			});
		});

		Object.keys(TRANSACTION_DOCTYPES).forEach((doctype) => {
			frappe.ui.form.on(doctype, {
				refresh(frm) {
					hookTaxCalculation(frm);
					scheduleSummaryRender(frm);
					addDirectPdfButton(frm);
					prefillDefaultSourceWarehouse(frm);
				},
				taxes_and_charges(frm) {
					scheduleSummaryRender(frm);
				},
				grand_total(frm) {
					scheduleSummaryRender(frm);
				},
				net_total(frm) {
					scheduleSummaryRender(frm);
				},
				total(frm) {
					scheduleSummaryRender(frm);
				},
				discount_amount(frm) {
					scheduleSummaryRender(frm);
				},
				additional_discount_percentage(frm) {
					scheduleSummaryRender(frm);
				},
			});

			const itemChildDoctype = `${doctype} Item`;
			frappe.ui.form.on(itemChildDoctype, {
				item_code(frm) {
					scheduleSummaryRender(frm);
				},
				qty(frm) {
					scheduleSummaryRender(frm);
				},
				rate(frm) {
					scheduleSummaryRender(frm);
				},
				amount(frm) {
					scheduleSummaryRender(frm);
				},
				items_remove(frm) {
					scheduleSummaryRender(frm);
				},
			});
		});
		const syncPurchaseInvoicePaidAmount = (frm) => {
			if (frm.doc.docstatus !== 0 || !cint(frm.doc.is_paid)) {
				frm._namaqLastAutoPaidAmount = 0;
				return;
			}
			const target = flt(
				frm.doc.disable_rounded_total
					? frm.doc.grand_total
					: frm.doc.rounded_total || frm.doc.grand_total
			);
			const current = flt(frm.doc.paid_amount);
			if (target > 0 && (current === 0 || current === flt(frm._namaqLastAutoPaidAmount))) {
				frm._namaqLastAutoPaidAmount = target;
				if (current !== target) {
					frm.set_value("paid_amount", target);
				}
			}
		};

		frappe.ui.form.on("Item", {
			refresh(frm) {
				if (frm.fields_dict?.standard_rate) {
					frm.set_df_property("standard_rate", "depends_on", "eval:doc.is_sales_item");
					frm.toggle_display("standard_rate", Boolean(frm.doc.is_sales_item));
				}
			},
		});

		frappe.ui.form.on("Purchase Invoice", {
			is_paid(frm) {
				setTimeout(() => syncPurchaseInvoicePaidAmount(frm), 50);
			},
			mode_of_payment(frm) {
				setTimeout(() => syncPurchaseInvoicePaidAmount(frm), 50);
			},
			grand_total(frm) {
				syncPurchaseInvoicePaidAmount(frm);
			},
		});

		frappe.ui.form.on("Stock Reconciliation", {
			refresh(frm) {
				if (frm.doc.purpose !== "Adjustment Entry") {
					frm.set_df_property("purpose", "options", [
						"",
						"Opening Stock",
						"Stock Reconciliation",
					]);
				}
			},
		});

		frappe.ui.form.on("Quotation", {
			refresh(frm) {
				setTimeout(() => {
					frm.remove_custom_button(__("Sales Order"), __("Create"));
					if (frm.doc.docstatus === 1 && !["Lost", "Ordered"].includes(frm.doc.status)) {
						frm.add_custom_button(
							__("Sales Invoice"),
							() => {
								frappe.model.open_mapped_doc({
									method: "erpnext.selling.doctype.quotation.quotation.make_sales_invoice",
									frm,
								});
							},
							__("Create")
						);
					}
				}, 50);
			},
		});

		frappe.ui.form.on("Sales Invoice", {
			is_pos(frm) {
				setTimeout(() => prefillSalesInvoicePayment(frm), 80);
			},
		});

		frappe.ui.form.on("Sales Invoice Payment", {
			payments_add(frm, cdt, cdn) {
				prefillSalesInvoicePayment(frm, cdt, cdn);
			},
			mode_of_payment(frm, cdt, cdn) {
				prefillSalesInvoicePayment(frm, cdt, cdn);
			},
			amount(frm, cdt, cdn) {
				const row = locals[cdt]?.[cdn];
				if (row && !row._namaqSettingAuto) {
					row._namaqManualAmount = true;
					row._namaqAutoFilled = false;
				}
			},
		});
	});
})();
