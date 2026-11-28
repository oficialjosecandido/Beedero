from django.db import migrations, models


# Map the previous qualitative buckets onto the closest weekly-hours option.
LEGACY_MAP = {
    "exploring": "10h",
    "nights": "20h",
    "full_time": "40h",
}


def forwards(apps, schema_editor):
    BuilderProfile = apps.get_model("cofounder", "BuilderProfile")
    for old, new in LEGACY_MAP.items():
        BuilderProfile.objects.filter(commitment=old).update(commitment=new)


def backwards(apps, schema_editor):
    BuilderProfile = apps.get_model("cofounder", "BuilderProfile")
    reverse = {new: old for old, new in LEGACY_MAP.items()}
    for new, old in reverse.items():
        BuilderProfile.objects.filter(commitment=new).update(commitment=old)


class Migration(migrations.Migration):
    dependencies = [
        ("cofounder", "0004_builderprofile_strengths"),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
        migrations.AlterField(
            model_name="builderprofile",
            name="commitment",
            field=models.CharField(
                blank=True,
                choices=[
                    ("10h", "10h/w"),
                    ("20h", "20h/w"),
                    ("30h", "30h/w"),
                    ("40h", "40h/w"),
                    ("50h", "50h/w"),
                    ("60h", "60h/w"),
                    ("discuss", "To be discussed"),
                ],
                default="",
                max_length=20,
            ),
        ),
    ]
