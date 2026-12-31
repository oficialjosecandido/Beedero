from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("orgs", "0034_organization_open_to_loan"),
    ]

    operations = [
        migrations.AlterField(
            model_name="fundraiseround",
            name="stage",
            field=models.CharField(
                choices=[
                    ("pre_seed", "Pre Seed"),
                    ("seed", "Seed"),
                    ("series_a", "Series A"),
                    ("loan", "Loan"),
                ],
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="fundraiseround",
            name="interest_rate",
            field=models.DecimalField(blank=True, decimal_places=2, max_digits=6, null=True),
        ),
        migrations.AddField(
            model_name="fundraiseround",
            name="interest_negotiable",
            field=models.BooleanField(default=False),
        ),
    ]
