from django.db import migrations


class Migration(migrations.Migration):
    """SimpleJWT is gone; its leftover tables still block user deletes."""

    dependencies = [
        ("accounts", "0021_investorprofile_discoverable_since"),
    ]

    operations = [
        migrations.RunSQL(
            sql="""
            DROP TABLE IF EXISTS token_blacklist_blacklistedtoken;
            DROP TABLE IF EXISTS token_blacklist_outstandingtoken;
            """,
            reverse_sql=migrations.RunSQL.noop,
        ),
    ]
