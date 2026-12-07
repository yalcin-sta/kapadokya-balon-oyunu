# 🎈 Kapadokya Balon Avcısı

Göreme vadisinde sıcak hava balonunu uçur, peri bacalarından kaç, Avanos çömleklerini topla!
Dikey (9:16) tam ekran mobil web oyunu — HTML5 Canvas + Web Audio API, PWA olarak offline çalışır.

## Oyna
- 🌐 Canlı: https://kapadokya-balon-oyunu.vercel.app
- 📱 Android APK: Repo'nun [Releases](../../releases/tag/apk-latest) sayfasından `kapadokya-balon-avcisi.apk` indir, ya da [Actions](../../actions) sekmesindeki en son "Kapadokya Balon Avcısı APK Derleme" çalışmasının Artifacts bölümünden indir.

## Kontroller
- Ekrana **basılı tut** → brülör ateşlenir, balon yükselir (yakıt harcar)
- **Bırak** → balon yumuşak fizikle süzülür

## Geliştirme
```bash
npm install
npx serve .
```

## APK derleme (otomatik)
`main` dalına her push'ta GitHub Actions, Ubuntu + Java 17 + Android SDK kullanarak
`kapadokya-balon-avcisi.apk` dosyasını derler ve Releases + Artifacts altına yükler.
Elle tetiklemek için: Actions → "Kapadokya Balon Avcısı APK Derleme" → Run workflow.

---
Yalçın Tanrıverdi · [@tanriverdi_yalcin](https://twitter.com/tanriverdi_yalcin)
