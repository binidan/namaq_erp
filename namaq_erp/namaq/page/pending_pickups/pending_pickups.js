frappe.pages["pending-pickups"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("Pending Pickups"),
		single_column: true,
	});

	const state = {
		rows: [],
		filters: {
			company: frappe.defaults.get_user_default("Company"),
			handover_status: "Pending Pickup",
			from_date: frappe.datetime.add_months(frappe.datetime.get_today(), -1),
			to_date: frappe.datetime.get_today(),
			sales_invoice: "",
			warehouse: "",
		},
	};

	const $container = $(`
		<div class="namaq-pickups-page" style="padding:16px 20px;">
			<div class="namaq-pickups-filters" style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin-bottom:14px;">
				<div style="flex:1 1 200px;min-width:180px;">
					<label style="display:block;font-size:11px;font-weight:600;color:#64748b;text-transform:uppercase;margin-bottom:4px;">${__("Search Invoice / Customer")}</label>
					<input type="text" class="form-control input-sm namaq-pk-search" placeholder="${__("Invoice # or Customer...")}" />
				</div>
				<div style="flex:0 1 170px;min-width:150px;">
					<label style="display:block;font-size:11px;font-weight:600;color:#64748b;text-transform:uppercase;margin-bottom:4px;">${__("Status")}</label>
					<select class="form-control input-sm namaq-pk-status">
						<option value="Pending Pickup" selected>${__("Pending Pickup")}</option>
						<option value="Handed Over">${__("Handed Over")}</option>
						<option value="All">${__("All")}</option>
					</select>
				</div>
				<div style="flex:0 1 150px;min-width:135px;">
					<label style="display:block;font-size:11px;font-weight:600;color:#64748b;text-transform:uppercase;margin-bottom:4px;">${__("From Date")}</label>
					<input type="date" class="form-control input-sm namaq-pk-from" value="${state.filters.from_date}" />
				</div>
				<div style="flex:0 1 150px;min-width:135px;">
					<label style="display:block;font-size:11px;font-weight:600;color:#64748b;text-transform:uppercase;margin-bottom:4px;">${__("To Date")}</label>
					<input type="date" class="form-control input-sm namaq-pk-to" value="${state.filters.to_date}" />
				</div>
			</div>
			<div class="namaq-pickups-table-wrap" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow-x:auto;"></div>
		</div>
	`).appendTo(page.body);

	const $tableWrap = $container.find(".namaq-pickups-table-wrap");

	const confirmAndMarkHandedOver = (rowData, onDone) => {
		const inv = rowData.sales_invoice;
		const customer = rowData.customer_name || "";
		frappe.confirm(
			__("Confirm handover of <b>{0}</b> ({1}) to the customer?", [
				frappe.utils.escape_html(inv),
				frappe.utils.escape_html(customer),
			]),
			() => {
				frappe.call({
					method: "namaq_erp.namaq.report.pending_pickups.pending_pickups.mark_handed_over",
					args: { sales_invoice: inv },
					freeze: true,
					freeze_message: __("Updating handover status..."),
					callback: (r) => {
						if (!r.exc) {
							frappe.show_alert({
								message: __("{0} marked as Handed Over", [inv]),
								indicator: "green",
							});
							onDone && onDone();
							loadPickups();
						}
					},
				});
			}
		);
	};

	const openItemsDialog = (rowData) => {
		const items = rowData.items_detail || [];
		const hasBin = items.some((i) => i.bin_location);
		const rowsHtml = items
			.map(
				(item, idx) => `
				<tr>
					<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;">${idx + 1}</td>
					<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:600;">${frappe.utils.escape_html(item.item_code)}</td>
					<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${frappe.utils.escape_html(item.item_name)}</td>
					${hasBin ? `<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${frappe.utils.escape_html(item.bin_location || "-")}</td>` : ""}
					<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600;">${frappe.utils.escape_html(item.qty)}</td>
					<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${frappe.utils.escape_html(item.stock_uom)}</td>
					<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${frappe.utils.escape_html(item.warehouse)}</td>
				</tr>`
			)
			.join("");

		const dialogOpts = {
			title: `${frappe.utils.escape_html(rowData.sales_invoice)} — ${frappe.utils.escape_html(rowData.customer_name || "")}`,
			size: "large",
		};
		if (rowData.handover_status === "Pending Pickup") {
			dialogOpts.primary_action_label = __("Mark Handed Over");
			dialogOpts.primary_action = () => {
				confirmAndMarkHandedOver(rowData, () => d.hide());
			};
		}

		const d = new frappe.ui.Dialog(dialogOpts);
		d.$body.html(`
			<div style="margin-bottom:10px;font-size:12.5px;color:#475569;">
				<strong>${__("Date")}:</strong> ${frappe.datetime.str_to_user(rowData.posting_date)}
				&nbsp;&bull;&nbsp;
				<strong>${__("Status")}:</strong> ${frappe.utils.escape_html(rowData.handover_status)}
			</div>
			<div style="overflow-x:auto;border:1px solid #e2e8f0;border-radius:8px;">
				<table style="width:100%;border-collapse:collapse;font-size:13px;">
					<thead>
						<tr style="background:#f8fafc;color:#475569;text-align:left;font-size:11.5px;text-transform:uppercase;">
							<th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">#</th>
							<th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${__("Item Code")}</th>
							<th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${__("Item Name")}</th>
							${hasBin ? `<th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${__("Bin Location")}</th>` : ""}
							<th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${__("Qty")}</th>
							<th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${__("UOM")}</th>
							<th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${__("Warehouse")}</th>
						</tr>
					</thead>
					<tbody>${rowsHtml}</tbody>
				</table>
			</div>
		`);
		d.show();
	};

	const renderTable = () => {
		const query = ($container.find(".namaq-pk-search").val() || "").trim().toLowerCase();
		const visibleRows = query
			? state.rows.filter(
					(r) =>
						(r.sales_invoice || "").toLowerCase().includes(query) ||
						(r.customer_name || "").toLowerCase().includes(query) ||
						(r.items_summary || "").toLowerCase().includes(query)
			  )
			: state.rows;

		if (!visibleRows.length) {
			$tableWrap.html(
				`<div style="padding:36px 20px;text-align:center;color:#64748b;font-size:13.5px;">${__(
					"No matching pickups found."
				)}</div>`
			);
			return;
		}

		const rowsHtml = visibleRows
			.map((r) => {
				const isDone = r.handover_status === "Handed Over";
				const badgeStyle = isDone
					? "background:#ecfdf3;color:#027a48;border:1px solid #abefc6;"
					: "background:#fffaeb;color:#b54708;border:1px solid #fedf89;";
				const count = r.item_count || (r.items_detail ? r.items_detail.length : 1);
				const itemLabel = count === 1 ? __("1 item") : __("{0} items", [count]);
				const invEsc = frappe.utils.escape_html(r.sales_invoice);

				return `
					<tr>
						<td style="padding:11px 14px;border-bottom:1px solid #f1f5f9;font-weight:600;color:#0f172a;white-space:nowrap;">${invEsc}</td>
						<td style="padding:11px 14px;border-bottom:1px solid #f1f5f9;color:#475569;white-space:nowrap;">${frappe.datetime.str_to_user(r.posting_date)}</td>
						<td style="padding:11px 14px;border-bottom:1px solid #f1f5f9;color:#0f172a;">${frappe.utils.escape_html(r.customer_name || "")}</td>
						<td style="padding:11px 14px;border-bottom:1px solid #f1f5f9;max-width:360px;">
							<a href="#" class="namaq-pk-view-items" data-invoice="${invEsc}" style="color:#1d4ed8;text-decoration:none;display:inline-flex;align-items:center;gap:6px;">
								<span style="background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;border-radius:6px;padding:2px 8px;font-size:11.5px;font-weight:600;white-space:nowrap;">${itemLabel}</span>
								<span style="color:#475569;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:240px;">${frappe.utils.escape_html(r.items_summary || "")}</span>
							</a>
						</td>
						<td style="padding:11px 14px;border-bottom:1px solid #f1f5f9;color:#475569;">${frappe.utils.escape_html(r.warehouse || "")}</td>
						<td style="padding:11px 14px;border-bottom:1px solid #f1f5f9;white-space:nowrap;">
							<span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:600;${badgeStyle}">${frappe.utils.escape_html(r.handover_status)}</span>
						</td>
						<td style="padding:11px 14px;border-bottom:1px solid #f1f5f9;text-align:right;white-space:nowrap;">
							${
								!isDone
									? `<button type="button" class="btn btn-xs btn-primary namaq-pk-handover" data-invoice="${invEsc}" style="border-radius:6px;padding:4px 10px;font-size:12px;">${__("Mark Handed Over")}</button>`
									: `<span style="color:#94a3b8;font-size:12px;">${__("Completed")}</span>`
							}
						</td>
					</tr>
				`;
			})
			.join("");

		$tableWrap.html(`
			<table style="width:100%;border-collapse:collapse;font-size:13px;">
				<thead>
					<tr style="background:#f8fafc;color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:0.04em;text-align:left;">
						<th style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">${__("Invoice #")}</th>
						<th style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">${__("Date")}</th>
						<th style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">${__("Customer")}</th>
						<th style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">${__("Items")}</th>
						<th style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">${__("Warehouse")}</th>
						<th style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">${__("Status")}</th>
						<th style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;">${__("Action")}</th>
					</tr>
				</thead>
				<tbody>${rowsHtml}</tbody>
			</table>
		`);
	};

	const loadPickups = () => {
		state.filters.handover_status = $container.find(".namaq-pk-status").val();
		state.filters.from_date = $container.find(".namaq-pk-from").val();
		state.filters.to_date = $container.find(".namaq-pk-to").val();

		$tableWrap.html(
			`<div style="padding:30px;text-align:center;color:#64748b;">${__("Loading...")}</div>`
		);
		frappe.call({
			method: "namaq_erp.namaq.report.pending_pickups.pending_pickups.get_pickups_list",
			args: { filters: state.filters },
			callback: (r) => {
				state.rows = r.message || [];
				renderTable();
			},
		});
	};

	page.set_primary_action(__("Refresh"), () => loadPickups(), "refresh");

	$container.on("input", ".namaq-pk-search", renderTable);
	$container.on("change", ".namaq-pk-status, .namaq-pk-from, .namaq-pk-to", loadPickups);

	$tableWrap.on("click", ".namaq-pk-view-items", function (e) {
		e.preventDefault();
		const inv = $(this).attr("data-invoice");
		const rowData = state.rows.find((r) => r.sales_invoice === inv);
		if (rowData) openItemsDialog(rowData);
	});

	$tableWrap.on("click", ".namaq-pk-handover", function (e) {
		e.preventDefault();
		const inv = $(this).attr("data-invoice");
		const rowData = state.rows.find((r) => r.sales_invoice === inv);
		if (rowData) confirmAndMarkHandedOver(rowData);
	});

	loadPickups();
};
