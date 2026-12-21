from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('stock', '0003_stockentryheaderaudit_alter_stockentry_options_and_more'),
    ]

    operations = [
        migrations.AddIndex(
            model_name='stockmovement',
            index=models.Index(fields=['material', 'created_at'], name='stock_mov_material_created_idx'),
        ),
    ]
