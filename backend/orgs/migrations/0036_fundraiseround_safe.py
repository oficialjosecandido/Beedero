from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("orgs", "0035_fundraiseround_loan_terms"),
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
                    ("safe", "Safe"),
                    ("loan", "Loan"),
                ],
                max_length=20,
            ),
        ),
    ]
