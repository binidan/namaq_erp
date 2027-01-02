"""Purchase Invoice hooks for Namaq ERP."""


def sync_expense_account_silently(doc, method=None):
	"""Pre-sync stock item expense accounts when Update Stock is enabled.

	Prevents ERPNext's informational 'Expense Head Changed' msgprint during
	validate() when items are added before Set Accepted Warehouse is chosen.
	"""
	if not doc.update_stock or not doc.company:
		return

	items = doc.get("items") or []
	if doc.set_warehouse:
		for item in items:
			if not item.warehouse:
				item.warehouse = doc.set_warehouse

	if items and all(item.item_code and item.warehouse for item in items):
		doc.set_expense_account(for_validate=False)
