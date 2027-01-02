import frappe
from frappe import _
from frappe.custom.doctype.custom_field.custom_field import create_custom_fields
from frappe.utils import flt


def ensure_min_stock_field():
	"""Create global Minimum Stock Qty custom field on Stock Settings."""
	create_custom_fields(
		{
			"Stock Settings": [
				{
					"fieldname": "custom_min_stock_qty",
					"label": "Minimum Stock Qty",
					"fieldtype": "Float",
					"default": "0",
					"insert_after": "valuation_method",
					"description": (
						"Global minimum total stock quantity per item across all warehouses. "
						"Items below this total trigger a low-stock warning (0 disables warnings)."
					),
				}
			]
		},
		update=True,
	)


@frappe.whitelist()
def get_min_stock_qty():
	"""Return configured global minimum stock qty from Stock Settings."""
	return flt(frappe.db.get_single_value("Stock Settings", "custom_min_stock_qty"))


def _get_alert_recipients():
	users = frappe.get_all(
		"Has Role",
		filters={"role": ["in", ["Stock Manager", "System Manager"]], "parenttype": "User"},
		pluck="parent",
	)
	if not users:
		return []
	return frappe.get_all(
		"User",
		filters={"name": ["in", list(set(users))], "enabled": 1, "name": ["!=", "Guest"]},
		pluck="name",
	)


def check_low_stock_on_submit(doc, method=None):
	"""Warn and notify managers if any transacted item's total stock drops below Minimum Stock Qty."""
	if doc.doctype == "Sales Invoice" and not doc.get("update_stock"):
		return

	min_qty = get_min_stock_qty()
	if min_qty <= 0:
		return

	item_codes = sorted({row.item_code for row in (doc.get("items") or []) if row.get("item_code")})
	if not item_codes:
		return

	stock_items = set(
		frappe.get_all(
			"Item",
			filters={"name": ["in", item_codes], "is_stock_item": 1},
			pluck="name",
		)
	)
	if not stock_items:
		return

	bins = frappe.db.sql(
		"""
		SELECT item_code, SUM(actual_qty) AS total_qty
		FROM `tabBin`
		WHERE item_code IN %(items)s
		GROUP BY item_code
		""",
		{"items": list(stock_items)},
		as_dict=True,
	)
	qty_by_item = {row.item_code: flt(row.total_qty) for row in bins}

	low_items = []
	for code in sorted(stock_items):
		total_qty = qty_by_item.get(code, 0.0)
		if total_qty < min_qty:
			item_name = frappe.db.get_value("Item", code, "item_name") or code
			low_items.append((code, item_name, total_qty))

	if not low_items:
		return

	summary_lines = [
		f"<li><b>{frappe.utils.escape_html(code)}</b> ({frappe.utils.escape_html(name)}): "
		f"{total_qty:g} &lt; {min_qty:g}</li>"
		for code, name, total_qty in low_items
	]
	html_list = f"<ul style='margin:6px 0 0 18px;padding:0;'>{''.join(summary_lines)}</ul>"

	frappe.msgprint(
		_("Low Stock Warning (below minimum {0:g}):{1}").format(min_qty, html_list),
		title=_("Low Stock Alert"),
		indicator="orange",
	)

	recipients = _get_alert_recipients()
	subject = _("Low Stock Alert: {0} item(s) below minimum ({1:g})").format(len(low_items), min_qty)
	for user in recipients:
		frappe.get_doc(
			{
				"doctype": "Notification Log",
				"for_user": user,
				"type": "Alert",
				"document_type": doc.doctype,
				"document_name": doc.name,
				"subject": subject,
				"email_content": html_list,
			}
		).insert(ignore_permissions=True)
