# Segah — <span lang="fa" dir="rtl">سه‌گاه</span>

<p lang="fa" dir="rtl">سه‌گاه نرم‌افزاری سبک برایِ ویندوز و اوبونتو است که با رفتنِ ماوس رویِ تاریخ در تسکبار، تاریخِ خورشیدی و قمری و میلادی را برایِ روزِ جاری به همراهِ مناسبت‌هایِ آن رور نشان می‌دهد. همچنین اگر روزی تعطیلِ رسمی باشد اعلام می‌شود. داده‌ها از سایتِ <bdi dir="ltr">time.ir</bdi> گرفته می‌شود.</p>

<p align="center">
  <img src="demo.png" alt="Segah Demo">
</p>

## Ubuntu Desktop

Segah runs as a GNOME Shell extension on Ubuntu 24.04 LTS (GNOME Shell 46)
and Ubuntu 26.04 LTS (GNOME Shell 50). These versions were smoke-tested
in headless Wayland sessions.

### Build the Ubuntu ZIP from source

Use a checkout that contains the `ubuntu/` directory. Check that GNOME Shell
and its extension CLI are available, then run the packaging command from the
repository root.

```sh
gnome-shell --version
gnome-extensions pack --force \
  --extra-source=calendar.js --extra-source=fonts --extra-source=README.md \
  ubuntu
```

This creates `segah@segah-calendar.shell-extension.zip` in the current
directory and bundles the JavaScript, stylesheet, metadata, and Vazirmatn font.

### Install or upgrade on Ubuntu

Run the following from the directory containing the ZIP. It installs the
extension and the bundled Vazirmatn font by Saber Rastikerdar for your
account.

```sh
gnome-extensions install --force 'segah@segah-calendar.shell-extension.zip'
data_dir="${XDG_DATA_HOME:-$HOME/.local/share}"
install -Dm644 \
  "$data_dir/gnome-shell/extensions/segah@segah-calendar/fonts/Vazirmatn-Variable.ttf" \
  "$data_dir/fonts/segah/Vazirmatn-Variable.ttf"
```

Sign out and back in so GNOME Shell picks up the extension and font, then run:

```sh
gnome-extensions enable 'segah@segah-calendar'
```

Hover over the top-bar clock, including in Activities. When the bar is
hidden, pause briefly at the top-center edge of the screen.

### Uninstall on Ubuntu

For a clean reinstall, run these commands before installing the new ZIP.

```sh
gnome-extensions disable 'segah@segah-calendar'
gnome-extensions uninstall 'segah@segah-calendar'
```

### Ubuntu bug reports

Use the **Ubuntu extension bug** form in GitHub Issues. Include your Ubuntu
release, GNOME Shell version, session type, reproduction steps, and whether
the top bar was visible. The detailed guide has commands for collecting
version information and logs.

[Ubuntu guide](ubuntu/README.md) · [GitHub Issues](https://github.com/ayub-kokabi/segah/issues)

<div lang="fa" dir="rtl">
<h2>دانلود</h2>
<p>آخرین نسخه برنامه را می‌توانید از این صفحه دریافت کنید:
<a href="https://github.com/ayub-kokabi/segah/releases/latest">دانلود سه‌گاه</a></p>
<p>در صورت تمایل می‌توانید برنامه را خودتان کامپایل کنید.</p>
<h3>⚠️ هشدار آنتی‌ویروس</h3>
<p>علی‌رغم سلامت کد، برخی از آنتی‌ویروس‌ها از جمله <bdi dir="ltr">Windows Defender</bdi> ممکن است این برنامه را به‌عنوان بدافزار شناسایی کنند. مهم‌ترین دلیل این موضوع، نداشتن امضای دیجیتال است. متأسفانه به دلیل محدودیت پرداخت از داخل ایران و هزینه بالای تهیه گواهی، امکان امضای دیجیتال برنامه وجود ندارد.</p>
<p>بنابراین، برای نصب و استفاده از برنامه ممکن است لازم باشد پیش از نصب، آنتی‌ویروس را غیرفعال کنید و پس از نصب، پوشه برنامه را در بخش <code dir="ltr">Exclusions</code> آنتی‌ویروس قرار دهید. همچنین می‌توانید سورس کد پروژه را بررسی کرده و فایل <bdi dir="ltr">Setup</bdi> را خودتان کامپایل کنید.</p>
<h2>کامپایل نسخهٔ ویندوز</h2>
<p>پیش‌نیازها:</p>
<ul dir="ltr" lang="en">
  <li>Windows 11</li>
  <li>Visual Studio Build Tools (workload Desktop development with C++), MSVC x64</li>
  <li><a href="https://xmake.io">xmake</a> version 3+</li>
</ul>
</div>

```powershell
xmake
# build\windows\x64\release
```
