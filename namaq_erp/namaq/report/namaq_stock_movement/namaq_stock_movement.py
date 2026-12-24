import frappe
from frappe import _
from frappe.utils import flt


def execute(filters=None):
	filters = frappe._dict(filters or {})
	columns = get_columns()
	data = get_data(filters)
	return columns, data


def get_columns():
	return [
		{"label": _("Date"), "fieldname": "date", "fieldtype": "Datetime", "width": 150},
		{"label": _("Item"), "fieldname": "item_code", "fieldtype": "Link", "options": "Item", "width": 120},
		{"label": _("Item Name"), "fieldname": "item_name", "fieldtype": "Data", "width": 160},
		{"label": _("Stock UOM"), "fieldname": "stock_uom", "fieldtype": "Link", "options": "UOM", "width": 90},
		{"label": _("In Qty"), "fieldname": "in_qty", "fieldtype": "Float", "width": 95},
		{"label": _("Out Qty"), "fieldname": "out_qty", "fieldtype": "Float", "width": 95},
		{"label": _("Balance Qty"), "fieldname": "qty_after_transaction", "fieldtype": "Float", "width": 105},
		{"label": _("Warehouse"), "fieldname": "warehouse", "fieldtype": "Link", "options": "Warehouse", "width": 165},
		{"label": _("Item Group"), "fieldname": "item_group", "fieldtype": "Link", "options": "Item Group", "width": 120},
		{"label": _("Brand"), "fieldname": "brand", "fieldtype": "Link", "options": "Brand", "width": 100},
		{"label": _("Voucher Type"), "fieldname": "voucher_type", "fieldtype": "Data", "width": 120},
		{
			"label": _("Voucher #"),
			"fieldname": "voucher_no",
			"fieldtype": "Dynamic Link",
			"options": "voucher_type",
			"width": 165,
		},
	]


def get_data(filters):
	conditions = ["sle.is_cancelled = 0"]
	values = {}

	if filters.get("company"):
		conditions.append("sle.company = %(company)s")
		values["company"] = filters.company

	if filters.get("from_date"):
		conditions.append("sle.posting_date >= %(from_date)s")
		values["from_date"] = filters.from_date

	if filters.get("to_date"):
		conditions.append("sle.posting_date <= %(to_date)s")
		values["to_date"] = filters.to_date

	if filters.get("warehouse"):
		warehouses = _resolve_warehouses(filters.warehouse)
		if warehouses:
			conditions.append("sle.warehouse IN %(warehouses)s")
			values["warehouses"] = tuple(warehouses)

	if filters.get("item_code"):
		items = filters.item_code if isinstance(filters.item_code, (list, tuple)) else [filters.item_code]
		if items:
			conditions.append("sle.item_code IN %(items)s")
			values["items"] = tuple(items)

	if filters.get("item_group"):
		conditions.append("item.item_group = %(item_group)s")
		values["item_group"] = filters.item_group

	if filters.get("brand"):
		conditions.append("item.brand = %(brand)s")
		values["brand"] = filters.brand

	if filters.get("voucher_no"):
		conditions.append("sle.voucher_no = %(voucher_no)s")
		values["voucher_no"] = filters.voucher_no

	where_clause = " AND ".join(conditions)
	rows = frappe.db.sql(
		f"""
		SELECT
			sle.posting_datetime AS date,
			sle.item_code,
			item.item_name,
			sle.stock_uom,
			sle.actual_qty,
			sle.qty_after_transaction,
			sle.warehouse,
			item.item_group,
			item.brand,
			sle.voucher_type,
			sle.voucher_no
		FROM `tabStock Ledger Entry` sle
		INNER JOIN `tabItem` item ON item.name = sle.item_code
		WHERE {where_clause}
		ORDER BY sle.posting_datetime ASC, sle.creation ASC
		""",
		values,
		as_dict=True,
	)

	for row in rows:
		qty = flt(row.pop("actual_qty", 0))
		row["in_qty"] = qty if qty > 0 else 0.0
		row["out_qty"] = qty if qty < 0 else 0.0

	return rows


def _resolve_warehouses(warehouse_filter):
	names = warehouse_filter if isinstance(warehouse_filter, (list, tuple)) else [warehouse_filter]
	expanded = []
	for wh in names:
		if not wh:
			continue
		is_group = frappe.db.get_value("Warehouse", wh, "is_group")
		if is_group:
			lft, rgt = frappe.db.get_value("Warehouse", wh, ["lft", "rgt"])
			children = frappe.db.get_all(
				"Warehouse",
				filters={"lft": (">=", lft), "rgt": ("<=", rgt), "is_group": 0},
				pluck="name",
			)
			expanded.extend(children)
		else:
			expanded.append(wh)
	return list(dict.fromkeys(expanded))
