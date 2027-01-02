import frappe
from frappe.custom.doctype.custom_field.custom_field import create_custom_fields


def ensure_role_profile_module_field():
	"""Add Module Profile Link field onto Role Profile so module access is managed per Role Profile."""
	create_custom_fields(
		{
			"Role Profile": [
				{
					"fieldname": "custom_module_profile",
					"label": "Module Profile",
					"fieldtype": "Link",
					"options": "Module Profile",
					"insert_after": "role_profile",
					"description": (
						"Automatically applied to any non-System-Manager User assigned this Role Profile."
					),
				}
			]
		},
		update=True,
	)


def _is_system_manager(user_doc):
	if user_doc.name in ("Administrator", "Guest"):
		return True
	return any(r.role == "System Manager" for r in (user_doc.get("roles") or []))


def _get_user_role_profiles(user_doc):
	profiles = []
	if user_doc.get("role_profile_name"):
		profiles.append(user_doc.role_profile_name)
	for row in user_doc.get("role_profiles") or []:
		if row.get("role_profile") and row.role_profile not in profiles:
			profiles.append(row.role_profile)
	return profiles


def sync_user_module_profile(doc, method=None):
	"""Sync User.module_profile from the linked Role Profile's custom_module_profile."""
	if _is_system_manager(doc):
		return

	if not frappe.get_meta("Role Profile").has_field("custom_module_profile"):
		return

	profiles = _get_user_role_profiles(doc)
	if not profiles:
		return

	for rp_name in profiles:
		mod_profile = frappe.db.get_value("Role Profile", rp_name, "custom_module_profile")
		if mod_profile:
			doc.module_profile = mod_profile
			return


def sync_users_on_role_profile_update(doc, method=None):
	"""When a Role Profile's Module Profile changes, update all non-System-Manager users on that profile."""
	mod_profile = doc.get("custom_module_profile")
	if not mod_profile:
		return

	user_names = set(
		frappe.get_all("User", filters={"role_profile_name": doc.name, "enabled": 1}, pluck="name")
	)
	if frappe.db.table_exists("User Role Profile"):
		user_names.update(
			frappe.get_all(
				"User Role Profile",
				filters={"role_profile": doc.name, "parenttype": "User"},
				pluck="parent",
			)
		)

	for username in user_names:
		if username in ("Administrator", "Guest"):
			continue
		user_doc = frappe.get_doc("User", username)
		if _is_system_manager(user_doc):
			continue
		if user_doc.module_profile != mod_profile:
			user_doc.module_profile = mod_profile
			user_doc.save(ignore_permissions=True)
