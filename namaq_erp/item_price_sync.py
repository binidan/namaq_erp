"""Keep Item.standard_rate synced with the default Selling Item Price."""

import frappe
from frappe.utils import flt


def _get_default_selling_price_list():
	return frappe.db.get_single_value("Selling Settings", "selling_price_list") or "Standard Selling"


def _find_standard_selling_item_price(item_code, price_list, uom):
	return frappe.db.get_value(
		"Item Price",
		{
			"item_code": item_code,
			"price_list": price_list,
			"selling": 1,
			"uom": uom,
			"customer": ["in", ["", None]],
		},
		["name", "price_list_rate"],
		as_dict=True,
	)


def populate_item_standard_rate(doc, method=None):
	"""Show the current Standard Selling Item Price on Item load."""
	if doc.is_new() or not doc.is_sales_item:
		return

	price_list = _get_default_selling_price_list()
	existing = _find_standard_selling_item_price(doc.name, price_list, doc.stock_uom)
	if existing:
		doc.standard_rate = flt(existing.price_list_rate)


def sync_item_selling_price(doc, method=None):
	"""Update or create the Standard Selling Item Price when Item.standard_rate changes."""
	if doc.flags.in_insert or not doc.is_sales_item:
		return

	rate = flt(doc.standard_rate)
	if rate <= 0:
		return

	price_list = _get_default_selling_price_list()
	existing = _find_standard_selling_item_price(doc.name, price_list, doc.stock_uom)

	if existing:
		if flt(existing.price_list_rate) != rate:
			ip_doc = frappe.get_doc("Item Price", existing.name)
			ip_doc.price_list_rate = rate
			ip_doc.save(ignore_permissions=True)
	else:
		ip_doc = frappe.get_doc(
			{
				"doctype": "Item Price",
				"item_code": doc.name,
				"price_list": price_list,
				"uom": doc.stock_uom,
				"selling": 1,
				"price_list_rate": rate,
			}
		)
		ip_doc.insert(ignore_permissions=True)
