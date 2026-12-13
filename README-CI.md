# راهنمای نگهداری و ساخت اندروید پارسیس

این مخزن، سورس اصلی پارسیس است و شاخه مرجع آن `main` است.

## نسخه‌گذاری
- مقدار `APP_VERSION` در `js/core/constants.js` و مقدار `__PARSIS_VER` در `index.html` باید دقیقاً یکسان باشند.
- گردش ساخت اندروید، `versionName` را از مقدار `APP_VERSION` می‌خواند.
- پس از تغییر فایل‌های وب، مقدار `CACHE_VERSION` در `sw.js` نیز افزایش یابد تا کش قدیمی کنار گذاشته شود.

## ساخت APK
- گردش ساخت: `.github/workflows/android-build.yml`
- ساخت با هر Push به `main`، برای Pull Request به `main`، با تگ‌های `v*` و با اجرای دستی از بخش Actions انجام می‌شود.
- خروجی در Artifact با نام `parsis-apk` قرار می‌گیرد.
- برای ساخت نسخه Release امضاشده، این Secrets در تنظیمات Actions لازم‌اند:
  - `KEYSTORE_BASE64`
  - `KEYSTORE_PASSWORD`
  - `KEY_ALIAS`
  - `KEY_PASSWORD`
- اگر فایل امضا در دسترس نباشد، گردش ساخت APK آزمایشی Debug تولید می‌کند. نسخه Debug را جایگزین نسخه Release امضاشده نکنید؛ امضای متفاوت ممکن است مانع به‌روزرسانی روی گوشی شود.

## همگام‌سازی GitLab
- گردش `.github/workflows/sync-to-gitlab.yml` تغییرات شاخه مرجع GitHub را به GitLab همگام می‌کند.
- GitHub مرجع اصلی تغییرات است؛ پیش از هر تغییر مستقیم در GitLab، وضعیت همگام‌سازی بررسی شود.

## امنیت
- رمزها، توکن‌ها، کلیدهای API و فایل Keystore را در سورس یا مستندات ثبت نکنید.
- اطلاعات محرمانه فقط از طریق GitHub Actions Secrets نگهداری شوند.
