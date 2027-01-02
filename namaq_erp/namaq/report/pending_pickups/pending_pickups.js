frappe.query_reports["Pending Pickups"] = {
	filters: [
		{
			fieldname: "company",
			label: __("Company"),
			fieldtype: "Link",
			options: "Company",
			default: frappe.defaults.get_user_default("Company"),
			reqd: 1,
		},
		{
			fieldname: "from_date",
			label: __("From Date"),
			fieldtype: "Date",
			default: frappe.datetime.add_months(frappe.datetime.get_today(), -1),
		},
		{
			fieldname: "to_date",
			label: __("To Date"),
			fieldtype: "Date",
			default: frappe.datetime.get_today(),
		},
		{
			fieldname: "warehouse",
			label: __("Warehouses"),
			fieldtype: "MultiSelectList",
			options: "Warehouse",
			get_data: function (txt) {
				const company = frappe.query_report.get_filter_value("company");
				return erpnext.utils.get_link_options("Warehouse", txt, { company });
			},
		},
		{
			fieldname: "handover_status",
			label: __("Status"),
			fieldtype: "Select",
			options: "Pending Pickup\nHanded Over\nAll",
			default: "Pending Pickup",
		},
		{
			fieldname: "sales_invoice",
			label: __("Invoice #"),
			fieldtype: "Data",
		},
	],

	formatter: function (value, row, column, data, default_formatter) {
		value = default_formatter(value, row, column, data);

		if (column.fieldname === "items_summary" && data?.items_summary) {
			const inv = frappe.utils.escape_html(data.sales_invoice || "");
			const count = data.item_count || (data.items_detail ? data.items_detail.length : 1);
			const summary = frappe.utils.escape_html(data.items_summary);
			const badge = count === 1 ? __("1 item") : __("{0} items", [count]);
			return `<a href="#" class="namaq-view-items-link" data-invoice="${inv}" title="${summary}" style="color:#1d4ed8;font-weight:500;text-decoration:none;"><span style="font-weight:600;">${badge}</span> — ${summary}</a>`;
		}

		if (column.fieldname === "handover_status" && data) {
			const isDone = data.handover_status === "Handed Over";
			const bg = isDone ? "#ecfdf3" : "#fffaeb";
			const fg = isDone ? "#027a48" : "#b54708";
			const border = isDone ? "#abefc6" : "#fedf89";
			return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:600;background:${bg};color:${fg};border:1px solid ${border};">${frappe.utils.escape_html(data.handover_status)}</span>`;
		}

		if (column.fieldname === "action" && data) {
			if (data.handover_status === "Pending Pickup" && data.sales_invoice) {
				const inv = frappe.utils.escape_html(data.sales_invoice);
				return `<button type="button" class="btn btn-xs btn-primary namaq-mark-handover-btn" data-invoice="${inv}" style="padding:2px 10px;font-size:11.5px;border-radius:6px;">${__("Mark Handed Over")}</button>`;
			}
			return `<span style="color:#64748b;font-size:12px;">${__("Completed")}</span>`;
		}

		return value;
	},

	onload: function (report) {
		const markHandedOver = (invoice, onDone, onFail) => {
			frappe.confirm(
				__("Confirm handover of <b>{0}</b> to the customer?", [frappe.utils.escape_html(invoice)]),
				() => {
					frappe.call({
						method: "namaq_erp.namaq.report.pending_pickups.pending_pickups.mark_handed_over",
						args: { sales_invoice: invoice },
						callback: (r) => {
							if (!r.exc) {
								frappe.show_alert({
									message: __("{0} marked as Handed Over", [invoice]),
									indicator: "green",
								});
								onDone && onDone();
								report.refresh();
							} else {
								onFail && onFail();
							}
						},
						error: () => onFail && onFail(),
					});
				},
				() => {
					onFail && onFail();
				}
			);
		};

		$(document)
			.off("click.namaq_handover")
			.on("click.namaq_handover", ".namaq-mark-handover-btn", function (e) {
				e.preventDefault();
				e.stopPropagation();
				const $btn = $(this);
				const invoice = $btn.attr("data-invoice");
				if (!invoice) return;

				$btn.prop("disabled", true).text(__("Updating..."));
				markHandedOver(invoice, null, () => {
					$btn.prop("disabled", false).text(__("Mark Handed Over"));
				});
			});

		$(document)
			.off("click.namaq_view_items")
			.on("click.namaq_view_items", ".namaq-view-items-link", function (e) {
				e.preventDefault();
				e.stopPropagation();
				const invoice = $(this).attr("data-invoice");
				const rowData = (report.data || []).find((r) => r.sales_invoice === invoice);
				if (!rowData) return;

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
						markHandedOver(invoice, () => d.hide());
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
			});
	},
};
