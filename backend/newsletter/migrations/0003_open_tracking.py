from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("newsletter", "0002_campaigns_and_deliveries"),
    ]

    operations = [
        migrations.AddField(
            model_name="newsletterdelivery",
            name="opened_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="newslettersend",
            name="tracks_opens",
            field=models.BooleanField(default=False),
        ),
    ]
