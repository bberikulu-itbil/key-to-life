# Key To Life — iPhone қолданбасы (Xcode)

`ios/` — Capacitor жасаған Xcode жобасы. Ішінде сол веб-қосымша (`web/dist`) жиналады, бөлек код жазылмайды.

## Mac-та бір рет дайындау
1. Xcode (App Store-дан) және Node.js 24 немесе жаңасы.
2. `cd web && npm ci`
3. `npm run ios` — веб-бөлікті жинайды, `ios/`-қа көшіреді және Xcode-ты ашады.
4. Xcode: **App** таргеті → Signing & Capabilities → Team таңдаңыз (Apple ID). Bundle ID: `kz.bil.keytolife`
   (бос болмаса, өзгертіңіз).

Веб-кодты өзгерткен сайын `npm run ios` қайта іске қосыңыз.

## Басқа iPhone-дарға тарату
| Жол | Не керек | Шектеуі |
|---|---|---|
| Тек өз iPhone-ыңыз | Тегін Apple ID | Кабельмен орнатылады, 7 күннен кейін қайта орнату керек |
| Ad Hoc `.ipa` файлы | Apple Developer Program ($99/жыл) | Әр iPhone-ның UDID-ін алдын ала тіркеу, бір түрге жылына 100 құрылғы |
| TestFlight | Apple Developer Program | Сілтеме арқылы 10 000-ға дейін адам, сыртқы тестке Apple тексеруі, әр жинақ 90 күн жұмыс істейді |
| App Store | Apple Developer Program | Apple-дың толық тексеруі |

**Ad Hoc `.ipa`:** developer.apple.com → Devices-ке iPhone UDID-терін қосу → Xcode: Product → Archive →
Distribute App → Release Testing (Ad Hoc) → `.ipa` файлы. Оны тіркелген iPhone-дарға сілтемемен немесе
Apple Configurator арқылы орнатуға болады. Тіркелмеген iPhone-ға `.ipa` орнамайды.

Мектепке ең ыңғайлысы — TestFlight: UDID жинау керек емес, оқушы TestFlight қолданбасын қойып, сілтемені ашады.

## Ескерту
- QR сілтемелері (тексеру, сертификат, жатақхана заттары) қолданба ішінде сайттың мекенжайымен жасалады:
  `VITE_APP_URL`, әйтпесе `https://bberikulu-itbil.github.io/key-to-life/` (`src/lib/appUrl.ts`).
- Камера мен галерея рұқсат мәтіндері `App/App/Info.plist` ішінде.
