"""Single DocType exposing only Max Discount and Minimum Stock Qty."""

import frappe
from frappe.model.document import Document
from frappe.utils import flt


class StoreRules(Document):
	"""Syncs Store Rules with Selling Settings and Stock Settings."""

	def onload(self):
		self.max_discount_allowed = flt(
			frappe.db.get_single_value("Selling Settings", "custom_max_discount_allowed")
		)
		self.min_stock_qty = flt(
			frappe.db.get_single_value("Stock Settings", "custom_min_stock_qty")
		)

	def on_update(self):
		frappe.db.set_single_value(
			"Selling Settings",
			"custom_max_discount_allowed",
			flt(self.max_discount_allowed),
		)
		frappe.db.set_single_value(
			"Stock Settings",
			"custom_min_stock_qty",
			flt(self.min_stock_qty),
		)
