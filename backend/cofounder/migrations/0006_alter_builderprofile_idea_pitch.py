from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("cofounder", "0005_alter_builderprofile_commitment"),
    ]

    operations = [
        migrations.AlterField(
            model_name="builderprofile",
            name="idea_pitch",
            field=models.CharField(blank=True, default="", max_length=1000),
        ),
    ]
