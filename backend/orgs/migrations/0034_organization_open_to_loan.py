from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("orgs", "0033_organization_kind"),
    ]

    operations = [
        migrations.AddField(
            model_name="organization",
            name="open_to_loan",
            field=models.BooleanField(db_index=True, default=False),
        ),
    ]
