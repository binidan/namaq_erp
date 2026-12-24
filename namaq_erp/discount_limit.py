import frappe
from frappe import _
from frappe.utils import flt


def validate_max_discount(doc, method=None):
	"""Enforce global Max Additional Discount Allowed (%) from Selling Settings."""
	max_pct = flt(frappe.db.get_single_value("Selling Settings", "custom_max_discount_allowed"))
	if max_pct <= 0:
		return

	pct = flt(doc.additional_discount_percentage)
	if pct > max_pct + 0.01:
		frappe.throw(
			_("Additional discount ({0}%) cannot exceed the maximum allowed limit of {1}%.").format(
				round(pct, 2), max_pct
			)
		)

	disc_amt = flt(doc.discount_amount)
	if disc_amt > 0:
		if doc.apply_discount_on == "Grand Total":
			base = flt(doc.grand_total) + disc_amt
		else:
			base = flt(doc.total)
		if base > 0:
			effective_pct = (disc_amt / base) * 100.0
			if effective_pct > max_pct + 0.01:
				frappe.throw(
					_("Additional discount ({0}%) cannot exceed the maximum allowed limit of {1}%.").format(
						round(effective_pct, 2), max_pct
					)
				)
