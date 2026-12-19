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

## TestFlight — Mac-сыз (GitHub Actions)
`.github/workflows/testflight.yml` қолданбаны GitHub-тың macOS серверінде жинап, TestFlight-қа өзі жүктейді.

**Бір рет баптау**
1. developer.apple.com/programs — Apple Developer Program-ға тіркелу ($99/жыл). Мақұлдау бірнеше күн алуы мүмкін.
2. developer.apple.com → Account → Membership details: **Team ID**-ді көшіріп алыңыз.
3. appstoreconnect.apple.com → Apps → «+» → New App: платформа iOS, аты Key To Life, Bundle ID `kz.bil.keytolife`
   (тізімде болмаса, алдымен developer.apple.com → Identifiers ішінде осы ID-мен App ID жасаңыз), SKU кез келген.
4. App Store Connect → Users and Access → Integrations → App Store Connect API → «+» кілт, рөлі **Admin**
   (сертификатты өзі жасауы үшін). **Key ID**, **Issuer ID** көшіріп, `.p8` файлын жүктеп алыңыз (бір рет қана беріледі).
5. GitHub: репозиторий → Settings → Secrets and variables → Actions → New repository secret, төртеуін қосыңыз:
   `APPLE_TEAM_ID`, `APPSTORE_KEY_ID`, `APPSTORE_ISSUER_ID`, `APPSTORE_KEY_P8` (`.p8` файлының бүкіл мәтіні).

**Әр жаңа нұсқа**
1. GitHub → Actions → «iPhone → TestFlight» → Run workflow. Шамамен 10–15 минут.
2. Apple жинақты 10–30 минут өңдейді, кейін ол App Store Connect → TestFlight ішінде шығады.
3. TestFlight → External Testing → жаңа топ (мысалы, «Лицей») → жинақты қосу → Apple-дың beta тексеруі
   (бірінші рет 1–2 күн) → **Public Link** қосу. Осы сілтемені оқушылар мен мұғалімдерге жібересіз.
4. Оқушы App Store-дан TestFlight қолданбасын орнатады да, сілтемені ашады.

Нұсқа нөмірі `web/package.json`-нан, жинақ нөмірі Actions іске қосылу нөмірінен алынады. Әр жинақ 90 күн жұмыс
істейді, сондықтан кемінде 3 айда бір рет жаңасын жүктеңіз.

## Ескерту
- QR сілтемелері (тексеру, сертификат, жатақхана заттары) қолданба ішінде сайттың мекенжайымен жасалады:
  `VITE_APP_URL`, әйтпесе `https://bberikulu-itbil.github.io/key-to-life/` (`src/lib/appUrl.ts`).
- Камера мен галерея рұқсат мәтіндері `App/App/Info.plist` ішінде.
