def boot_session(bootinfo):
	"""Override default ERPNext branding logo/title with Namaq ERP assets."""
	custom_logo = "/assets/namaq_erp/images/namaq-icon.png?v=2"

	for app in getattr(bootinfo, "app_data", []) or []:
		if isinstance(app, dict) and app.get("app_name") == "erpnext":
			app["app_logo_url"] = custom_logo
			app["app_title"] = "Namaq ERP"
