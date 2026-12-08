# Runs inside the Odoo container through `odoo shell` (see npm run odoo:setup).
# Prepares the Norvik sandbox:
#   - names the company Norvik Technologies (fictional) and sets USD,
#   - creates the dedicated, non-admin integration user the gateway uses,
#   - issues two API keys, each valid for 90 days:
#       ODOO_API_KEY       integration user: purchase, inventory and billing rights only
#       ODOO_SEED_API_KEY  administrator: used only by `npm run seed:odoo`
# Keys are printed once as KEY=VALUE lines for the caller to store in .env.odoo.
# Re-running revokes the earlier keys named here and issues new ones.
from datetime import datetime, timedelta
import secrets

GATEWAY_LOGIN = "norvik-gateway"
KEY_DAYS = 90

usd = env.ref("base.USD")
if not usd.active:
    usd.active = True
company = env.ref("base.main_company")
company.write({
    "name": "Norvik Technologies",
    "currency_id": usd.id,
    "street": "100 Harbour Way",
    "city": "San Jose",
    "zip": "95110",
    "country_id": env.ref("base.us").id,
    "email": "ap@norvik.example",
})

groups = [
    env.ref("base.group_user"),
    env.ref("purchase.group_purchase_user"),
    env.ref("stock.group_stock_user"),
    env.ref("account.group_account_invoice"),
    env.ref("base.group_partner_manager"),
]
Users = env["res.users"].with_context(no_reset_password=True)
user = Users.search([("login", "=", GATEWAY_LOGIN)], limit=1)
if not user:
    user = Users.create({
        "name": "Norvik integration gateway",
        "login": GATEWAY_LOGIN,
        "email": "gateway@norvik.example",
        "group_ids": [(6, 0, [g.id for g in groups])],
    })
else:
    user.group_ids = [(6, 0, [g.id for g in groups])]

admin = env.ref("base.user_admin")
if globals().get("ADMIN_PASSWORD"):
    admin.password = ADMIN_PASSWORD
expires = datetime.now() + timedelta(days=KEY_DAYS)
Keys = env["res.users.apikeys"].sudo()
Keys.search([("name", "in", ["norvik-gateway", "norvik-seed"])]).unlink()
gateway_key = Keys.with_user(user).sudo()._generate("rpc", "norvik-gateway", expires)
seed_key = Keys.with_user(admin).sudo()._generate("rpc", "norvik-seed", expires)
# A person-facing login for the demo, to open records the digital employees touched.
VIEWER_LOGIN = "norvik-viewer"
viewer_groups = [
    env.ref("base.group_user"),
    env.ref("purchase.group_purchase_user"),
    env.ref("stock.group_stock_user"),
    env.ref("account.group_account_readonly"),
]
viewer = Users.search([("login", "=", VIEWER_LOGIN)], limit=1)
viewer_password = secrets.token_urlsafe(12)
if not viewer:
    viewer = Users.create({
        "name": "Norvik demo viewer",
        "login": VIEWER_LOGIN,
        "email": "viewer@norvik.example",
        "group_ids": [(6, 0, [g.id for g in viewer_groups])],
    })
viewer.password = viewer_password
env.cr.commit()

print("ODOO_API_KEY=" + gateway_key)
print("ODOO_SEED_API_KEY=" + seed_key)
print("ODOO_API_KEY_EXPIRES=" + expires.date().isoformat())
print("ODOO_VIEWER_LOGIN=" + VIEWER_LOGIN)
print("ODOO_VIEWER_PASSWORD=" + viewer_password)
