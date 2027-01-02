"""Hard-delete an account and the rows Django no longer knows about.

Firebase replaced SimpleJWT, but production still has
`token_blacklist_outstandingtoken` rows pointing at `accounts_user`. Django
does not cascade into a table it has no model for, so those leftovers block
the delete. Organisations the person solely owns go too, the same way
self-service account deletion already works.
"""

import logging

from django.db import connection, transaction

from orgs.services import delete_organization, sole_owner_orgs

logger = logging.getLogger(__name__)

_LEGACY_TOKEN_TABLES = (
    "token_blacklist_blacklistedtoken",
    "token_blacklist_outstandingtoken",
)


def _table_exists(cursor, name: str) -> bool:
    cursor.execute("SELECT to_regclass(%s)", [f"public.{name}"])
    return cursor.fetchone()[0] is not None


def purge_legacy_auth_rows(user_id: int) -> None:
    """Drop leftover SimpleJWT rows for this user, if those tables still exist."""
    with connection.cursor() as cursor:
        if not _table_exists(cursor, "token_blacklist_outstandingtoken"):
            return
        if _table_exists(cursor, "token_blacklist_blacklistedtoken"):
            cursor.execute(
                """
                DELETE FROM token_blacklist_blacklistedtoken
                WHERE token_id IN (
                    SELECT id FROM token_blacklist_outstandingtoken WHERE user_id = %s
                )
                """,
                [user_id],
            )
        cursor.execute(
            "DELETE FROM token_blacklist_outstandingtoken WHERE user_id = %s",
            [user_id],
        )


def delete_firebase_identity(uid: str | None) -> None:
    """Remove the Firebase login so the same inbox cannot walk back in as a
    fresh empty account. Missing credentials or an already-gone user are fine."""
    if not uid:
        return
    from firebase_admin import auth as firebase_auth

    from beedero.firebase import get_firebase_app

    app = get_firebase_app()
    if app is None:
        return
    try:
        firebase_auth.delete_user(uid, app=app)
    except firebase_auth.UserNotFoundError:
        return
    except Exception:
        logger.exception("Firebase user %s could not be deleted", uid)


def delete_account(user) -> None:
    """Delete the person, their sole-owner organisations, and leftover auth rows."""
    uid = user.firebase_uid
    user_id = user.id
    with transaction.atomic():
        for org in list(sole_owner_orgs(user)):
            delete_organization(org)
        purge_legacy_auth_rows(user_id)
        user.delete()
    delete_firebase_identity(uid)
