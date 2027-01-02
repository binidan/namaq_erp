import frappe
from frappe import _
from frappe.permissions import get_allowed_docs_for_doctype, get_user_permissions

ALLOWED_ROLES = {"Stock User", "Stock Manager", "Sales User", "Sales Manager", "System Manager"}


def _get_handover_fieldname():
	meta = frappe.get_meta("Sales Invoice")
	for candidate in ("custom_handover_status", "handover_status"):
		if meta.has_field(candidate):
			return candidate
	return None


def _get_item_bin_fieldname():
	meta = frappe.get_meta("Item")
	for candidate in ("custom_bin_location", "bin_location"):
		if meta.has_field(candidate):
			return candidate
	return None


def _get_allowed_warehouses():
	warehouse_perms = get_user_permissions(frappe.session.user).get("Warehouse", [])
	if not warehouse_perms:
		return []
	return get_allowed_docs_for_doctype(warehouse_perms, "Sales Invoice") or []


def execute(filters=None):
	filters = frappe._dict(filters or {})
	handover_field = _get_handover_fieldname()
	bin_field = _get_item_bin_fieldname()

	columns = get_columns()
	data = get_data(filters, handover_field, bin_field)
	return columns, data


def get_columns():
	return [
		{"label": _("Invoice #"), "fieldname": "sales_invoice", "fieldtype": "Data", "width": 165},
		{"label": _("Date"), "fieldname": "posting_date", "fieldtype": "Date", "width": 105},
		{"label": _("Customer"), "fieldname": "customer_name", "fieldtype": "Data", "width": 170},
		{"label": _("Items (Qty)"), "fieldname": "items_summary", "fieldtype": "Data", "width": 340},
		{"label": _("Warehouse"), "fieldname": "warehouse", "fieldtype": "Data", "width": 180},
		{"label": _("Status"), "fieldname": "handover_status", "fieldtype": "Data", "width": 135},
		{"label": _("Action"), "fieldname": "action", "fieldtype": "Data", "width": 150},
	]


def _format_qty(qty):
	val = float(qty or 0)
	return str(int(val)) if val.is_integer() else f"{val:g}"


def get_data(filters, handover_field, bin_field):
	conditions = [
		"si.docstatus = 1",
		"si.update_stock = 1",
		"si.is_return = 0",
	]
	values = {}

	if filters.get("company"):
		conditions.append("si.company = %(company)s")
		values["company"] = filters.company

	if filters.get("from_date"):
		conditions.append("si.posting_date >= %(from_date)s")
		values["from_date"] = filters.from_date

	if filters.get("to_date"):
		conditions.append("si.posting_date <= %(to_date)s")
		values["to_date"] = filters.to_date

	if filters.get("sales_invoice"):
		conditions.append("si.name LIKE %(sales_invoice)s")
		values["sales_invoice"] = f"%{filters.sales_invoice.strip()}%"

	allowed_warehouses = _get_allowed_warehouses()
	if allowed_warehouses:
		conditions.append("sii.warehouse IN %(allowed_warehouses)s")
		values["allowed_warehouses"] = allowed_warehouses

	if filters.get("warehouse"):
		warehouses = filters.warehouse if isinstance(filters.warehouse, list) else [filters.warehouse]
		if warehouses:
			conditions.append("sii.warehouse IN %(warehouses)s")
			values["warehouses"] = warehouses

	handover_expr = f"COALESCE(NULLIF(si.`{handover_field}`, ''), 'Pending Pickup')" if handover_field else "'Pending Pickup'"
	selected_status = filters.get("handover_status") or "Pending Pickup"
	if handover_field and selected_status != "All":
		conditions.append(f"{handover_expr} = %(handover_status)s")
		values["handover_status"] = selected_status

	bin_select = f"item.`{bin_field}` AS bin_location," if bin_field else ""
	where_clause = " AND ".join(conditions)

	raw_rows = frappe.db.sql(
		f"""
		SELECT
			si.name AS sales_invoice,
			si.posting_date,
			COALESCE(NULLIF(si.customer_name, ''), si.customer) AS customer_name,
			sii.item_code,
			sii.item_name,
			{bin_select}
			sii.qty,
			COALESCE(NULLIF(sii.stock_uom, ''), sii.uom) AS stock_uom,
			sii.warehouse,
			{handover_expr} AS handover_status
		FROM `tabSales Invoice` si
		INNER JOIN `tabSales Invoice Item` sii ON sii.parent = si.name
		LEFT JOIN `tabItem` item ON item.name = sii.item_code
		WHERE {where_clause}
		ORDER BY si.posting_date DESC, si.creation DESC, sii.idx ASC
		""",
		values,
		as_dict=True,
	)

	grouped = {}
	for r in raw_rows:
		inv = r["sales_invoice"]
		if inv not in grouped:
			grouped[inv] = {
				"sales_invoice": inv,
				"posting_date": r["posting_date"],
				"customer_name": r["customer_name"],
				"handover_status": r["handover_status"],
				"action": inv if r["handover_status"] == "Pending Pickup" else "",
				"items_detail": [],
				"_items": [],
				"_warehouses": [],
			}

		qty_str = _format_qty(r["qty"])
		label = r["item_name"] or r["item_code"]
		item_part = f"{r['item_code']} ({label}) × {qty_str}"
		if r.get("bin_location"):
			item_part += f" [{r['bin_location']}]"
		grouped[inv]["_items"].append(item_part)
		grouped[inv]["items_detail"].append(
			{
				"item_code": r["item_code"],
				"item_name": r["item_name"] or "",
				"bin_location": r.get("bin_location") or "",
				"qty": qty_str,
				"stock_uom": r.get("stock_uom") or "",
				"warehouse": r.get("warehouse") or "",
			}
		)

		wh = r.get("warehouse")
		if wh and wh not in grouped[inv]["_warehouses"]:
			grouped[inv]["_warehouses"].append(wh)

	result = []
	for entry in grouped.values():
		entry["item_count"] = len(entry["items_detail"])
		entry["items_summary"] = ", ".join(entry.pop("_items"))
		entry["warehouse"] = ", ".join(entry.pop("_warehouses"))
		result.append(entry)

	return result


@frappe.whitelist()
def get_pickups_list(filters=None):
	if not (set(frappe.get_roles()) & ALLOWED_ROLES):
		frappe.throw(_("You are not permitted to view Pending Pickups."), frappe.PermissionError)

	parsed = frappe.parse_json(filters) if isinstance(filters, str) else (filters or {})
	parsed = frappe._dict(parsed)
	if not parsed.get("company"):
		parsed.company = frappe.defaults.get_user_default("Company")

	handover_field = _get_handover_fieldname()
	bin_field = _get_item_bin_fieldname()
	return get_data(parsed, handover_field, bin_field)


@frappe.whitelist()
def mark_handed_over(sales_invoice):
	if not (set(frappe.get_roles()) & ALLOWED_ROLES):
		frappe.throw(_("You are not permitted to mark pickups as handed over."), frappe.PermissionError)

	handover_field = _get_handover_fieldname()
	if not handover_field:
		frappe.throw(_("Handover Status field is not configured on Sales Invoice."))

	doc = frappe.db.get_value(
		"Sales Invoice",
		sales_invoice,
		["name", "docstatus", "update_stock", handover_field],
		as_dict=True,
	)
	if not doc or doc.docstatus != 1:
		frappe.throw(_("Sales Invoice {0} must be submitted.").format(sales_invoice))

	allowed_warehouses = _get_allowed_warehouses()
	if allowed_warehouses:
		has_wh = frappe.db.exists(
			"Sales Invoice Item",
			{"parent": sales_invoice, "warehouse": ["in", allowed_warehouses]},
		)
		if not has_wh:
			frappe.throw(_("You do not have permission for the warehouse on this invoice."), frappe.PermissionError)

	if doc.get(handover_field) == "Handed Over":
		return {"status": "already_handed_over"}

	frappe.db.set_value("Sales Invoice", sales_invoice, handover_field, "Handed Over")
	frappe.get_doc("Sales Invoice", sales_invoice).add_comment(
		"Info", _("Marked as Handed Over by {0}").format(frappe.session.user_fullname or frappe.session.user)
	)
	return {"status": "ok"}
